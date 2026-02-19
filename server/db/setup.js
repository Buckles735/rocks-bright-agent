import Database from "better-sqlite3";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "agent.db");

let db;

export function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initTables();
  }
  return db;
}

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,               -- reddit | google_alerts | brand24 | manual
      source_url TEXT,
      source_author TEXT,
      post_text TEXT NOT NULL,
      post_date TEXT,
      detected_at TEXT DEFAULT (datetime('now')),

      -- AI classification (filled after classify step)
      segment TEXT,                        -- Cyclist | Couple | Other
      timing TEXT,                         -- Midweek | Weekend | Unknown
      intent_score INTEGER,
      hooks TEXT,                          -- JSON array
      suggested_angle TEXT,
      compliance_flag INTEGER DEFAULT 0,

      -- Status
      status TEXT DEFAULT 'new',           -- new | classified | edm_drafted | approved | rejected | sent
      edm_id INTEGER REFERENCES edm_drafts(id),

      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS edm_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      signal_id INTEGER REFERENCES signals(id),
      segment TEXT NOT NULL,
      subjects TEXT NOT NULL,              -- JSON array of 3 subject lines
      selected_subject INTEGER DEFAULT 0,
      preheader TEXT,
      body TEXT NOT NULL,
      cta_text TEXT,
      ps_line TEXT,
      offer_line TEXT,
      html_body TEXT,                      -- rendered HTML version

      status TEXT DEFAULT 'draft',         -- draft | approved | rejected | sent
      approved_at TEXT,
      rejected_at TEXT,
      sent_at TEXT,

      -- Mailchimp campaign details
      mailchimp_campaign_id TEXT,
      send_schedule TEXT,                  -- now | sunday_7pm | monday_730am
      audience_size INTEGER,

      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaign_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      edm_id INTEGER REFERENCES edm_drafts(id),
      action TEXT NOT NULL,               -- created | approved | rejected | sent | failed
      details TEXT,                        -- JSON with extra info
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- Default keywords
    INSERT OR IGNORE INTO settings (key, value) VALUES 
      ('keywords', '["Bright VIC","cycling Bright","road bike Bright","gravel Bright","Murray to Mountains","Harrietville","Mt Buffalo","Buckland Valley","midweek Bright","staying in Bright","cycling trip Bright","bike friendly accommodation Bright"]'),
      ('subreddits', '["melbournecycling","cycling","australiancycling","melbourne","travel","bicycletouring","gravelcycling"]'),
      ('agent_enabled', 'true'),
      ('auto_classify', 'true');

    CREATE INDEX IF NOT EXISTS idx_signals_status ON signals(status);
    CREATE INDEX IF NOT EXISTS idx_signals_segment ON signals(segment);
    CREATE INDEX IF NOT EXISTS idx_edm_status ON edm_drafts(status);
  `);
}

// Run setup if called directly
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  getDb();
  console.log("✅ Database initialised at", DB_PATH);
}
