# SupportAI: AI Customer Support Assistant

**Live demo: [support.amritkumar.dev](https://support.amritkumar.dev)** · Agent Desk: click **Agent Login**; the demo
password is shown on the sign-in page.

An AI customer support desk built with **LangGraph + Groq**, a **FastAPI** backend and a **React** frontend. Customers get
streaming answers in their own language, grounded in help articles. Upset customers are handed to a human agent, who
gets an AI summary, a priority, a drafted reply and live analytics.

![SupportAI home page](docs/home.png)

| Customer chat | Agent Desk |
| --- | --- |
| ![Streaming answer with sources, mood meter and follow-ups](docs/chat.png) | ![Ticket with AI summary, priority and canned replies](docs/agent.png) |
| **Demo sign-in** | **Analytics (dark mode)** |
| ![Sign-in page revealing the demo password](docs/signin.png) | ![AI weekly insights and charts](docs/analytics.png) |

---

## What it does

### For customers
- **Streaming replies**: answers appear word by word, formatted with bold text and lists.
- **Any language**: write (or speak) in Hindi, Spanish or anything else; the reply comes back in the same language.
- **Answers from help articles**: replies use the knowledge base in [`kb/`](kb) and show which article they came from.
- **Smart follow-ups**: three suggested next questions after every answer, one click to ask.
- **Voice input**: speak your message (browser speech recognition).
- **Screenshots**: attach an image; a vision model reads it (error messages included) and the assistant answers.
- **Live mood meter**: shows how the conversation feels, from upset to happy.
- **Talk to a human** at any time, plus automatic escalation when a message reads as negative. The customer gets a
  ticket number, a live ticket status, "Support team is typing…" and the agent's reply right in the chat.
- **Chat summary and transcript download**, and an optional **email copy of the agent's reply** (Resend).
- **Dark mode**, and a chat widget you can embed on any website.

### For support agents (Agent Desk)
- **Demo login**: with `DEMO_MODE=1` the sign-in page shows the password with a decode animation.
- **Tickets** with an **AI summary and priority** (High / Medium / Low), waiting time with an overdue flag after 30
  minutes, live thread updates and "Customer is typing…".
- **Reply box** with **Draft with AI**, **canned replies**, **Send** / **Send & resolve**, and a step-by-step playbook
  for handling upset customers in each desk.
- **Analytics**: **AI weekly insights and top topics**, queries per day split by sentiment, escalation rate,
  satisfaction from ratings, average time to first human reply.
- **Integrations**: copy-paste chat widget and Slack/Discord escalation alerts.

---

## How the AI works

```
message ──► analyze (category | sentiment | language, one LLM call)
              │
              ├─ Negative ──► escalate ──► ticket + AI summary/priority + Slack/Discord alert
              │
              └─ otherwise ──► retrieve help articles ──► Technical / Billing / General answer
                                                           (streamed, in the customer's language)
                                                           ──► follow-up suggestions
```

- [`support.py`](support.py): the LangGraph pipeline (`analyze → route → respond | escalate`), the streaming variant,
  knowledge-base retrieval, screenshot description, follow-ups, ticket brief, chat summary, weekly insights and the
  agent reply draft.
- [`server.py`](server.py): FastAPI + SQLite: chat (JSON and NDJSON streaming), tickets, typing status, ratings,
  analytics, insights and the demo login.
- [`web/`](web): React 18 + Vite + Tailwind CSS 3.4. Icons from [Lucide](https://lucide.dev); the dithered hero
  background and the gooey button are from [KavynUI](https://www.kavynui.com) (`web/src/kavyn/`).

Add or edit help articles by dropping Markdown files in `kb/` (first line `# Title`).

---

## Run it locally

```bash
git clone https://github.com/amrit2603/ai-customer-support-assistant.git
cd ai-customer-support-assistant
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
echo GROQ_API_KEY=your-key > .env
echo AGENT_TOKEN=pick-a-long-random-string >> .env   # Agent Desk password

cd web && npm install && npm run build && cd ..
uvicorn server:app --port 8000      # open http://localhost:8000
```

For frontend development run `npm run dev` in `web/` (proxies `/api` to port 8000).

### Settings

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Required. Groq API key. |
| `AGENT_TOKEN` | Required for the Agent Desk. Staff routes return 503 without it. |
| `DEMO_MODE` | `1` shows the agent password on the sign-in page, so anyone can try the desk. **Anyone can then read every chat and reply as staff**: use it only for a public demo. |
| `GROQ_MODEL` | Chat model, default `openai/gpt-oss-120b`. |
| `GROQ_VISION_MODEL` | Screenshot model, default `qwen/qwen3.8-27b`. |
| `ESCALATION_WEBHOOK_URL` | Slack or Discord incoming webhook; every escalation posts there. |
| `DATABASE_URL` | Postgres URL (for example [Neon](https://neon.tech), free). Chats and tickets then survive restarts and deploys. Without it the app uses SQLite. |
| `RESEND_API_KEY` | [Resend](https://resend.com) key. Customers with an open ticket can ask for an email copy of agent replies. Ignored while `DEMO_MODE=1`, because a public password would let anyone email anyone. |
| `RESEND_FROM` | Sender, for example `SupportAI <support@yourdomain.com>`; the domain must be verified in Resend. Default `onboarding@resend.dev` only delivers to your own Resend account email. |
| `SUPPORT_DB` | SQLite path when `DATABASE_URL` is not set, default `support.db` (`/data/support.db` in Docker). |

**Embed the chat on another site** (for example a portfolio):

```html
<script src="https://support.amritkumar.dev/widget.js" defer></script>
```

---

## Deploy

### Render (free)
1. On render.com choose **New → Blueprint** and pick this repo. Render reads [`render.yaml`](render.yaml).
2. Paste your `GROQ_API_KEY`. `AGENT_TOKEN` is generated for you, and `DEMO_MODE=1` shows it on the sign-in page.
   Remove `DEMO_MODE` for a real support team.
3. Every push to the deployed branch redeploys.

The free plan sleeps after 15 idle minutes (the app pings itself every 10 minutes to stay awake) and has no
persistent disk. Set `DATABASE_URL` to a free [Neon](https://neon.tech) Postgres database (use the pooled connection
string) so chats and tickets survive deploys; tables are created on first start.

### Docker

```bash
docker build -t supportai .
docker run -p 8000:8000 -e GROQ_API_KEY=... -e AGENT_TOKEN=... -v supportai-data:/data supportai
```

---

## Tests

```bash
pytest
```

The tests use a fake chat model, so they need no API key. To run the same tests on Postgres, set
`TEST_DATABASE_URL` to a direct (non-pooled) Postgres URL; each test uses its own temporary schema and drops it.

## Streamlit version

The original Streamlit prototype still works: `streamlit run app.py`.
[Watch the original demo video](https://github.com/user-attachments/assets/86dba25c-c910-403e-9954-68bf5a23242a).
