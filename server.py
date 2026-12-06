"""REST API for the React frontend: chat, escalation tickets, analytics."""
import json
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

import support

log = logging.getLogger(__name__)
DB_PATH = os.getenv("SUPPORT_DB", "support.db")
HISTORY_TURNS = 6  # earlier messages fed back to the model per reply

SCHEMA = """
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL,
    category TEXT, sentiment TEXT, escalated INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, query TEXT NOT NULL,
    category TEXT, sentiment TEXT, status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS subscribers (
    email TEXT PRIMARY KEY, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
"""
# columns added after the first release; created on old databases too
COLUMNS = [("messages", "rating", "INTEGER"), ("messages", "language", "TEXT"), ("messages", "sources", "TEXT"),
           ("tickets", "first_reply_at", "TEXT"), ("tickets", "resolved_at", "TEXT"),
           ("tickets", "priority", "TEXT"), ("tickets", "summary", "TEXT"), ("tickets", "email", "TEXT")]
RANGES = {"day": 1, "week": 7, "month": 30}
# Timestamps are UTC text "YYYY-MM-DD HH:MM:SS" in both databases, so they compare as strings.
PG_NOW = "to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')"


def utc(days_ago: float = 0) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).strftime("%Y-%m-%d %H:%M:%S")


class PG:
    """Postgres (Neon) behind the sqlite3 calls this file makes: "?" placeholders, execute(), dict rows."""
    ready = False

    def __init__(self, url: str):
        import psycopg
        from psycopg.rows import dict_row
        self.conn = psycopg.connect(url, row_factory=dict_row)
        if not PG.ready:
            with self.conn.transaction():
                self.conn.execute(SCHEMA.replace("INTEGER PRIMARY KEY", "SERIAL PRIMARY KEY")
                                  .replace("CURRENT_TIMESTAMP", PG_NOW))
                for table, col, kind in COLUMNS:
                    self.conn.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {kind}")
            PG.ready = True

    def execute(self, sql: str, args=()):
        return self.conn.execute(sql.replace("?", "%s"), args)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.conn.__exit__(*exc)  # commit (or roll back on error), then close


def db():
    # shortcut: one connection per request; use Neon's pooled URL (host contains "-pooler") or add a pool if traffic grows.
    if os.getenv("DATABASE_URL"):
        return PG(os.environ["DATABASE_URL"])
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    for table, col, kind in COLUMNS:
        if col not in {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {col} {kind}")
    return conn


def notify_escalation(ticket_id: int, category: str):
    """Post new escalations to a Slack or Discord incoming webhook, if configured."""
    url = os.getenv("ESCALATION_WEBHOOK_URL")
    if not url:
        return
    # Customer text is left out on purpose: it could carry @everyone pings or fake links into the team channel.
    site = os.getenv("PUBLIC_URL") or os.getenv("RENDER_EXTERNAL_URL") or ""
    text = f"New escalated {category} ticket #{ticket_id}." + (f" Open the Agent Desk: {site.rstrip('/')}/#/agent" if site else "")
    # Slack reads "text", Discord "content"; allowed_mentions stops Discord pinging anyone.
    body = json.dumps({"text": text, "content": text, "allowed_mentions": {"parse": []}}).encode()

    def post():
        try:
            req = urllib.request.Request(url, body, {"Content-Type": "application/json"})
            urllib.request.urlopen(req, timeout=10).close()
        except Exception:
            log.warning("escalation webhook failed", exc_info=True)
    threading.Thread(target=post, daemon=True).start()


def email_enabled() -> bool:
    # Never with DEMO_MODE: the agent password is public then, and anyone could send any text to any address.
    return bool(os.getenv("RESEND_API_KEY")) and os.getenv("DEMO_MODE") != "1"


def email_reply(to: str | None, ticket_id: int, message: str):
    """Email the customer a copy of an agent reply through Resend, if they opted in and a key is set."""
    key = os.getenv("RESEND_API_KEY")
    if not email_enabled() or not to:
        return
    site = (os.getenv("PUBLIC_URL") or os.getenv("RENDER_EXTERNAL_URL") or "").rstrip("/")
    text = (f"Our support team replied to your ticket #{ticket_id}:\n\n{message}\n\n"
            + (f"Continue the conversation: {site}/#/chat\n" if site else ""))
    # Plain text only, so nothing in the agent message is rendered as HTML.
    body = json.dumps({"from": os.getenv("RESEND_FROM", "SupportAI <onboarding@resend.dev>"), "to": [to],
                       "subject": f"Re: your support ticket #{ticket_id}", "text": text}).encode()

    def post():
        try:
            req = urllib.request.Request("https://api.resend.com/emails", body, {
                "Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "SupportAI/1.0"})
            urllib.request.urlopen(req, timeout=10).close()
        except Exception:
            log.warning("reply email failed", exc_info=True)
    threading.Thread(target=post, daemon=True).start()


app = FastAPI(title="AI Customer Support API")
KEEP_ALIVE_SECONDS = 10 * 60  # Render's free plan sleeps after 15 idle minutes


def keep_alive(url: str):
    # shortcut: self-ping only keeps Render awake while the process runs; a crash or deploy still restarts it.
    while True:
        time.sleep(KEEP_ALIVE_SECONDS)
        try:
            urllib.request.urlopen(f"{url}/api/health", timeout=30).close()
        except Exception:
            log.warning("keep-alive ping failed", exc_info=True)


@app.on_event("startup")
def start_keep_alive():
    # Render sets RENDER_EXTERNAL_URL to the public address; set KEEP_ALIVE=0 to turn this off.
    url = os.getenv("RENDER_EXTERNAL_URL")
    if url and os.getenv("KEEP_ALIVE", "1") != "0":
        threading.Thread(target=keep_alive, args=(url.rstrip("/"),), daemon=True).start()


@app.get("/api/health")
def health():
    return {"ok": True}


def require_agent(creds: HTTPAuthorizationCredentials | None = Depends(HTTPBearer(auto_error=False))):
    """Staff-only routes need `Authorization: Bearer $AGENT_TOKEN`; fails closed when unset."""
    expected = os.getenv("AGENT_TOKEN")
    if not expected:
        raise HTTPException(503, "AGENT_TOKEN is not configured on the server")
    if not creds or not secrets.compare_digest(creds.credentials, expected):
        raise HTTPException(401, "Invalid agent token")


staff = [Depends(require_agent)]


IMAGE_RE = re.compile(r"data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}")


class ChatIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=4000)
    image: str | None = Field(None, max_length=5_600_000)  # data URL, about 4 MB of image

    @field_validator("image")
    @classmethod
    def image_is_data_url(cls, v):
        if v is not None and not IMAGE_RE.fullmatch(v):
            raise ValueError("image must be a base64 PNG, JPEG, WebP or GIF data URL")
        return v


class SessionIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=64)


class TicketUpdate(BaseModel):
    status: Literal["open", "resolved"]


class ReplyIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    resolve: bool = False


class RatingIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=64)
    rating: Literal[1, -1]


class SubscribeIn(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


NAMES = {"user": "Customer", "assistant": "Assistant", "agent": "Agent"}


def conversation(conn, session_id: str, limit: int) -> str:
    rows = conn.execute("SELECT role, content FROM messages WHERE session_id=? ORDER BY id DESC LIMIT ?",
                        (session_id, limit)).fetchall()
    return "\n".join(f"{NAMES[r['role']]}: {r['content']}" for r in reversed(rows))


def prepare(body: ChatIn) -> tuple[str, str]:
    """History for the model, and the query with any screenshot described in words."""
    with db() as conn:
        history = conversation(conn, body.session_id, HISTORY_TURNS)
    query = body.message
    if body.image:
        query += f"\n\n(The customer attached a screenshot. It shows: {support.describe_image(body.image)})"
    return history, query


def brief(history: str, query: str) -> tuple[str, str | None]:
    """AI priority + summary. Called before a database transaction opens, never inside one."""
    try:
        return support.ticket_brief(f"{history}\nCustomer: {query}".strip())
    except Exception:  # the ticket matters more than its summary
        log.warning("ticket brief failed", exc_info=True)
        return "Medium", None


def open_ticket(conn, session_id: str, query: str, category: str, sentiment: str, ticket_brief) -> int:
    ticket_id = conn.execute(
        "INSERT INTO tickets (session_id, query, category, sentiment, priority, summary) "
        "VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
        (session_id, query, category, sentiment, *ticket_brief)).fetchone()["id"]
    notify_escalation(ticket_id, category)
    return ticket_id


def save(body: ChatIn, result: dict, history: str) -> dict:
    content = body.message + ("\n\n_(screenshot attached)_" if body.image else "")
    ticket_brief = brief(history, body.message) if result["escalated"] else None
    with db() as conn:
        conn.execute(
            "INSERT INTO messages (session_id, role, content, category, sentiment, escalated, language) "
            "VALUES (?, 'user', ?, ?, ?, ?, ?)",
            (body.session_id, content, result["category"], result["sentiment"], int(result["escalated"]),
             result.get("language")))
        message_id = conn.execute(
            "INSERT INTO messages (session_id, role, content, sources) VALUES (?, 'assistant', ?, ?) RETURNING id",
            (body.session_id, result["response"], json.dumps(result.get("sources") or []))).fetchone()["id"]
        ticket_id = None
        if result["escalated"]:
            ticket_id = open_ticket(conn, body.session_id, body.message, result["category"],
                                    result["sentiment"], ticket_brief)
    return {"ticket_id": ticket_id, "message_id": message_id}


META = ("category", "sentiment", "language", "sources", "escalated")


@app.post("/api/chat")
def chat(body: ChatIn):
    try:
        history, query = prepare(body)
        result = support.run(query, history)
    except Exception as e:  # LLM/network failure: log details server-side, store nothing
        log.exception("AI pipeline failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e
    return {**{k: result.get(k) for k in (*META, "response")}, **save(body, result, history)}


@app.post("/api/chat/stream")
def chat_stream(body: ChatIn):
    """NDJSON stream: one "meta" line, "token" lines as the reply is written, then "done" (or "error")."""
    try:
        history, query = prepare(body)
        steps = support.stream(query, history)
        _, state = next(steps)  # analysis runs here, so a failure is still a clean 502
    except Exception as e:
        log.exception("AI pipeline failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e

    def lines():
        yield json.dumps({"type": "meta", **{k: state.get(k) for k in META}}) + "\n"
        text = state.get("response", "")
        try:
            for _, token in steps:
                text += token
                yield json.dumps({"type": "token", "text": token}) + "\n"
        except Exception:
            log.exception("AI stream failed")
            yield json.dumps({"type": "error", "detail": "AI service temporarily unavailable"}) + "\n"
            return
        text = support.clean(text)
        ids = save(body, {**state, "response": text}, history)
        more = []
        if not state["escalated"]:
            try:
                more = support.followups(body.message, text)
            except Exception:
                log.warning("follow-ups failed", exc_info=True)
        yield json.dumps({"type": "done", "response": text, "followups": more, **ids}) + "\n"
    return StreamingResponse(lines(), media_type="application/x-ndjson")


@app.get("/api/sessions/{session_id}/messages")
def messages(session_id: str):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, role, content, category, sentiment, escalated, rating, language, sources, created_at "
            "FROM messages WHERE session_id=? ORDER BY id", (session_id,)).fetchall()
    return [{**dict(r), "sources": json.loads(r["sources"] or "[]")} for r in rows]


# shortcut: typing state lives in this process only; move it to the database if you run several workers.
TYPING: dict[tuple[str, str], float] = {}
TYPING_SECONDS = 5


def typing_now(session_id: str, who: str) -> bool:
    return time.monotonic() - TYPING.get((session_id, who), -99) < TYPING_SECONDS


@app.post("/api/sessions/{session_id}/typing")
def customer_typing(session_id: str):
    TYPING[(session_id[:64], "customer")] = time.monotonic()
    return {"ok": True}


@app.get("/api/sessions/{session_id}/status")
def session_status(session_id: str):
    """Ticket chip and "agent is typing" for the customer's chat."""
    with db() as conn:
        t = conn.execute("SELECT id, status, email FROM tickets WHERE session_id=? ORDER BY id DESC LIMIT 1",
                         (session_id,)).fetchone()
    ticket = {"id": t["id"], "status": t["status"], "email": bool(t["email"])} if t else None
    return {"ticket": ticket, "agent_typing": typing_now(session_id, "agent"), "email_enabled": email_enabled()}


@app.post("/api/sessions/{session_id}/escalate")
def ask_for_human(session_id: str):
    """The customer's "Talk to a human" button."""
    with db() as conn:
        t = conn.execute("SELECT id FROM tickets WHERE session_id=? AND status='open'", (session_id,)).fetchone()
        last = conn.execute("SELECT id, content, category, sentiment FROM messages WHERE session_id=? "
                            "AND role='user' ORDER BY id DESC LIMIT 1", (session_id,)).fetchone()
        history = conversation(conn, session_id, HISTORY_TURNS)
    if t:
        return {"ticket_id": t["id"]}
    if not last:
        raise HTTPException(404, "Send a message first")
    ticket_brief = brief(history, last["content"])
    with db() as conn:
        conn.execute("UPDATE messages SET escalated=1 WHERE id=?", (last["id"],))
        ticket_id = open_ticket(conn, session_id, last["content"], last["category"] or "General",
                                last["sentiment"] or "Neutral", ticket_brief)
        conn.execute("INSERT INTO messages (session_id, role, content) VALUES (?, 'assistant', ?)",
                     (session_id, f"I've passed this to our team. Your ticket number is **#{ticket_id}** "
                                  "and a team member will reply right here."))
    return {"ticket_id": ticket_id}


@app.post("/api/sessions/{session_id}/email")
def email_me(session_id: str, body: SubscribeIn):
    """Customer opts in to an email copy of agent replies on their open ticket."""
    if not email_enabled():
        raise HTTPException(404, "Email replies are off")
    with db() as conn:
        if not conn.execute("UPDATE tickets SET email=? WHERE session_id=? AND status='open'",
                            (body.email.lower(), session_id)).rowcount:
            raise HTTPException(404, "No open ticket")
    return {"ok": True}


@app.post("/api/sessions/{session_id}/summary")
def chat_summary(session_id: str):
    with db() as conn:
        conv = conversation(conn, session_id, 40)
    if not conv:
        raise HTTPException(404, "No conversation yet")
    try:
        return {"summary": support.summarize(conv)}
    except Exception as e:
        log.exception("summary failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e


@app.post("/api/messages/{message_id}/rating")
def rate(message_id: int, body: RatingIn):
    # session_id must match, so customers can only rate replies in their own conversation
    with db() as conn:
        if not conn.execute(
            "UPDATE messages SET rating=? WHERE id=? AND session_id=? AND role='assistant'",
            (body.rating, message_id, body.session_id)).rowcount:
            raise HTTPException(404, "Message not found")
    return {"id": message_id, "rating": body.rating}


@app.post("/api/subscribe")
def subscribe(body: SubscribeIn):
    with db() as conn:
        conn.execute("INSERT INTO subscribers (email) VALUES (?) ON CONFLICT DO NOTHING", (body.email.lower(),))
    return {"ok": True}


@app.get("/api/tickets", dependencies=staff)
def tickets(status: Literal["open", "resolved"] | None = None):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, query, category, sentiment, status, priority, summary, email, created_at, first_reply_at, "
            f"resolved_at FROM tickets {'WHERE status=?' if status else ''} ORDER BY id DESC", (status,) if status else ()
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/tickets/{ticket_id}/messages", dependencies=staff)
def ticket_messages(ticket_id: int):
    with db() as conn:
        t = conn.execute("SELECT session_id FROM tickets WHERE id=?", (ticket_id,)).fetchone()
    if not t:
        raise HTTPException(404, "Ticket not found")
    return messages(t["session_id"])


@app.patch("/api/tickets/{ticket_id}", dependencies=staff)
def update_ticket(ticket_id: int, body: TicketUpdate):
    with db() as conn:
        if not conn.execute(
            "UPDATE tickets SET status=?, resolved_at=? WHERE id=?",
            (body.status, utc() if body.status == "resolved" else None, ticket_id)).rowcount:
            raise HTTPException(404, "Ticket not found")
    return {"id": ticket_id, "status": body.status}


def ticket_or_404(conn, ticket_id: int):
    t = conn.execute("SELECT * FROM tickets WHERE id=?", (ticket_id,)).fetchone()
    if not t:
        raise HTTPException(404, "Ticket not found")
    return t


@app.post("/api/tickets/{ticket_id}/reply", dependencies=staff)
def reply_ticket(ticket_id: int, body: ReplyIn):
    """A human agent answers the customer; the reply shows up in the customer's chat."""
    with db() as conn:
        t = ticket_or_404(conn, ticket_id)
        conn.execute("INSERT INTO messages (session_id, role, content) VALUES (?, 'agent', ?)",
                     (t["session_id"], body.message))
        conn.execute("UPDATE tickets SET first_reply_at=COALESCE(first_reply_at, ?) WHERE id=?",
                     (utc(), ticket_id))
        if body.resolve:
            conn.execute("UPDATE tickets SET status='resolved', resolved_at=? WHERE id=?",
                         (utc(), ticket_id))
    email_reply(t["email"], ticket_id, body.message)
    return {"id": ticket_id, "status": "resolved" if body.resolve else t["status"]}


@app.post("/api/tickets/{ticket_id}/suggest", dependencies=staff)
def suggest(ticket_id: int):
    with db() as conn:
        t = ticket_or_404(conn, ticket_id)
        conv = conversation(conn, t["session_id"], 12)
    try:
        return {"draft": support.suggest_reply(conv, t["category"], t["sentiment"])}
    except Exception as e:
        log.exception("suggest reply failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e


@app.post("/api/tickets/{ticket_id}/typing", dependencies=staff)
def agent_typing(ticket_id: int):
    with db() as conn:
        TYPING[(ticket_or_404(conn, ticket_id)["session_id"], "agent")] = time.monotonic()
    return {"ok": True}


@app.get("/api/tickets/{ticket_id}/status", dependencies=staff)
def ticket_status(ticket_id: int):
    with db() as conn:
        return {"customer_typing": typing_now(ticket_or_404(conn, ticket_id)["session_id"], "customer")}


INSIGHTS_TTL = 10 * 60
_insights: dict = {}


@app.get("/api/insights", dependencies=staff)
def weekly_insights(refresh: bool = False):
    """AI read of the last 7 days: top topics and trends. Cached so the dashboard doesn't call the model each load."""
    if not refresh and _insights and time.monotonic() - _insights["at"] < INSIGHTS_TTL:
        return _insights["data"]
    with db() as conn:
        rows = conn.execute("SELECT content FROM messages WHERE role='user' AND created_at >= ? "
                            "ORDER BY id DESC LIMIT 80", (utc(7),)).fetchall()
    if not rows:
        return {"topics": [], "summary": None, "based_on": 0}
    try:
        topics, summary = support.insights("\n".join(r["content"][:300].replace("\n", " ") for r in rows))
    except Exception as e:
        log.exception("insights failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e
    data = {"topics": topics, "summary": summary, "based_on": len(rows)}
    _insights.update(at=time.monotonic(), data=data)
    return data


@app.get("/api/demo")
def demo_login():
    """Public demo: with DEMO_MODE=1 the sign-in page shows the agent password, so anyone can try the desk."""
    token = os.getenv("AGENT_TOKEN")
    if os.getenv("DEMO_MODE") != "1" or not token:
        raise HTTPException(404, "Demo mode is off")
    return {"token": token}


@app.get("/api/integrations", dependencies=staff)
def integrations():
    return {"webhook": bool(os.getenv("ESCALATION_WEBHOOK_URL")), "email": email_enabled(),
            "database": "postgres" if os.getenv("DATABASE_URL") else "sqlite"}


@app.get("/api/stats", dependencies=staff)
def stats(range: Literal["day", "week", "month", "all"] = "all"):
    args = (utc(RANGES[range]) if range in RANGES else "0000",)
    pos, neu, neg = (f"SUM(CASE WHEN sentiment='{k}' THEN 1 ELSE 0 END)" for k in ("Positive", "Neutral", "Negative"))
    with db() as conn:
        def group(col):
            return {r["k"]: r["n"] for r in conn.execute(
                f"SELECT {col} AS k, COUNT(*) AS n FROM messages WHERE role='user' AND created_at >= ? "
                f"GROUP BY {col}", args)}
        t = conn.execute("SELECT COUNT(*) AS total, COALESCE(SUM(escalated), 0) AS escalated FROM messages "
                         "WHERE role='user' AND created_at >= ?", args).fetchone()
        r = conn.execute("SELECT COALESCE(SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END), 0) AS up, COUNT(rating) AS rated "
                         "FROM messages WHERE role='assistant' AND created_at >= ?", args).fetchone()
        open_tickets = conn.execute("SELECT COUNT(*) AS n FROM tickets WHERE status='open'").fetchone()["n"]
        replied = conn.execute("SELECT created_at, first_reply_at FROM tickets WHERE first_reply_at IS NOT NULL").fetchall()
        # last 14 days, one row per day that had traffic
        daily = [dict(d) for d in conn.execute(
            f"SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS total, {pos} AS positive, {neu} AS neutral, "
            f"{neg} AS negative FROM messages WHERE role='user' AND created_at >= ? "
            "GROUP BY substr(created_at, 1, 10) ORDER BY day", (utc(13)[:10] + " 00:00:00",))]
    stamp = lambda v: datetime.strptime(v, "%Y-%m-%d %H:%M:%S")
    waits = [(stamp(x["first_reply_at"]) - stamp(x["created_at"])).total_seconds() / 60 for x in replied]
    return {"total": t["total"], "escalated": t["escalated"], "open_tickets": open_tickets,
            "avg_first_reply_minutes": round(sum(waits) / len(waits), 1) if waits else None,
            "daily": daily,
            "csat": round(r["up"] / r["rated"] * 100) if r["rated"] else None, "rated": r["rated"],
            "by_category": group("category"), "by_sentiment": group("sentiment")}


@app.get("/api/public-stats")
def public_stats(range: Literal["day", "week", "month", "all"] = "day"):
    """Homepage counters: aggregate query counts only, no message content."""
    s = stats(range)
    return {"total": s["total"], "by_category": s["by_category"]}


# Serve the built frontend (web/dist) when present, so one process runs everything.
dist = Path(__file__).parent / "web" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")
