import json
from fastapi.testclient import TestClient
from langchain_core.language_models.fake_chat_models import FakeListChatModel

import server
import support


def use_fake_llm(monkeypatch, *replies):
    llm = FakeListChatModel(responses=list(replies))
    monkeypatch.setattr(support, "get_llm", lambda: llm)


def client(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "DB_PATH", str(tmp_path / "t.db"))
    monkeypatch.setenv("AGENT_TOKEN", "secret")
    return TestClient(server.app)


AGENT = {"Authorization": "Bearer secret"}


def test_clean_and_pick():
    assert support.clean("<think>hmm\nbilling?</think>\nBilling") == "Billing"
    assert support.pick("Category: billing.", support.CATEGORIES, "General") == "Billing"
    assert support.pick("no idea", support.CATEGORIES, "General") == "General"


def test_chat_answers_and_keeps_history(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "<think>x</think>Technical", "Neutral", "Try restarting it.")
    r = c.post("/api/chat", json={"session_id": "s1", "message": "My phone won't boot"}).json()
    assert r == {"category": "Technical", "sentiment": "Neutral", "response": "Try restarting it.",
                 "escalated": False, "ticket_id": None, "message_id": 2}

    use_fake_llm(monkeypatch, "General", "Positive", "Glad to help!")
    c.post("/api/chat", json={"session_id": "s1", "message": "thanks"})
    msgs = c.get("/api/sessions/s1/messages").json()
    assert [m["role"] for m in msgs] == ["user", "assistant", "user", "assistant"]


def test_negative_query_opens_ticket_and_stats(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "Billing", "Negative")
    r = c.post("/api/chat", json={"session_id": "s2", "message": "You overcharged me again!"}).json()
    assert r["escalated"] and r["ticket_id"] == 1

    # staff routes reject missing/wrong tokens and never leak session ids
    for path in ["/api/tickets", "/api/tickets/1/messages", "/api/stats"]:
        assert c.get(path).status_code == 401
        assert c.get(path, headers={"Authorization": "Bearer nope"}).status_code == 401
    assert c.patch("/api/tickets/1", json={"status": "resolved"}).status_code == 401
    assert "session_id" not in c.get("/api/tickets", headers=AGENT).json()[0]
    assert c.get("/api/tickets/1/messages", headers=AGENT).status_code == 200

    assert [t["id"] for t in c.get("/api/tickets?status=open", headers=AGENT).json()] == [1]
    assert c.patch("/api/tickets/1", json={"status": "resolved"}, headers=AGENT).status_code == 200
    assert c.get("/api/tickets?status=open", headers=AGENT).json() == []
    assert c.patch("/api/tickets/99", json={"status": "resolved"}, headers=AGENT).status_code == 404

    s = c.get("/api/stats", headers=AGENT).json()
    assert s["total"] == 1 and s["escalated"] == 1 and s["open_tickets"] == 0
    assert s["by_category"] == {"Billing": 1} and s["by_sentiment"] == {"Negative": 1}


def test_llm_failure_returns_502_and_stores_nothing(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)

    def boom():
        raise RuntimeError("no key")
    monkeypatch.setattr(support, "get_llm", boom)
    r = c.post("/api/chat", json={"session_id": "s3", "message": "hi"})
    assert r.status_code == 502 and "no key" not in r.text  # internals not leaked
    assert c.get("/api/sessions/s3/messages").json() == []


def test_staff_routes_fail_closed_without_configured_token(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    monkeypatch.delenv("AGENT_TOKEN")
    assert c.get("/api/stats", headers={"Authorization": "Bearer "}).status_code == 503


def test_rating_only_in_own_session_and_csat(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "General", "Positive", "Hello!")
    mid = c.post("/api/chat", json={"session_id": "a", "message": "hi"}).json()["message_id"]

    bad = c.post(f"/api/messages/{mid}/rating", json={"session_id": "other", "rating": 1})
    assert bad.status_code == 404
    assert c.post(f"/api/messages/{mid}/rating", json={"session_id": "a", "rating": 5}).status_code == 422
    assert c.post(f"/api/messages/{mid}/rating", json={"session_id": "a", "rating": 1}).status_code == 200
    assert c.get("/api/sessions/a/messages").json()[1]["rating"] == 1

    s = c.get("/api/stats?range=day", headers=AGENT).json()
    assert s["csat"] == 100 and s["rated"] == 1 and s["total"] == 1
    assert c.get("/api/stats?range=year", headers=AGENT).status_code == 422


def test_subscribe_validates_and_dedupes(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    assert c.post("/api/subscribe", json={"email": "not-an-email"}).status_code == 422
    assert c.post("/api/subscribe", json={"email": "A@b.co"}).status_code == 200
    assert c.post("/api/subscribe", json={"email": "a@b.co"}).status_code == 200


def test_old_database_gets_rating_column(tmp_path, monkeypatch):
    import sqlite3
    path = tmp_path / "old.db"
    sqlite3.connect(path).execute(
        "CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL, "
        "content TEXT NOT NULL, category TEXT, sentiment TEXT, escalated INTEGER DEFAULT 0, "
        "created_at TEXT DEFAULT CURRENT_TIMESTAMP)")
    monkeypatch.setattr(server, "DB_PATH", str(path))
    assert TestClient(server.app).get("/api/sessions/x/messages").json() == []


def test_public_stats_are_counts_only(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "Billing", "Neutral", "Sure.")
    c.post("/api/chat", json={"session_id": "p", "message": "invoice please"})
    assert c.get("/api/public-stats?range=week").json() == {"total": 1, "by_category": {"Billing": 1}}


def test_keep_alive_starts_only_on_render(tmp_path, monkeypatch):
    started = []
    monkeypatch.setattr(server.threading, "Thread", lambda target, args, daemon: type(
        "T", (), {"start": lambda self: started.append(args)})())
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    server.start_keep_alive()
    assert started == []
    monkeypatch.setenv("RENDER_EXTERNAL_URL", "https://x.onrender.com/")
    server.start_keep_alive()
    assert started == [("https://x.onrender.com",)]
    monkeypatch.setenv("KEEP_ALIVE", "0")
    server.start_keep_alive()
    assert len(started) == 1
    assert client(tmp_path, monkeypatch).get("/api/health").json() == {"ok": True}


def test_agent_reply_reaches_customer_and_tracks_times(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "Billing", "Negative")
    c.post("/api/chat", json={"session_id": "cust", "message": "Charged twice!"})

    assert c.post("/api/tickets/1/reply", json={"message": "Refunded."}).status_code == 401
    assert c.post("/api/tickets/9/reply", json={"message": "x"}, headers=AGENT).status_code == 404
    r = c.post("/api/tickets/1/reply", json={"message": "Refunded.", "resolve": True}, headers=AGENT)
    assert r.json() == {"id": 1, "status": "resolved"}

    msgs = c.get("/api/sessions/cust/messages").json()
    assert (msgs[-1]["role"], msgs[-1]["content"]) == ("agent", "Refunded.")
    t = c.get("/api/tickets", headers=AGENT).json()[0]
    assert t["first_reply_at"] and t["resolved_at"]
    s = c.get("/api/stats", headers=AGENT).json()
    assert s["avg_first_reply_minutes"] is not None
    assert s["daily"][0]["total"] == 1 and s["daily"][0]["negative"] == 1


def test_suggest_reply_uses_conversation(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    use_fake_llm(monkeypatch, "Billing", "Negative")
    c.post("/api/chat", json={"session_id": "s", "message": "Charged twice!"})
    seen = {}
    monkeypatch.setattr(support, "suggest_reply",
                        lambda conv, cat, sent: seen.update(conv=conv, cat=cat) or "So sorry, refunding now.")
    assert c.post("/api/tickets/1/suggest", headers=AGENT).json() == {"draft": "So sorry, refunding now."}
    assert "Customer: Charged twice!" in seen["conv"] and seen["cat"] == "Billing"
    assert c.post("/api/tickets/1/suggest").status_code == 401


def test_escalation_posts_webhook(tmp_path, monkeypatch):
    c = client(tmp_path, monkeypatch)
    sent = []
    monkeypatch.setenv("ESCALATION_WEBHOOK_URL", "https://hooks.example/x")
    monkeypatch.setattr(server.threading, "Thread", lambda target, daemon: type(
        "T", (), {"start": lambda self: target()})())
    monkeypatch.setattr(server.urllib.request, "urlopen",
                        lambda req, timeout: sent.append(req) or type("R", (), {"close": lambda self: None})())
    use_fake_llm(monkeypatch, "Billing", "Negative")
    c.post("/api/chat", json={"session_id": "w", "message": "Awful service"})
    assert len(sent) == 1 and sent[0].full_url == "https://hooks.example/x"
    payload = json.loads(sent[0].data)
    assert "ticket #1" in payload["text"] and "Awful service" not in payload["text"]
    assert payload["allowed_mentions"] == {"parse": []}
    assert c.get("/api/integrations", headers=AGENT).json() == {"webhook": True}
