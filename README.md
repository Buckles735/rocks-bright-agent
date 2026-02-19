# The Rocks Bright — Agentic EDM Automation

A full-stack agent that listens to social media for travel intent signals, classifies them with AI, drafts targeted email campaigns, and sends them to your subscriber list — with your approval.

Built for **The Rocks Bright** (boutique riverside accommodation, Bright VIC).

---

## Architecture

```
┌─────────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  SOCIAL SOURCES     │     │  EXPRESS SERVER   │     │  REACT DASHBOARD│
│                     │     │                   │     │                 │
│  Reddit API ────────┼────▶│  Cron Polling     │     │  Signal Feed    │
│  Google Alerts RSS ─┼────▶│  AI Classifier    │◀───▶│  EDM Preview    │
│  Brand24 API ───────┼────▶│  EDM Generator    │     │  Approve/Reject │
│  Manual Paste ──────┼────▶│  Mailchimp Send   │     │  Settings       │
│                     │     │  SQLite DB        │     │                 │
└─────────────────────┘     └──────────────────┘     └─────────────────┘
```

**Stack:** Node.js/Express backend · React + Vite frontend · SQLite database · Claude API (classification + EDM drafting) · Mailchimp (campaigns)

---

## Quick Start

### 1. Install

```bash
git clone https://github.com/YOUR_USERNAME/rocks-bright-agent.git
cd rocks-bright-agent
npm install
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env` with your API keys (see setup guides below).

**Minimum to get started:** Just add `ANTHROPIC_API_KEY` — everything else is optional and can be added incrementally.

### 3. Run

```bash
npm run dev
```

This starts both the backend (port 3001) and frontend (port 5173) concurrently.

Open **http://localhost:5173**

---

## Service Setup Guides

### Claude API (Required — AI Classification + EDM Drafting)

1. Get an API key from [console.anthropic.com](https://console.anthropic.com)
2. Add to `.env`:
   ```
   ANTHROPIC_API_KEY=sk-ant-api03-XXXXXXXX
   ```

### Reddit API

1. Go to [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps)
2. Click "create another app" → select "script" type
3. Note the client ID (under app name) and secret
4. Add to `.env`:
   ```
   REDDIT_CLIENT_ID=your_client_id
   REDDIT_CLIENT_SECRET=your_secret
   REDDIT_USERNAME=your_reddit_username
   REDDIT_PASSWORD=your_reddit_password
   ```

### Google Alerts RSS

1. Go to [google.com/alerts](https://www.google.com/alerts)
2. Create alerts for keywords like:
   - `"Bright Victoria" cycling accommodation`
   - `"Murray to Mountains" stay`
   - `"Mt Buffalo" bike friendly`
3. Set delivery to "RSS feed" (not email)
4. Copy the RSS feed URLs
5. Add to `.env` (comma-separated):
   ```
   GOOGLE_ALERTS_RSS_URLS=https://www.google.com/alerts/feeds/xxx,https://www.google.com/alerts/feeds/yyy
   ```

### Brand24

1. Sign up at [brand24.com](https://brand24.com)
2. Create a project monitoring your keywords
3. Get API key from Settings → API
4. Add to `.env`:
   ```
   BRAND24_API_KEY=your_api_key
   BRAND24_PROJECT_ID=your_project_id
   ```

Brand24 also supports webhooks. Point them at:
```
https://your-domain.com/api/webhook/brand24
```

### Mailchimp

1. Sign up at [mailchimp.com](https://mailchimp.com) (free tier works)
2. Go to Account → Extras → API Keys → Create A Key
3. The server prefix is the `usXX` part of your key
4. Add to `.env`:
   ```
   MAILCHIMP_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx-us21
   MAILCHIMP_SERVER_PREFIX=us21
   ```

**Without Mailchimp:** The agent still works — it generates and stores EDM drafts. You can copy the HTML and send manually. Once Mailchimp is connected, it creates real campaigns.

---

## How It Works

### 1. Listen (Automated)
The agent polls Reddit, Google Alerts RSS, and Brand24 on configurable intervals (default: every 10-30 minutes). New signals are stored in the SQLite database.

### 2. Classify (AI)
Claude AI analyzes each post and returns:
- **Segment:** Cyclist / Couple / Other
- **Timing:** Midweek / Weekend / Unknown
- **Intent Score:** 0-100 (how likely they're looking for accommodation)
- **Hooks:** Key marketing angles detected
- **Compliance Flag:** Whether the post contains personal data

### 3. Draft EDM (AI)
For high-intent signals, Claude generates a complete email:
- 3 subject line options
- Preheader text
- 120-180 word body (warm, premium, not salesy)
- CTA button text
- P.S. line
- Optional midweek offer
- Full HTML version (email-client compatible)

### 4. Approve (You)
In the dashboard, you:
- Review the EDM preview (text + HTML)
- Edit the body if needed
- Select a subject line
- Choose send schedule (Now / Sunday 7PM / Monday 7:30AM)
- Approve or reject

### 5. Send (Mailchimp)
On approval, the agent:
- Creates a Mailchimp campaign targeted to the right segment
- Sets the HTML content
- Sends immediately or schedules for your chosen time

---

## API Reference

All endpoints are under `/api`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/status` | Service health + signal counts |
| GET | `/api/signals` | List signals (filters: status, segment, min_score) |
| POST | `/api/signals` | Add manual signal |
| POST | `/api/signals/:id/classify` | Classify one signal |
| POST | `/api/classify-all` | Classify all new signals |
| POST | `/api/signals/:id/generate-edm` | Generate EDM for signal |
| GET | `/api/edms` | List EDM drafts |
| GET | `/api/edms/:id` | Get EDM detail |
| PATCH | `/api/edms/:id` | Edit EDM (body, subject) |
| POST | `/api/edms/:id/approve` | Approve + send campaign |
| POST | `/api/edms/:id/reject` | Reject campaign |
| POST | `/api/poll/all` | Manually trigger all source polling |
| GET | `/api/settings` | Get agent settings |
| PUT | `/api/settings/:key` | Update a setting |

---

## Deployment

### Render / Railway / Fly.io

```bash
npm run build
npm start
```

Set environment variables in the platform dashboard. The production server serves both the API and the built frontend.

### Docker

```dockerfile
FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "start"]
```

---

## Compliance

- EDMs sent **only** to opted-in subscribers (past guests, enquiries, lead magnet sign-ups)
- Social posts monitored for **market signals only** — no personal data scraped
- Compliance flags auto-detected by AI classifier
- Compliant with Australia's **Spam Act 2003**
- All campaigns require human approval before sending

---

## License

Private — The Rocks Bright / Omniex
