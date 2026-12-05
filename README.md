# AI Customer Support Assistant

An AI-powered Customer Support Assistant built using Streamlit and Large Language Models (LLMs).  
The system performs real-time query classification, sentiment analysis, intelligent response generation, and smart human escalation when necessary.

Unlike a basic chatbot, this project implements a structured decision pipeline that determines whether to respond automatically, redirect, or escalate to human support.

---

## Overview

The system processes each customer query through a multi-step AI workflow:

1. Query Classification  
2. Sentiment Analysis (Positive / Neutral / Negative)  
3. Decision Engine  
4. Response Generation or Human Escalation  

If the detected sentiment is strongly negative or critical, the system flags the case for human intervention instead of responding blindly.

---

## Features

- Automated Query Classification  
- Sentiment Detection (Positive / Neutral / Negative)  
- Color-coded Sentiment Output  
  - 🟢 Positive  
  - 🔴 Negative  
  - ⚪ Neutral  
- Real-time AI Response Generation  
- Smart Escalation Logic  
- Clean and Interactive Streamlit UI  

---

## Demo Video

Watch the project demo here:

[▶ Watch Demo Video]([streamlit-app-2026-03-03-20-32-23.webm](https://github.com/user-attachments/assets/86dba25c-c910-403e-9954-68bf5a23242a))

---

## Screenshots

(<img width="1912" height="1741" alt="screencapture-localhost-8501-2026-03-03-20_48_22" src="https://github.com/user-attachments/assets/8a3476db-3b52-4262-8c7a-ebbf3d35b412" />[streamlit-app-2026-03-03-20-32-23.webm](https://github.com/user-attachments/assets/d9c63809-bfde-4d98-8b76-454fa56d36fc)
<img width="1912" height="2147" alt="screencapture-localhost-8501-2026-03-03-20_43_49" src="https://github.com/user-attachments/assets/aab6fcb6-a636-4ecb-9440-3bb5e9d951d2" />
<img width="1912" height="1741" alt="screencapture-localhost-8501-2026-03-03-20_48_22" src="https://github.com/user-attachments/assets/3b38e8ca-3487-4d69-b3c6-647ce180eccb" />
<img width="1912" height="2410" alt="screencapture-localhost-8501-2026-03-03-20_49_20" src="https://github.com/user-attachments/assets/5b248964-5653-4f0b-8a9a-418c414f3ef2" />
<img width="1912" height="1624" alt="screencapture-localhost-8501-2026-03-03-20_49_54" src="https://github.com/user-attachments/assets/5688417f-e0be-43dc-8566-30bc04fb5a4a" />
)


---

## Installation and Setup

```bash
git clone https://github.com/amrit2603/ai-customer-support-assistant.git
cd ai-customer-support-assistant
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
echo GROQ_API_KEY=your-key > .env
echo AGENT_TOKEN=pick-a-long-random-string >> .env   # staff password for Tickets/Analytics
# optional: GROQ_MODEL=openai/gpt-oss-120b (the default; change it if Groq retires the model)
```

### Web app (React frontend + FastAPI)

```bash
cd web && npm install && npm run build && cd ..
uvicorn server:app --port 8000      # open http://localhost:8000
```

For frontend development run `npm run dev` in `web/` (proxies `/api` to port 8000).

The website includes:
- **Landing page**: hero, live Support Desk counters (Day / Week / Month / All), how it works, FAQ
- **Chat** (full page and a floating widget) with conversation memory, formatted answers (bold, lists),
  quick-start questions and thumbs up/down ratings. Escalated chats show human replies live.
- **Agent Desk** (needs `AGENT_TOKEN`):
  - **Tickets**: waiting time with an overdue flag after 30 minutes, the full conversation, a reply box with
    **Draft with AI** (an empathetic reply drafted from the conversation), **Send** / **Send & resolve**, and a
    step-by-step guide for handling upset customers in each desk
  - **Analytics**: queries per day for 14 days split by sentiment, escalation rate, satisfaction from ratings,
    average time to first human reply, category and sentiment breakdowns
  - **Integrations**: a copy-paste chat widget for any website, and Slack/Discord escalation alerts
- **Mailing list** signup and a cookie notice in the footer
- Icons from [Lucide](https://lucide.dev) (ISC licence). Put an illustration at `web/public/hero.png` to fill
  the large hero tile.

**Optional settings**
- `ESCALATION_WEBHOOK_URL`: a Slack or Discord incoming-webhook URL; every escalation posts there.
- `GROQ_MODEL`: override the model (default `openai/gpt-oss-120b`).

**Embed the chat on another site** (for example your portfolio):

```html
<script src="https://support.amritkumar.dev/widget.js" defer></script>
```

Data is stored in `support.db` (SQLite).

### Deploy with Docker

```bash
docker build -t supportai .
docker run -p 8000:8000 -e GROQ_API_KEY=... -e AGENT_TOKEN=... -v supportai-data:/data supportai
```

The image serves the site and API on `$PORT` (default 8000). Any Docker host works (Render, Railway, Fly.io);
attach a persistent volume at `/data` or tickets and chats are lost on restart.

### Deploy to Render (free)

1. On render.com, choose **New → Blueprint** and pick this GitHub repo. Render reads `render.yaml`.
2. Paste your `GROQ_API_KEY` when asked. `AGENT_TOKEN` is generated for you: copy it from the service's
   **Environment** tab to sign in to the agent dashboard.
3. Every push to the deployed branch redeploys automatically.

The free plan sleeps after 15 minutes without visitors (the next visit takes about a minute to wake it) and has no
persistent disk, so chats and tickets reset on each restart or deploy. Add a Render disk mounted at `/data` on a paid
plan to keep them.

### Streamlit app

```bash
streamlit run app.py
```

### Tests

```bash
pytest
```
