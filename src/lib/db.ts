import Database from "better-sqlite3";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const DB_PATH =
  process.env.SQLITE_DB_PATH ||
  path.join(process.cwd(), "data", "inkflow.sqlite");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initSchema(db);
  seedDefaults(db);
  _db = db;
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password_hash TEXT,
      wallet_address TEXT UNIQUE,
      referral_code TEXT UNIQUE NOT NULL,
      referred_by TEXT,
      affiliate_balance_usd REAL NOT NULL DEFAULT 0,
      seller_balance_usd REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      key_value TEXT UNIQUE NOT NULL,
      key_prefix TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT 'Default Key',
      plan_id TEXT NOT NULL DEFAULT 'custom',
      tier TEXT NOT NULL DEFAULT 'both',
      budget_usd REAL NOT NULL DEFAULT 0,
      consumed_usd REAL NOT NULL DEFAULT 0,
      window_5h_limit_usd REAL NOT NULL DEFAULT 15,
      window_7d_limit_usd REAL NOT NULL DEFAULT 60,
      status TEXT NOT NULL DEFAULT 'active',
      expires_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS usage_logs (
      id TEXT PRIMARY KEY,
      api_key_id TEXT NOT NULL,
      model TEXT NOT NULL,
      protocol TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cost_usd REAL NOT NULL DEFAULT 0,
      seller_account_id TEXT,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status_code INTEGER NOT NULL DEFAULT 200,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_usage_key_time ON usage_logs(api_key_id, created_at);

    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      discount_pct REAL NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      uses INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS crypto_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      email TEXT,
      plan_id TEXT NOT NULL,
      months INTEGER NOT NULL DEFAULT 1,
      promo_code TEXT,
      discount_pct REAL NOT NULL DEFAULT 0,
      amount_usd REAL NOT NULL,
      currency TEXT NOT NULL,
      crypto_amount REAL NOT NULL,
      deposit_address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      tx_hash TEXT,
      issued_api_key TEXT,
      referred_by TEXT,
      affiliate_commission_usd REAL NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      paid_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS mining_positions (
      wallet_address TEXT PRIMARY KEY,
      user_id TEXT,
      token_balance_usd REAL NOT NULL DEFAULT 0,
      accrued_usd REAL NOT NULL DEFAULT 0,
      total_claimed_usd REAL NOT NULL DEFAULT 0,
      last_updated_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_listings (
      id TEXT PRIMARY KEY,
      seller_user_id TEXT,
      seller_wallet TEXT NOT NULL,
      source_api_key_id TEXT,
      face_value_usd REAL NOT NULL,
      ask_price_usdc REAL NOT NULL,
      discount_pct REAL NOT NULL,
      tier TEXT NOT NULL DEFAULT 'both',
      status TEXT NOT NULL DEFAULT 'open',
      buyer_user_id TEXT,
      buyer_wallet TEXT,
      tx_hash TEXT,
      created_at INTEGER NOT NULL,
      sold_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS seller_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      label TEXT NOT NULL,
      credential_hint TEXT NOT NULL,
      credential_secret TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'serving',
      requests_served INTEGER NOT NULL DEFAULT 0,
      earned_usd REAL NOT NULL DEFAULT 0,
      last_health_check INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      wallet_address TEXT NOT NULL,
      tx_hash TEXT,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS free_chat_usage (
      client_id TEXT NOT NULL,
      day_key TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (client_id, day_key)
    );
  `);
}

function seedDefaults(db: Database.Database) {
  const now = Date.now();

  const insertPromo = db.prepare(
    `INSERT OR IGNORE INTO promo_codes (code, discount_pct, active) VALUES (?, ?, 1)`
  );
  insertPromo.run("LAUNCH20", 20);
  insertPromo.run("FLOW10", 10);
  insertPromo.run("BUILDER25", 25);

  // Seed a demo user + demo API key so /usage works immediately out of the box
  const demoUser = db
    .prepare(`SELECT id FROM users WHERE email = ?`)
    .get("demo@inkflow.local") as { id: string } | undefined;

  if (!demoUser) {
    const userId = "usr_demo_001";
    db.prepare(
      `INSERT OR IGNORE INTO users (id, email, wallet_address, referral_code, affiliate_balance_usd, seller_balance_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      "demo@inkflow.local",
      "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
      "INKFLOW",
      42.8,
      118.4,
      now - 86400_000 * 14
    );

    const demoKeyId = "key_demo_001";
    db.prepare(
      `INSERT OR IGNORE INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).run(
      demoKeyId,
      userId,
      "sk-ink-demo-9f8e7d6c5b4a3210fedcba9876543210",
      "sk-ink-demo...3210",
      "Demo Production Key",
      "both-5x",
      "both",
      220,
      61.6,
      20,
      85,
      now + 86400_000 * 28,
      now - 86400_000 * 6
    );

    // Seed recent usage logs so rolling windows show realistic numbers (72% remaining)
    const insertLog = db.prepare(
      `INSERT OR IGNORE INTO usage_logs (id, api_key_id, model, protocol, input_tokens, output_tokens, cost_usd, latency_ms, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 200, ?)`
    );
    insertLog.run("log_d1", demoKeyId, "claude-sonnet-4-5", "messages", 14200, 3800, 0.0996, 1140, now - 3600_000 * 1);
    insertLog.run("log_d2", demoKeyId, "gpt-4.1", "responses", 22500, 6100, 0.0938, 890, now - 3600_000 * 2);
    insertLog.run("log_d3", demoKeyId, "claude-opus-4-1", "messages", 18000, 4200, 0.585, 1920, now - 3600_000 * 3);
    insertLog.run("log_d4", demoKeyId, "ag/gemini-2.5-pro", "chat", 31000, 5400, 0.0927, 760, now - 86400_000 * 2);
  }

  // Seed sample open marketplace listings
  const listingCount = (
    db.prepare(`SELECT COUNT(*) as c FROM market_listings`).get() as { c: number }
  ).c;

  if (listingCount === 0) {
    const ins = db.prepare(
      `INSERT INTO market_listings (id, seller_user_id, seller_wallet, face_value_usd, ask_price_usdc, discount_pct, tier, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
    );
    ins.run("mkt_101", "usr_demo_001", "0x71C7656EC7ab88b098defB751B7401B5f6d8976F", 100, 78, 22, "both", now - 3600_000 * 5);
    ins.run("mkt_102", "usr_demo_001", "0x3a92b7C14f01d83B4e29E02C9182eF01A94dB321", 250, 185, 26, "claude", now - 3600_000 * 3);
    ins.run("mkt_103", "usr_demo_001", "0x9bE421c881A27d9F0E1234567890aBcDeF123456", 50, 41, 18, "openai", now - 3600_000 * 2);
    ins.run("mkt_104", "usr_demo_001", "0x4F2c89A17b63E1289a0c7D3b5E21F0948aB7cE02", 500, 355, 29, "both", now - 3600_000 * 1);
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function generateApiKeyValue(): { full: string; prefix: string } {
  const raw = crypto.randomBytes(24).toString("hex");
  const full = `sk-ink-${raw}`;
  const prefix = `${full.slice(0, 13)}...${full.slice(-4)}`;
  return { full, prefix };
}

export function generateDepositAddress(currency: string): string {
  const rand = crypto.randomBytes(20).toString("hex");
  if (currency === "BTC") return `bc1q${rand.slice(0, 38)}`;
  if (currency === "SOL") return `AF${rand.slice(0, 40)}SoL`;
  if (currency === "TON") return `UQ${rand.slice(0, 44)}`;
  return `0x${rand}`;
}
