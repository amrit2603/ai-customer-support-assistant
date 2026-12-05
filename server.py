"""REST API for the React frontend: chat, escalation tickets, analytics."""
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
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(messages)")}
    if "rating" not in cols:  # migrate databases created before ratings existed
        conn.execute("ALTER TABLE messages ADD COLUMN rating INTEGER")
    return conn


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
            "SELECT id, query, category, sentiment, status, created_at FROM tickets WHERE ?1 IS NULL OR status=?1 ORDER BY id DESC", (status,)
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
        if not conn.execute("UPDATE tickets SET status=? WHERE id=?", (body.status, ticket_id)).rowcount:
            raise HTTPException(404, "Ticket not found")
    return {"id": ticket_id, "status": body.status}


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
        return {"total": total, "escalated": escalated, "open_tickets": open_tickets,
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
