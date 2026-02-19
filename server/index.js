import "dotenv/config";
import express from "express";
import cors from "cors";
import cron from "node-cron";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

import { getDb } from "./db/setup.js";
import apiRoutes from "./routes/api.js";
import { pollReddit } from "./services/reddit.js";
import { pollGoogleAlerts } from "./services/rss.js";
import { pollBrand24 } from "./services/brand24.js";
import { classifyNewSignals } from "./services/classifier.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// API routes
app.use("/api", apiRoutes);

// Serve frontend in production
if (process.env.NODE_ENV === "production") {
  const distPath = join(__dirname, "..", "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(join(distPath, "index.html"));
  });
}

// Init database
getDb();
console.log("✅ Database ready");

// ──────────────────────────────────────────
// SCHEDULED POLLING
// ──────────────────────────────────────────

const redditInterval = parseInt(process.env.REDDIT_POLL_INTERVAL || "15");
const rssInterval = parseInt(process.env.RSS_POLL_INTERVAL || "30");
const brand24Interval = parseInt(process.env.BRAND24_POLL_INTERVAL || "10");

// Check if agent is enabled before polling
async function isAgentEnabled() {
  const db = getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key = 'agent_enabled'").get();
  return row?.value === "true";
}

// Reddit: every N minutes
cron.schedule(`*/${redditInterval} * * * *`, async () => {
  if (!(await isAgentEnabled())) return;
  try {
    await pollReddit();
    // Auto-classify if enabled
    const db = getDb();
    const autoClassify = db.prepare("SELECT value FROM settings WHERE key = 'auto_classify'").get();
    if (autoClassify?.value === "true" && process.env.ANTHROPIC_API_KEY) {
      await classifyNewSignals();
    }
  } catch (err) {
    console.error("❌ Reddit cron error:", err.message);
  }
});

// Google Alerts RSS: every N minutes
cron.schedule(`*/${rssInterval} * * * *`, async () => {
  if (!(await isAgentEnabled())) return;
  try {
    await pollGoogleAlerts();
  } catch (err) {
    console.error("❌ RSS cron error:", err.message);
  }
});

// Brand24: every N minutes
cron.schedule(`*/${brand24Interval} * * * *`, async () => {
  if (!(await isAgentEnabled())) return;
  try {
    await pollBrand24();
  } catch (err) {
    console.error("❌ Brand24 cron error:", err.message);
  }
});

// Start
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║   The Rocks Bright — Agentic EDM Agent       ║
║   Server running on http://localhost:${PORT}    ║
╠══════════════════════════════════════════════╣
║   Reddit polling:    every ${String(redditInterval).padStart(2)}min             ║
║   RSS polling:       every ${String(rssInterval).padStart(2)}min             ║
║   Brand24 polling:   every ${String(brand24Interval).padStart(2)}min             ║
╚══════════════════════════════════════════════╝
  `);

  // Log service status
  const services = {
    Reddit: !!process.env.REDDIT_CLIENT_ID,
    "Google Alerts": !!process.env.GOOGLE_ALERTS_RSS_URLS,
    Brand24: !!process.env.BRAND24_API_KEY,
    "Claude AI": !!process.env.ANTHROPIC_API_KEY,
    Mailchimp: !!process.env.MAILCHIMP_API_KEY,
  };

  for (const [name, ok] of Object.entries(services)) {
    console.log(`  ${ok ? "✅" : "⚠️ "} ${name}: ${ok ? "configured" : "not configured"}`);
  }
  console.log("");
});

export default app;
