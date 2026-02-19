import { getDb } from "../db/setup.js";

const REDDIT_TOKEN_URL = "https://www.reddit.com/api/v1/access_token";
const REDDIT_API_BASE = "https://oauth.reddit.com";

let accessToken = null;
let tokenExpiry = 0;

async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiry) return accessToken;

  const { REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USERNAME, REDDIT_PASSWORD } = process.env;

  if (!REDDIT_CLIENT_ID || !REDDIT_CLIENT_SECRET) {
    console.warn("⚠️  Reddit API credentials not configured — skipping Reddit listener");
    return null;
  }

  const auth = Buffer.from(`${REDDIT_CLIENT_ID}:${REDDIT_CLIENT_SECRET}`).toString("base64");

  const res = await fetch(REDDIT_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "RocksBrightAgent/2.0",
    },
    body: new URLSearchParams({
      grant_type: "password",
      username: REDDIT_USERNAME,
      password: REDDIT_PASSWORD,
    }),
  });

  if (!res.ok) {
    console.error("❌ Reddit auth failed:", res.status, await res.text());
    return null;
  }

  const data = await res.json();
  accessToken = data.access_token;
  tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
  return accessToken;
}

async function searchSubreddit(subreddit, keywords, after = null) {
  const token = await getAccessToken();
  if (!token) return [];

  const results = [];

  for (const keyword of keywords) {
    const params = new URLSearchParams({
      q: keyword,
      sort: "new",
      t: "day",
      limit: "25",
      restrict_sr: "on",
    });

    try {
      const res = await fetch(
        `${REDDIT_API_BASE}/r/${subreddit}/search?${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "User-Agent": "RocksBrightAgent/2.0",
          },
        }
      );

      if (!res.ok) {
        console.warn(`⚠️  Reddit search failed for r/${subreddit}: ${res.status}`);
        continue;
      }

      const data = await res.json();
      const posts = data?.data?.children || [];

      for (const post of posts) {
        const p = post.data;
        results.push({
          source: "reddit",
          source_url: `https://reddit.com${p.permalink}`,
          source_author: `u/${p.author}`,
          post_text: `${p.title}${p.selftext ? "\n" + p.selftext : ""}`.slice(0, 2000),
          post_date: new Date(p.created_utc * 1000).toISOString(),
          subreddit: p.subreddit,
        });
      }
    } catch (err) {
      console.error(`❌ Reddit search error for r/${subreddit}/${keyword}:`, err.message);
    }
  }

  return results;
}

// Also search across all of Reddit (not just specific subreddits)
async function searchAll(keywords) {
  const token = await getAccessToken();
  if (!token) return [];

  const results = [];

  for (const keyword of keywords) {
    const params = new URLSearchParams({
      q: keyword,
      sort: "new",
      t: "day",
      limit: "15",
    });

    try {
      const res = await fetch(`${REDDIT_API_BASE}/search?${params}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "RocksBrightAgent/2.0",
        },
      });

      if (!res.ok) continue;

      const data = await res.json();
      const posts = data?.data?.children || [];

      for (const post of posts) {
        const p = post.data;
        results.push({
          source: "reddit",
          source_url: `https://reddit.com${p.permalink}`,
          source_author: `u/${p.author}`,
          post_text: `${p.title}${p.selftext ? "\n" + p.selftext : ""}`.slice(0, 2000),
          post_date: new Date(p.created_utc * 1000).toISOString(),
          subreddit: p.subreddit,
        });
      }
    } catch (err) {
      console.error(`❌ Reddit global search error for "${keyword}":`, err.message);
    }
  }

  return results;
}

function deduplicateAndStore(posts) {
  const db = getDb();
  const existing = db.prepare("SELECT source_url FROM signals WHERE source = 'reddit'").all();
  const existingUrls = new Set(existing.map((r) => r.source_url));

  const insert = db.prepare(`
    INSERT INTO signals (source, source_url, source_author, post_text, post_date, status)
    VALUES (?, ?, ?, ?, ?, 'new')
  `);

  let added = 0;
  const insertMany = db.transaction((posts) => {
    for (const p of posts) {
      if (existingUrls.has(p.source_url)) continue;
      insert.run(p.source, p.source_url, p.source_author, p.post_text, p.post_date);
      existingUrls.add(p.source_url);
      added++;
    }
  });

  insertMany(posts);
  return added;
}

export async function pollReddit() {
  const db = getDb();

  const keywordsRow = db.prepare("SELECT value FROM settings WHERE key = 'keywords'").get();
  const subredditsRow = db.prepare("SELECT value FROM settings WHERE key = 'subreddits'").get();

  const keywords = JSON.parse(keywordsRow?.value || "[]");
  const subreddits = JSON.parse(subredditsRow?.value || "[]");

  if (keywords.length === 0) {
    console.warn("⚠️  No keywords configured");
    return { added: 0, total: 0 };
  }

  console.log(`📡 Reddit: Scanning ${subreddits.length} subreddits + global for ${keywords.length} keywords...`);

  let allPosts = [];

  // Search specific subreddits
  for (const sub of subreddits) {
    const posts = await searchSubreddit(sub, keywords);
    allPosts = allPosts.concat(posts);
    // Rate limit: 1 req/sec
    await new Promise((r) => setTimeout(r, 1100));
  }

  // Search globally
  const globalPosts = await searchAll(keywords);
  allPosts = allPosts.concat(globalPosts);

  const added = deduplicateAndStore(allPosts);
  console.log(`✅ Reddit: ${added} new signals from ${allPosts.length} total results`);

  return { added, total: allPosts.length };
}

export default { pollReddit };
