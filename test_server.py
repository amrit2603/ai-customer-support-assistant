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
                 "escalated": False, "ticket_id": None}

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
