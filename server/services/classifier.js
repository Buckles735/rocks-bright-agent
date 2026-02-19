import Anthropic from "@anthropic-ai/sdk";
import { getDb } from "../db/setup.js";

let client = null;

function getClient() {
  if (!client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY not configured");
    }
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

// ──────────────────────────────────────────
// 1. CLASSIFY a signal
// ──────────────────────────────────────────

const CLASSIFY_SYSTEM = `You are a marketing operations assistant for The Rocks Bright, a premium boutique riverside accommodation in Bright, Victoria, Australia. 

The property is:
- Located on the river in Bright
- Designed for singles or couples (two booking configurations)
- Has tier-one road-bike facilities (secure storage, rinse/clean, work area, easy ride access)
- Goal: fill midweek (Sun–Thu) nights
- Premium but not pretentious

Your job is to analyze social media posts and determine if they represent a real opportunity to market to similar audiences.`;

const CLASSIFY_USER = (postText) => `Analyze the following social post and determine if it's relevant to The Rocks Bright. Return ONLY valid JSON with no other text.

Post:
"""
${postText}
"""

Return this exact JSON structure:
{
  "relevant": true/false,
  "segment": "Cyclist" | "Couple" | "Other",
  "timing": "Midweek" | "Weekend" | "Unknown",
  "intent_score": 0-100,
  "hooks": ["hook1", "hook2", ...],
  "suggested_angle": "Brief description of the best marketing angle",
  "compliance_flag": true/false
}

Scoring guide:
- 80-100: Explicitly looking for accommodation in Bright, mentions cycling/couples, midweek
- 60-79: Planning a trip to Bright area, mentions relevant activities  
- 40-59: General interest in High Country cycling or Bright travel
- 20-39: Tangentially related (cycling in Victoria, general travel)
- 0-19: Not relevant

Set compliance_flag to true if the post contains personally identifiable information that shouldn't be stored, or if there's any other compliance risk.`;

export async function classifySignal(signalId) {
  const db = getDb();
  const signal = db.prepare("SELECT * FROM signals WHERE id = ?").get(signalId);

  if (!signal) throw new Error(`Signal ${signalId} not found`);

  const anthropic = getClient();

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [
      {
        role: "user",
        content: CLASSIFY_USER(signal.post_text),
      },
    ],
    system: CLASSIFY_SYSTEM,
  });

  const text = response.content[0].text;

  // Parse JSON from response (handle potential markdown wrapping)
  let result;
  try {
    const jsonStr = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    result = JSON.parse(jsonStr);
  } catch (e) {
    console.error("❌ Failed to parse classification JSON:", text);
    throw new Error("AI classification returned invalid JSON");
  }

  // Update the signal record
  db.prepare(`
    UPDATE signals SET
      segment = ?,
      timing = ?,
      intent_score = ?,
      hooks = ?,
      suggested_angle = ?,
      compliance_flag = ?,
      status = 'classified',
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    result.segment,
    result.timing,
    result.intent_score,
    JSON.stringify(result.hooks || []),
    result.suggested_angle || "",
    result.compliance_flag ? 1 : 0,
    signalId
  );

  return {
    ...result,
    signal_id: signalId,
  };
}

// Batch classify all new signals
export async function classifyNewSignals() {
  const db = getDb();
  const newSignals = db.prepare("SELECT id FROM signals WHERE status = 'new' ORDER BY detected_at DESC LIMIT 20").all();

  console.log(`🧠 Classifying ${newSignals.length} new signals...`);

  const results = [];
  for (const signal of newSignals) {
    try {
      const result = await classifySignal(signal.id);
      results.push(result);
      // Rate limit: don't hammer the API
      await new Promise((r) => setTimeout(r, 500));
    } catch (err) {
      console.error(`❌ Classification failed for signal ${signal.id}:`, err.message);
    }
  }

  const relevant = results.filter((r) => r.intent_score >= 40).length;
  console.log(`✅ Classified ${results.length} signals (${relevant} relevant)`);
  return results;
}


// ──────────────────────────────────────────
// 2. GENERATE EDM
// ──────────────────────────────────────────

const EDM_SYSTEM = `You write high-converting but honest EDMs for Australian accommodation businesses. Keep it warm, concise, premium, not salesy. Emphasize midweek availability.

You always return valid JSON and nothing else.`;

const EDM_USER = (segment, timing, hooks, angle) => `Write an EDM for the segment and hooks below.

Property:
- Name/brand: The Rocks Bright
- Website: therocksbright.com.au
- Location: Bright, on the river
- Best for: singles or couples
- Two booking configurations (mention "options for solo or couples" without over-detailing)
- Tier-one road-bike facilities (secure storage, rinse/clean, work area, easy ride access — don't invent specifics beyond "bike-friendly facilities" unless provided)
- Goal: fill midweek (Sun–Thu) nights

Inputs:
Segment: ${segment}
Timing: ${timing}
Hooks: ${hooks.join(", ")}
Suggested angle: ${angle}

Return ONLY this exact JSON structure:
{
  "subjects": ["subject1", "subject2", "subject3"],
  "preheader": "preheader text",
  "body": "EDM body text (120-180 words, use \\n\\n for paragraph breaks)",
  "cta_text": "CTA button text",
  "ps_line": "P.S. line",
  "offer_line": "Optional offer line for midweek"
}

Tone: premium, friendly, local, cyclist-aware when relevant. Do NOT be salesy or use exclamation marks excessively.`;

export async function generateEdm(signalId) {
  const db = getDb();
  const signal = db.prepare("SELECT * FROM signals WHERE id = ?").get(signalId);

  if (!signal) throw new Error(`Signal ${signalId} not found`);
  if (!signal.segment) throw new Error(`Signal ${signalId} not yet classified`);

  const anthropic = getClient();
  const hooks = JSON.parse(signal.hooks || "[]");

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 800,
    messages: [
      {
        role: "user",
        content: EDM_USER(signal.segment, signal.timing, hooks, signal.suggested_angle || ""),
      },
    ],
    system: EDM_SYSTEM,
  });

  const text = response.content[0].text;

  let result;
  try {
    const jsonStr = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    result = JSON.parse(jsonStr);
  } catch (e) {
    console.error("❌ Failed to parse EDM JSON:", text);
    throw new Error("AI EDM generation returned invalid JSON");
  }

  // Build simple HTML version
  const htmlBody = buildHtmlEmail(result, signal.segment);

  // Insert EDM draft
  const insertResult = db.prepare(`
    INSERT INTO edm_drafts (signal_id, segment, subjects, preheader, body, cta_text, ps_line, offer_line, html_body, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')
  `).run(
    signalId,
    signal.segment,
    JSON.stringify(result.subjects),
    result.preheader,
    result.body,
    result.cta_text,
    result.ps_line,
    result.offer_line || "",
    htmlBody
  );

  const edmId = insertResult.lastInsertRowid;

  // Update signal status
  db.prepare("UPDATE signals SET status = 'edm_drafted', edm_id = ?, updated_at = datetime('now') WHERE id = ?")
    .run(edmId, signalId);

  // Log it
  db.prepare("INSERT INTO campaign_log (edm_id, action, details) VALUES (?, 'created', ?)")
    .run(edmId, JSON.stringify({ signal_id: signalId, segment: signal.segment }));

  return {
    id: edmId,
    ...result,
    html_body: htmlBody,
    signal_id: signalId,
    segment: signal.segment,
  };
}

function buildHtmlEmail(edm, segment) {
  const accentColor = segment === "Cyclist" ? "#38a169" : segment === "Couple" ? "#8B5CF6" : "#3182ce";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f7f7f7;font-family:Georgia,serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;">
  <tr><td style="padding:32px 40px 20px;text-align:center;">
    <div style="display:inline-block;background:${accentColor};color:#fff;padding:8px 20px;border-radius:6px;font-family:Helvetica,sans-serif;font-weight:700;font-size:14px;letter-spacing:1px;">THE ROCKS BRIGHT</div>
  </td></tr>
  <tr><td style="padding:0 40px 8px;color:#999;font-size:12px;font-family:Helvetica,sans-serif;">${edm.preheader}</td></tr>
  <tr><td style="padding:16px 40px 24px;font-size:15px;line-height:1.7;color:#333;">
    ${edm.body.split("\n\n").map((p) => `<p style="margin:0 0 16px;">${p}</p>`).join("")}
  </td></tr>
  ${edm.offer_line ? `<tr><td style="padding:0 40px 20px;"><div style="background:#f9fafb;border:1px dashed #ddd;border-radius:8px;padding:12px 16px;text-align:center;font-family:Helvetica,sans-serif;font-size:14px;font-weight:600;color:#333;">${edm.offer_line}</div></td></tr>` : ""}
  <tr><td style="padding:0 40px 24px;text-align:center;">
    <a href="https://therocksbright.com.au" style="display:inline-block;background:${accentColor};color:#fff;padding:14px 32px;border-radius:8px;font-family:Helvetica,sans-serif;font-weight:700;font-size:15px;text-decoration:none;">${edm.cta_text}</a>
  </td></tr>
  <tr><td style="padding:0 40px 32px;font-size:13px;color:#999;font-style:italic;border-top:1px solid #eee;padding-top:16px;">
    P.S. ${edm.ps_line}
  </td></tr>
  <tr><td style="padding:16px 40px;background:#f9fafb;font-family:Helvetica,sans-serif;font-size:11px;color:#999;text-align:center;">
    The Rocks Bright · Bright, Victoria<br>
    <a href="*|UNSUB|*" style="color:#999;">Unsubscribe</a>
  </td></tr>
</table>
</body>
</html>`;
}

export default { classifySignal, classifyNewSignals, generateEdm };
