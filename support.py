"""LangGraph support pipeline shared by the Streamlit app and the FastAPI server."""
import os
import re
from functools import lru_cache
from typing import TypedDict

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langgraph.graph import StateGraph, END

load_dotenv()

CATEGORIES = ["Technical", "Billing", "General"]
SENTIMENTS = ["Positive", "Neutral", "Negative"]


@lru_cache
def get_llm():
    from langchain_groq import ChatGroq  # imported lazily so tests can run without a key
    # qwen/qwen3-32b was shut down by Groq on 2026-07-17; override with GROQ_MODEL when this one retires.
    return ChatGroq(model=os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"), temperature=0)


class State(TypedDict, total=False):
    query: str
    history: str  # earlier turns as "Customer: ...\nAgent: ..." lines
    category: str
    sentiment: str
    response: str
    escalated: bool


def clean(text: str) -> str:
    # some models prepend <think>...</think> reasoning; drop it.
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S).strip()


def pick(text: str, options: list[str], default: str) -> str:
    """Map free-form model output to one allowed label."""
    lowered = text.lower()
    return next((o for o in options if o.lower() in lowered), default)


def ask(template: str, **values) -> str:
    chain = ChatPromptTemplate.from_template(template) | get_llm()
    return clean(chain.invoke(values).content)


def categorize(state: State) -> State:
    out = ask(
        "Categorize the following customer query into one of: Technical, Billing, General. "
        "Respond with only one word.\nQuery: {query}",
        query=state["query"],
    )
    return {"category": pick(out, CATEGORIES, "General")}


def analyze_sentiment(state: State) -> State:
    out = ask(
        "Analyze the sentiment of the following customer query. "
        "Respond with only one word: Positive, Neutral, or Negative.\nQuery: {query}",
        query=state["query"],
    )
    return {"sentiment": pick(out, SENTIMENTS, "Neutral")}


def respond(kind: str):
    def node(state: State) -> State:
        out = ask(
            "You are a friendly, concise customer support agent handling a {kind} request. "
            "Use the conversation so far for context.\n\n"
            "Conversation so far:\n{history}\n\nCustomer: {query}\nAgent:",
            kind=kind,
            history=state.get("history") or "(none)",
            query=state["query"],
        )
        return {"response": out, "escalated": False}
    return node


def escalate(state: State) -> State:
    return {
        "response": "I'm sorry for the trouble. I've escalated this to a human agent, "
        "who will follow up with you shortly.",
        "escalated": True,
    }


def route_query(state: State) -> str:
    if state["sentiment"] == "Negative":
        return "escalate"
    return {"Technical": "handle_technical", "Billing": "handle_billing"}.get(
        state["category"], "handle_general"
    )


workflow = StateGraph(State)
workflow.add_node("categorize", categorize)
workflow.add_node("analyze_sentiment", analyze_sentiment)
workflow.add_node("handle_technical", respond("technical support"))
workflow.add_node("handle_billing", respond("billing"))
workflow.add_node("handle_general", respond("general"))
workflow.add_node("escalate", escalate)
workflow.set_entry_point("categorize")
workflow.add_edge("categorize", "analyze_sentiment")
workflow.add_conditional_edges(
    "analyze_sentiment",
    route_query,
    ["escalate", "handle_technical", "handle_billing", "handle_general"],
)
for node in ["handle_technical", "handle_billing", "handle_general", "escalate"]:
    workflow.add_edge(node, END)

app_graph = workflow.compile()


def run(query: str, history: str = "") -> State:
    return app_graph.invoke({"query": query, "history": history})


def suggest_reply(conversation: str, category: str, sentiment: str) -> str:
    """Draft a reply for a human agent handling an escalated ticket."""
    return ask(
        "You are drafting a reply for a human customer support agent. The customer's issue is {category} "
        "and their sentiment is {sentiment}. Write a short, warm reply that: acknowledges the frustration "
        "in one sentence, apologises once without excuses, states a concrete next step or resolution, and "
        "asks for any missing detail (order number, email, device) only if needed. No placeholders like "
        "[Name]. Under 120 words.\n\nConversation:\n{conversation}\n\nAgent reply:",
        category=category or "General", sentiment=sentiment or "Negative", conversation=conversation,
    )
