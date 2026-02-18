# The Rocks Bright — Agentic EDM Automation Prototype

A fully interactive prototype demonstrating an agentic workflow for social listening → AI classification → EDM generation → approval → campaign send.

Built for **The Rocks Bright** (boutique riverside accommodation, Bright VIC).

![Agent Preview](https://img.shields.io/badge/status-prototype-green)

---

## What It Does

| Step | Action |
|------|--------|
| **1. Listen** | Scans Reddit, X, Facebook for intent signals (cycling, couples, midweek travel in Bright) |
| **2. Classify** | AI tags each signal: Segment (Cyclist/Couple), Timing (Midweek/Weekend), Intent Score, Hooks |
| **3. Draft EDM** | Generates a targeted email with 3 subject lines, editable body, CTA, P.S. line |
| **4. Approve** | You review, pick subject line, choose send schedule, approve or reject |
| **5. Send** | Campaign dispatched to the right Mailchimp/Klaviyo segment |

---

## Quick Start

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/rocks-bright-agent.git
cd rocks-bright-agent

# Install dependencies
npm install

# Run dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Deploy to GitHub Pages (free hosting)

### 1. Update `vite.config.js`

Add the `base` property matching your repo name:

```js
export default defineConfig({
  plugins: [react()],
  base: "/rocks-bright-agent/",
});
```

### 2. Build

```bash
npm run build
```

### 3. Deploy with `gh-pages`

```bash
npm install --save-dev gh-pages
```

Add to `package.json` scripts:

```json
"deploy": "gh-pages -d dist"
```

Then:

```bash
npm run build
npm run deploy
```

Your site will be live at: `https://YOUR_USERNAME.github.io/rocks-bright-agent/`

---

## Push to GitHub (first time)

```bash
# Initialise git
git init
git add .
git commit -m "Initial commit — Rocks Bright agentic EDM prototype"

# Create repo on GitHub (via github.com or CLI), then:
git remote add origin https://github.com/YOUR_USERNAME/rocks-bright-agent.git
git branch -M main
git push -u origin main
```

---

## Deploy to Vercel (alternative, even faster)

1. Push to GitHub (above)
2. Go to [vercel.com](https://vercel.com)
3. Import your repo
4. Framework: **Vite** (auto-detected)
5. Click Deploy

Live URL in ~30 seconds.

---

## Production Roadmap

This prototype simulates the workflow with mock data. To make it production:

| Component | Tool | Notes |
|-----------|------|-------|
| Social Listener | Brand24 / Mention / Google Alerts RSS | Real-time intent capture |
| Storage | Airtable / Supabase | Signal database |
| AI Classifier | OpenAI API / Claude API | Replace mock classifier |
| EDM Send | Mailchimp / Klaviyo API | Segment-targeted campaigns |
| Approval | Slack bot / Email webhook | Approve/reject with buttons |
| Orchestration | Zapier / Make.com / n8n | Glue it all together |

---

## Compliance

- EDMs sent **only** to opted-in subscribers (past guests, enquiries, lead magnet sign-ups)
- Social posts monitored for **market signals only** — no personal data scraped
- Compliant with Australia's **Spam Act 2003**

---

## License

Private — The Rocks Bright / Omniex
