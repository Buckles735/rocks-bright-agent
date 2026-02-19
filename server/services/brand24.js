import { getDb } from "../db/setup.js";

const BRAND24_API_BASE = "https://api.brand24.com/v3";

export async function pollBrand24() {
  const { BRAND24_API_KEY, BRAND24_PROJECT_ID } = process.env;

  if (!BRAND24_API_KEY || !BRAND24_PROJECT_ID) {
    console.warn("⚠️  Brand24 API not configured — skipping");
    return { added: 0, total: 0 };
  }

  console.log(`📡 Brand24: Fetching mentions for project ${BRAND24_PROJECT_ID}...`);

  const db = getDb();
  const existing = db.prepare("SELECT source_url FROM signals WHERE source = 'brand24'").all();
  const existingUrls = new Set(existing.map((r) => r.source_url));

  const insert = db.prepare(`
    INSERT INTO signals (source, source_url, source_author, post_text, post_date, status)
    VALUES (?, ?, ?, ?, ?, 'new')
  `);

  let added = 0;
  let total = 0;

  try {
    // Get mentions from last 24 hours
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const res = await fetch(
      `${BRAND24_API_BASE}/projects/${BRAND24_PROJECT_ID}/mentions?sinceDate=${since}&limit=100`,
      {
        headers: {
          Authorization: `Bearer ${BRAND24_API_KEY}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!res.ok) {
      console.error(`❌ Brand24 API error: ${res.status} ${await res.text()}`);
      return { added: 0, total: 0 };
    }

    const data = await res.json();
    const mentions = data.mentions || data.data || [];
    total = mentions.length;

    const insertMany = db.transaction((mentions) => {
      for (const m of mentions) {
        const url = m.url || m.link || `brand24-${m.id}`;
        if (existingUrls.has(url)) continue;

        const text = (m.description || m.text || m.title || "").slice(0, 2000);
        if (!text) continue;

        const source_name = m.source_type || m.domain || "Brand24";
        const author = m.author || m.user || source_name;

        insert.run(
          "brand24",
          url,
          author,
          text,
          m.date || m.created_at || new Date().toISOString()
        );
        existingUrls.add(url);
        added++;
      }
    });

    insertMany(mentions);
  } catch (err) {
    console.error("❌ Brand24 poll error:", err.message);
  }

  console.log(`✅ Brand24: ${added} new signals from ${total} mentions`);
  return { added, total };
}

// Brand24 can also push webhooks — this handles incoming webhook POSTs
export function handleBrand24Webhook(req, res) {
  const db = getDb();
  const insert = db.prepare(`
    INSERT INTO signals (source, source_url, source_author, post_text, post_date, status)
    VALUES (?, ?, ?, ?, ?, 'new')
  `);

  try {
    const mentions = Array.isArray(req.body) ? req.body : [req.body];

    let added = 0;
    for (const m of mentions) {
      const text = (m.description || m.text || m.title || "").slice(0, 2000);
      if (!text) continue;

      insert.run(
        "brand24",
        m.url || `brand24-webhook-${Date.now()}`,
        m.author || "Brand24 Webhook",
        text,
        m.date || new Date().toISOString()
      );
      added++;
    }

    console.log(`📡 Brand24 webhook: ${added} new signals`);
    res.json({ success: true, added });
  } catch (err) {
    console.error("❌ Brand24 webhook error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

export default { pollBrand24, handleBrand24Webhook };
