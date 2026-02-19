import { Router } from "express";
import { getDb } from "../db/setup.js";
import { classifySignal, classifyNewSignals, generateEdm } from "../services/classifier.js";
import { pollReddit } from "../services/reddit.js";
import { pollGoogleAlerts } from "../services/rss.js";
import { pollBrand24, handleBrand24Webhook } from "../services/brand24.js";
import { pingMailchimp, getOrCreateList, createCampaign, rejectCampaign } from "../services/mailchimp.js";

const router = Router();

// ──────────────────────────────────────────
// SIGNALS
// ──────────────────────────────────────────

// Get all signals with optional filters
router.get("/signals", (req, res) => {
  const db = getDb();
  const { status, segment, min_score, limit = 50 } = req.query;

  let query = "SELECT * FROM signals WHERE 1=1";
  const params = [];

  if (status) {
    query += " AND status = ?";
    params.push(status);
  }
  if (segment) {
    query += " AND segment = ?";
    params.push(segment);
  }
  if (min_score) {
    query += " AND intent_score >= ?";
    params.push(parseInt(min_score));
  }

  query += " ORDER BY detected_at DESC LIMIT ?";
  params.push(parseInt(limit));

  const signals = db.prepare(query).all(...params);

  // Parse JSON fields
  const parsed = signals.map((s) => ({
    ...s,
    hooks: s.hooks ? JSON.parse(s.hooks) : [],
  }));

  res.json(parsed);
});

// Get single signal
router.get("/signals/:id", (req, res) => {
  const db = getDb();
  const signal = db.prepare("SELECT * FROM signals WHERE id = ?").get(req.params.id);
  if (!signal) return res.status(404).json({ error: "Signal not found" });

  signal.hooks = signal.hooks ? JSON.parse(signal.hooks) : [];
  res.json(signal);
});

// Add manual signal
router.post("/signals", (req, res) => {
  const db = getDb();
  const { post_text, source = "manual", source_url = "", source_author = "Manual Entry" } = req.body;

  if (!post_text) return res.status(400).json({ error: "post_text required" });

  const result = db.prepare(`
    INSERT INTO signals (source, source_url, source_author, post_text, post_date, status)
    VALUES (?, ?, ?, ?, datetime('now'), 'new')
  `).run(source, source_url, source_author, post_text.slice(0, 2000));

  res.json({ id: result.lastInsertRowid, status: "new" });
});

// Delete signal
router.delete("/signals/:id", (req, res) => {
  const db = getDb();
  db.prepare("DELETE FROM signals WHERE id = ?").run(req.params.id);
  res.json({ success: true });
});

// ──────────────────────────────────────────
// CLASSIFICATION
// ──────────────────────────────────────────

// Classify a single signal
router.post("/signals/:id/classify", async (req, res) => {
  try {
    const result = await classifySignal(parseInt(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Classify all new signals
router.post("/classify-all", async (req, res) => {
  try {
    const results = await classifyNewSignals();
    res.json({ classified: results.length, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ──────────────────────────────────────────
// EDM DRAFTS
// ──────────────────────────────────────────

// Generate EDM for a signal
router.post("/signals/:id/generate-edm", async (req, res) => {
  try {
    const result = await generateEdm(parseInt(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all EDM drafts
router.get("/edms", (req, res) => {
  const db = getDb();
  const { status } = req.query;

  let query = "SELECT e.*, s.post_text as signal_text, s.source as signal_source, s.intent_score as signal_intent FROM edm_drafts e LEFT JOIN signals s ON e.signal_id = s.id WHERE 1=1";
  const params = [];

  if (status) {
    query += " AND e.status = ?";
    params.push(status);
  }

  query += " ORDER BY e.created_at DESC";

  const edms = db.prepare(query).all(...params);
  const parsed = edms.map((e) => ({
    ...e,
    subjects: e.subjects ? JSON.parse(e.subjects) : [],
  }));

  res.json(parsed);
});

// Get single EDM
router.get("/edms/:id", (req, res) => {
  const db = getDb();
  const edm = db.prepare(`
    SELECT e.*, s.post_text as signal_text, s.source as signal_source, s.intent_score as signal_intent, s.hooks as signal_hooks
    FROM edm_drafts e LEFT JOIN signals s ON e.signal_id = s.id
    WHERE e.id = ?
  `).get(req.params.id);

  if (!edm) return res.status(404).json({ error: "EDM not found" });

  edm.subjects = edm.subjects ? JSON.parse(edm.subjects) : [];
  edm.signal_hooks = edm.signal_hooks ? JSON.parse(edm.signal_hooks) : [];
  res.json(edm);
});

// Update EDM (edit body, select subject, etc.)
router.patch("/edms/:id", (req, res) => {
  const db = getDb();
  const { body, selected_subject, send_schedule } = req.body;

  const updates = [];
  const params = [];

  if (body !== undefined) {
    updates.push("body = ?");
    params.push(body);
  }
  if (selected_subject !== undefined) {
    updates.push("selected_subject = ?");
    params.push(selected_subject);
  }
  if (send_schedule !== undefined) {
    updates.push("send_schedule = ?");
    params.push(send_schedule);
  }

  if (updates.length === 0) return res.status(400).json({ error: "Nothing to update" });

  updates.push("updated_at = datetime('now')");
  params.push(req.params.id);

  db.prepare(`UPDATE edm_drafts SET ${updates.join(", ")} WHERE id = ?`).run(...params);
  res.json({ success: true });
});

// ──────────────────────────────────────────
// CAMPAIGNS (approve / reject / send)
// ──────────────────────────────────────────

// Approve and send
router.post("/edms/:id/approve", async (req, res) => {
  try {
    const { schedule = "now" } = req.body;
    const result = await createCampaign(parseInt(req.params.id), schedule);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reject
router.post("/edms/:id/reject", (req, res) => {
  try {
    const result = rejectCampaign(parseInt(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Campaign log
router.get("/campaign-log", (req, res) => {
  const db = getDb();
  const logs = db.prepare(`
    SELECT cl.*, e.segment, e.subjects 
    FROM campaign_log cl 
    LEFT JOIN edm_drafts e ON cl.edm_id = e.id 
    ORDER BY cl.created_at DESC 
    LIMIT 100
  `).all();

  const parsed = logs.map((l) => ({
    ...l,
    details: l.details ? JSON.parse(l.details) : {},
    subjects: l.subjects ? JSON.parse(l.subjects) : [],
  }));

  res.json(parsed);
});

// ──────────────────────────────────────────
// POLLING (manual triggers)
// ──────────────────────────────────────────

router.post("/poll/reddit", async (req, res) => {
  try {
    const result = await pollReddit();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/poll/google-alerts", async (req, res) => {
  try {
    const result = await pollGoogleAlerts();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/poll/brand24", async (req, res) => {
  try {
    const result = await pollBrand24();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Poll ALL sources
router.post("/poll/all", async (req, res) => {
  const results = {};

  try { results.reddit = await pollReddit(); } catch (e) { results.reddit = { error: e.message }; }
  try { results.google_alerts = await pollGoogleAlerts(); } catch (e) { results.google_alerts = { error: e.message }; }
  try { results.brand24 = await pollBrand24(); } catch (e) { results.brand24 = { error: e.message }; }

  res.json(results);
});

// Brand24 webhook endpoint
router.post("/webhook/brand24", handleBrand24Webhook);

// ──────────────────────────────────────────
// SETTINGS
// ──────────────────────────────────────────

router.get("/settings", (req, res) => {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM settings").all();
  const settings = {};
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value);
    } catch {
      settings[row.key] = row.value;
    }
  }
  res.json(settings);
});

router.put("/settings/:key", (req, res) => {
  const db = getDb();
  const { value } = req.body;
  const stored = typeof value === "string" ? value : JSON.stringify(value);

  db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))")
    .run(req.params.key, stored);

  res.json({ success: true });
});

// ──────────────────────────────────────────
// STATUS / HEALTH
// ──────────────────────────────────────────

router.get("/status", async (req, res) => {
  const db = getDb();
  const mc = await pingMailchimp();

  const counts = db.prepare(`
    SELECT 
      COUNT(*) as total_signals,
      SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) as new_signals,
      SUM(CASE WHEN status = 'classified' THEN 1 ELSE 0 END) as classified_signals,
      SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent_campaigns
    FROM signals
  `).get();

  const edmCounts = db.prepare(`
    SELECT
      COUNT(*) as total_edms,
      SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_edms,
      SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent_edms
    FROM edm_drafts
  `).get();

  res.json({
    services: {
      reddit: !!process.env.REDDIT_CLIENT_ID,
      google_alerts: !!process.env.GOOGLE_ALERTS_RSS_URLS,
      brand24: !!process.env.BRAND24_API_KEY,
      anthropic: !!process.env.ANTHROPIC_API_KEY,
      mailchimp: mc,
    },
    signals: counts,
    edms: edmCounts,
  });
});

// ──────────────────────────────────────────
// STATS (for dashboard)
// ──────────────────────────────────────────

router.get("/stats", (req, res) => {
  const db = getDb();

  const signalsBySource = db.prepare(`
    SELECT source, COUNT(*) as count FROM signals GROUP BY source
  `).all();

  const signalsBySegment = db.prepare(`
    SELECT segment, COUNT(*) as count FROM signals WHERE segment IS NOT NULL GROUP BY segment
  `).all();

  const signalsByDay = db.prepare(`
    SELECT date(detected_at) as day, COUNT(*) as count 
    FROM signals 
    WHERE detected_at >= date('now', '-7 days')
    GROUP BY day ORDER BY day
  `).all();

  const avgIntentBySegment = db.prepare(`
    SELECT segment, ROUND(AVG(intent_score), 1) as avg_score
    FROM signals WHERE segment IS NOT NULL GROUP BY segment
  `).all();

  const recentCampaigns = db.prepare(`
    SELECT e.id, e.segment, e.subjects, e.status, e.sent_at, e.audience_size
    FROM edm_drafts e ORDER BY e.created_at DESC LIMIT 10
  `).all().map((e) => ({
    ...e,
    subjects: e.subjects ? JSON.parse(e.subjects) : [],
  }));

  res.json({
    signalsBySource,
    signalsBySegment,
    signalsByDay,
    avgIntentBySegment,
    recentCampaigns,
  });
});

export default router;
