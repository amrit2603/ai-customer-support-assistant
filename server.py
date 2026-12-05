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
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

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
RANGES = {"day": "-1 day", "week": "-7 days", "month": "-30 days"}


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    # migrate databases created before these columns existed
    for table, col, kind in [("messages", "rating", "INTEGER"),
                             ("tickets", "first_reply_at", "TEXT"), ("tickets", "resolved_at", "TEXT")]:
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


class ChatIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=4000)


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


@app.post("/api/chat")
def chat(body: ChatIn):
    with db() as conn:
        rows = conn.execute(
            "SELECT role, content FROM messages WHERE session_id=? ORDER BY id DESC LIMIT ?",
            (body.session_id, HISTORY_TURNS),
        ).fetchall()
        history = "\n".join(
            f"{'Customer' if r['role'] == 'user' else 'Agent'}: {r['content']}" for r in reversed(rows)
        )
        try:
            result = support.run(body.message, history)
        except Exception as e:  # LLM/network failure: log details server-side, store nothing
            log.exception("AI pipeline failed")
            raise HTTPException(502, "AI service temporarily unavailable") from e

        meta = (result["category"], result["sentiment"], int(result["escalated"]))
        conn.execute(
            "INSERT INTO messages (session_id, role, content, category, sentiment, escalated) "
            "VALUES (?, 'user', ?, ?, ?, ?)", (body.session_id, body.message, *meta))
        message_id = conn.execute(
            "INSERT INTO messages (session_id, role, content) VALUES (?, 'assistant', ?)",
            (body.session_id, result["response"])).lastrowid
        ticket_id = None
        if result["escalated"]:
            ticket_id = conn.execute(
                "INSERT INTO tickets (session_id, query, category, sentiment) VALUES (?, ?, ?, ?)",
                (body.session_id, body.message, result["category"], result["sentiment"]),
            ).lastrowid
            notify_escalation(ticket_id, result["category"])
    return {**{k: result[k] for k in ("category", "sentiment", "response", "escalated")},
            "ticket_id": ticket_id, "message_id": message_id}


@app.get("/api/sessions/{session_id}/messages")
def messages(session_id: str):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, role, content, category, sentiment, escalated, rating, created_at FROM messages "
            "WHERE session_id=? ORDER BY id", (session_id,)).fetchall()
    return [dict(r) for r in rows]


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
        conn.execute("INSERT OR IGNORE INTO subscribers (email) VALUES (?)", (body.email.lower(),))
    return {"ok": True}


@app.get("/api/tickets", dependencies=staff)
def tickets(status: Literal["open", "resolved"] | None = None):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, query, category, sentiment, status, created_at, first_reply_at, resolved_at FROM tickets WHERE ?1 IS NULL OR status=?1 ORDER BY id DESC", (status,)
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
            "UPDATE tickets SET status=?1, resolved_at=CASE WHEN ?1='resolved' THEN CURRENT_TIMESTAMP END "
            "WHERE id=?2", (body.status, ticket_id)).rowcount:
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
        conn.execute("UPDATE tickets SET first_reply_at=COALESCE(first_reply_at, CURRENT_TIMESTAMP) WHERE id=?",
                     (ticket_id,))
        if body.resolve:
            conn.execute("UPDATE tickets SET status='resolved', resolved_at=CURRENT_TIMESTAMP WHERE id=?",
                         (ticket_id,))
    return {"id": ticket_id, "status": "resolved" if body.resolve else t["status"]}


@app.post("/api/tickets/{ticket_id}/suggest", dependencies=staff)
def suggest(ticket_id: int):
    with db() as conn:
        t = ticket_or_404(conn, ticket_id)
        rows = conn.execute("SELECT role, content FROM messages WHERE session_id=? ORDER BY id DESC LIMIT 12",
                            (t["session_id"],)).fetchall()
    names = {"user": "Customer", "assistant": "Assistant", "agent": "Agent"}
    conversation = "\n".join(f"{names[r['role']]}: {r['content']}" for r in reversed(rows))
    try:
        return {"draft": support.suggest_reply(conversation, t["category"], t["sentiment"])}
    except Exception as e:
        log.exception("suggest reply failed")
        raise HTTPException(502, "AI service temporarily unavailable") from e


@app.get("/api/integrations", dependencies=staff)
def integrations():
    return {"webhook": bool(os.getenv("ESCALATION_WEBHOOK_URL"))}


@app.get("/api/stats", dependencies=staff)
def stats(range: Literal["day", "week", "month", "all"] = "all"):
    since = "datetime('now', ?1)" if range in RANGES else "'0000'"
    args = (RANGES[range],) if range in RANGES else ()
    with db() as conn:
        def group(col):
            return {r[0]: r[1] for r in conn.execute(
                f"SELECT {col}, COUNT(*) FROM messages WHERE role='user' AND created_at >= {since} "
                f"GROUP BY {col}", args)}
        total, escalated = conn.execute(
            f"SELECT COUNT(*), COALESCE(SUM(escalated), 0) FROM messages "
            f"WHERE role='user' AND created_at >= {since}", args).fetchone()
        up, rated = conn.execute(
            f"SELECT COALESCE(SUM(rating = 1), 0), COUNT(rating) FROM messages "
            f"WHERE role='assistant' AND created_at >= {since}", args).fetchone()
        open_tickets = conn.execute("SELECT COUNT(*) FROM tickets WHERE status='open'").fetchone()[0]
        first_reply = conn.execute(
            "SELECT AVG((julianday(first_reply_at) - julianday(created_at)) * 1440) FROM tickets "
            "WHERE first_reply_at IS NOT NULL").fetchone()[0]
        # last 14 days, one row per day that had traffic
        daily = [dict(r) for r in conn.execute(
            "SELECT date(created_at) AS day, COUNT(*) AS total, "
            "SUM(sentiment='Positive') AS positive, SUM(sentiment='Neutral') AS neutral, "
            "SUM(sentiment='Negative') AS negative FROM messages "
            "WHERE role='user' AND created_at >= datetime('now', '-13 days', 'start of day') "
            "GROUP BY day ORDER BY day")]
        return {"total": total, "escalated": escalated, "open_tickets": open_tickets,
                "avg_first_reply_minutes": None if first_reply is None else round(first_reply, 1),
                "daily": daily,
                "csat": round(up / rated * 100) if rated else None, "rated": rated,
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
