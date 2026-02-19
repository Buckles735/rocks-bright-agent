import Parser from "rss-parser";
import { getDb } from "../db/setup.js";

const parser = new Parser({
  customFields: {
    item: ["content:encoded", "content"],
  },
});

function stripHtml(html) {
  return (html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function pollGoogleAlerts() {
  const { GOOGLE_ALERTS_RSS_URLS } = process.env;

  if (!GOOGLE_ALERTS_RSS_URLS) {
    console.warn("⚠️  No Google Alerts RSS URLs configured — skipping");
    return { added: 0, total: 0 };
  }

  const urls = GOOGLE_ALERTS_RSS_URLS.split(",").map((u) => u.trim()).filter(Boolean);

  console.log(`📡 Google Alerts: Parsing ${urls.length} RSS feeds...`);

  const db = getDb();
  const existing = db.prepare("SELECT source_url FROM signals WHERE source = 'google_alerts'").all();
  const existingUrls = new Set(existing.map((r) => r.source_url));

  const insert = db.prepare(`
    INSERT INTO signals (source, source_url, source_author, post_text, post_date, status)
    VALUES (?, ?, ?, ?, ?, 'new')
  `);

  let added = 0;
  let total = 0;

  for (const url of urls) {
    try {
      const feed = await parser.parseURL(url);

      for (const item of feed.items || []) {
        total++;
        const link = item.link || item.guid || "";

        if (existingUrls.has(link)) continue;

        const text = stripHtml(
          item["content:encoded"] || item.content || item.contentSnippet || item.title || ""
        );

        if (!text) continue;

        insert.run(
          "google_alerts",
          link,
          feed.title || "Google Alert",
          text.slice(0, 2000),
          item.isoDate || item.pubDate || new Date().toISOString()
        );

        existingUrls.add(link);
        added++;
      }
    } catch (err) {
      console.error(`❌ RSS parse error for ${url}:`, err.message);
    }
  }

  console.log(`✅ Google Alerts: ${added} new signals from ${total} items`);
  return { added, total };
}

export default { pollGoogleAlerts };
