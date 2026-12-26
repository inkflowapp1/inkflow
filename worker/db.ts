interface SqlCursor {
  toArray(): Record<string, unknown>[];
  one?(): Record<string, unknown>;
}

interface SqlStorage {
  exec(query: string, ...bindings: unknown[]): SqlCursor;
}

interface DurableObjectStorage {
  sql: SqlStorage;
  transactionSync<T>(closure: () => T): T;
}

interface DurableObjectState {
  storage: DurableObjectStorage;
  blockConcurrencyWhile<T>(closure: () => Promise<T>): Promise<T>;
}

interface KVLike {
  get(key: string): Promise<string | null>;
}

export interface DbEnv {
  INKFLOW_KV?: KVLike;
}

export interface UserRow {
  id: string;
  privy_did?: string | null;
  email: string | null;
  password_hash: string | null;
  wallet_address: string | null;
  referral_code: string;
  referred_by: string | null;
  affiliate_balance_usd: number;
  seller_balance_usd: number;
  created_at: number;
}

export interface ApiKeyRow {
  id: string;
  user_id: string | null;
  key_value: string;
  key_prefix: string;
  name: string;
  plan_id: string;
  tier: string;
  budget_usd: number;
  consumed_usd: number;
  window_5h_limit_usd: number;
  window_7d_limit_usd: number;
  status: string;
  expires_at: number | null;
  created_at: number;
}

export interface UsageLogRow {
  id: string;
  api_key_id: string;
  model: string;
  protocol: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  seller_account_id: string | null;
  latency_ms: number;
  status_code: number;
  created_at: number;
}

export interface OrderRow {
  id: string;
  user_id: string | null;
  email: string | null;
  plan_id: string;
  months: number;
  promo_code: string | null;
  discount_pct: number;
  amount_usd: number;
  currency: string;
  crypto_amount: number;
  deposit_address: string;
  status: string;
  tx_hash: string | null;
  issued_api_key: string | null;
  referred_by: string | null;
  affiliate_commission_usd: number;
  expires_at: number;
  created_at: number;
  paid_at: number | null;
}

export interface MiningRow {
  wallet_address: string;
  user_id: string | null;
  token_balance_usd: number;
  accrued_usd: number;
  total_claimed_usd: number;
  last_updated_at: number;
  created_at: number;
}

export interface MarketRow {
  id: string;
  seller_user_id: string | null;
  seller_wallet: string;
  source_api_key_id: string | null;
  face_value_usd: number;
  ask_price_usdc: number;
  discount_pct: number;
  tier: string;
  status: string;
  buyer_user_id: string | null;
  buyer_wallet: string | null;
  tx_hash: string | null;
  created_at: number;
  sold_at: number | null;
}

export interface SellerRow {
  id: string;
  user_id: string;
  provider: string;
  label: string;
  credential_hint: string;
  credential_secret: string;
  status: string;
  requests_served: number;
  earned_usd: number;
  last_health_check: number | null;
  created_at: number;
}

export interface PayoutRow {
  id: string;
  user_id: string;
  kind: "seller" | "affiliate";
  amount_usd: number;
  wallet_address: string;
  tx_hash: string | null;
  status: string;
  created_at: number;
}

export interface DbState {
  users: UserRow[];
  api_keys: ApiKeyRow[];
  usage_logs: UsageLogRow[];
  orders: OrderRow[];
  mining: MiningRow[];
  market: MarketRow[];
  sellers: SellerRow[];
  payouts: PayoutRow[];
  free_chat: Record<string, number>;
}

const DEMO_MARKET_IDS = new Set(["mkt_101", "mkt_102", "mkt_103", "mkt_104"]);
const DEMO_LOG_IDS = new Set(["log_d1", "log_d2", "log_d3", "log_d4"]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export class InkflowDB {
  private ctx: DurableObjectState;
  private env: DbEnv;
  private initialized = false;

  constructor(ctx: DurableObjectState, env: DbEnv) {
    this.ctx = ctx;
    this.env = env;
    this.initSchema();
  }

  private get sql(): SqlStorage {
    return this.ctx.storage.sql;
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        privy_did TEXT,
        email TEXT,
        password_hash TEXT,
        wallet_address TEXT,
        referral_code TEXT NOT NULL,
        referred_by TEXT,
        affiliate_balance_usd REAL NOT NULL DEFAULT 0,
        seller_balance_usd REAL NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address);
      CREATE INDEX IF NOT EXISTS idx_users_privy ON users(privy_did);

      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        key_value TEXT NOT NULL UNIQUE,
        key_prefix TEXT NOT NULL,
        name TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        tier TEXT NOT NULL,
        budget_usd REAL NOT NULL,
        consumed_usd REAL NOT NULL DEFAULT 0,
        window_5h_limit_usd REAL NOT NULL,
        window_7d_limit_usd REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        expires_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);

      CREATE TABLE IF NOT EXISTS usage_logs (
        id TEXT PRIMARY KEY,
        api_key_id TEXT NOT NULL,
        model TEXT NOT NULL,
        protocol TEXT NOT NULL,
        input_tokens INTEGER NOT NULL,
        output_tokens INTEGER NOT NULL,
        cost_usd REAL NOT NULL,
        seller_account_id TEXT,
        latency_ms INTEGER NOT NULL,
        status_code INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_usage_logs_key ON usage_logs(api_key_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        email TEXT,
        plan_id TEXT NOT NULL,
        months INTEGER NOT NULL,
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
      CREATE INDEX IF NOT EXISTS idx_orders_tx ON orders(tx_hash);

      CREATE TABLE IF NOT EXISTS mining (
        wallet_address TEXT PRIMARY KEY,
        user_id TEXT,
        token_balance_usd REAL NOT NULL DEFAULT 0,
        accrued_usd REAL NOT NULL DEFAULT 0,
        total_claimed_usd REAL NOT NULL DEFAULT 0,
        last_updated_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS market (
        id TEXT PRIMARY KEY,
        seller_user_id TEXT,
        seller_wallet TEXT NOT NULL,
        source_api_key_id TEXT,
        face_value_usd REAL NOT NULL,
        ask_price_usdc REAL NOT NULL,
        discount_pct REAL NOT NULL,
        tier TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        buyer_user_id TEXT,
        buyer_wallet TEXT,
        tx_hash TEXT,
        created_at INTEGER NOT NULL,
        sold_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_market_tx ON market(tx_hash);

      CREATE TABLE IF NOT EXISTS sellers (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        label TEXT NOT NULL,
        credential_hint TEXT NOT NULL,
        credential_secret TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        requests_served INTEGER NOT NULL DEFAULT 0,
        earned_usd REAL NOT NULL DEFAULT 0,
        last_health_check INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payouts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        amount_usd REAL NOT NULL,
        wallet_address TEXT NOT NULL,
        tx_hash TEXT,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS free_chat (
        day_key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0
      );
    `);
  }

  private async ensureMigrated(): Promise<void> {
    if (this.initialized) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      if (this.initialized) return;
      const done = this.sql.exec("SELECT v FROM meta WHERE k = 'migrated_from_kv'").toArray();
      if (done.length === 0 && this.env.INKFLOW_KV) {
        try {
          const raw = await this.env.INKFLOW_KV.get("inkflow_state_v1");
          if (raw) {
            const legacy = JSON.parse(raw) as Partial<DbState>;
            this.replaceAllState({
              users: (legacy.users || []).filter((u) => u.id !== "usr_demo_001"),
              api_keys: (legacy.api_keys || []).filter((k) => k.id !== "key_demo_001"),
              usage_logs: (legacy.usage_logs || []).filter((l) => !DEMO_LOG_IDS.has(l.id)),
              orders: legacy.orders || [],
              mining: legacy.mining || [],
              market: (legacy.market || []).filter((m) => !DEMO_MARKET_IDS.has(m.id)),
              sellers: legacy.sellers || [],
              payouts: legacy.payouts || [],
              free_chat: legacy.free_chat || {},
            });
          }
        } catch {
          // Ignore unreadable legacy KV; start clean in SQLite.
        }
        this.sql.exec("INSERT OR REPLACE INTO meta (k, v) VALUES ('migrated_from_kv', '1')");
      }
      this.initialized = true;
    });
  }

  private readState(): DbState {
    const users = this.sql.exec("SELECT * FROM users ORDER BY created_at ASC").toArray() as unknown as UserRow[];
    const api_keys = this.sql.exec("SELECT * FROM api_keys ORDER BY created_at DESC").toArray() as unknown as ApiKeyRow[];
    const usage_logs = this.sql.exec("SELECT * FROM usage_logs ORDER BY created_at DESC LIMIT 2000").toArray() as unknown as UsageLogRow[];
    const orders = this.sql.exec("SELECT * FROM orders ORDER BY created_at DESC").toArray() as unknown as OrderRow[];
    const mining = this.sql.exec("SELECT * FROM mining ORDER BY created_at DESC").toArray() as unknown as MiningRow[];
    const market = this.sql.exec("SELECT * FROM market ORDER BY created_at DESC").toArray() as unknown as MarketRow[];
    const sellers = this.sql.exec("SELECT * FROM sellers ORDER BY created_at DESC").toArray() as unknown as SellerRow[];
    const payouts = this.sql.exec("SELECT * FROM payouts ORDER BY created_at DESC").toArray() as unknown as PayoutRow[];
    const fcRows = this.sql.exec("SELECT day_key, count FROM free_chat").toArray() as unknown as Array<{ day_key: string; count: number }>;
    const free_chat: Record<string, number> = {};
    for (const r of fcRows) free_chat[r.day_key] = Number(r.count || 0);
    return { users, api_keys, usage_logs, orders, mining, market, sellers, payouts, free_chat };
  }

  private replaceAllState(s: DbState): void {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM users");
      for (const u of s.users) {
        this.sql.exec(
          `INSERT INTO users (id, privy_did, email, password_hash, wallet_address, referral_code, referred_by, affiliate_balance_usd, seller_balance_usd, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          u.id, u.privy_did ?? null, u.email ?? null, u.password_hash ?? null, u.wallet_address ?? null,
          u.referral_code, u.referred_by ?? null, u.affiliate_balance_usd, u.seller_balance_usd, u.created_at
        );
      }

      this.sql.exec("DELETE FROM api_keys");
      for (const k of s.api_keys) {
        this.sql.exec(
          `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          k.id, k.user_id ?? null, k.key_value, k.key_prefix, k.name, k.plan_id, k.tier,
          k.budget_usd, k.consumed_usd, k.window_5h_limit_usd, k.window_7d_limit_usd, k.status, k.expires_at ?? null, k.created_at
        );
      }

      this.sql.exec("DELETE FROM usage_logs");
      for (const l of s.usage_logs.slice(0, 2000)) {
        this.sql.exec(
          `INSERT INTO usage_logs (id, api_key_id, model, protocol, input_tokens, output_tokens, cost_usd, seller_account_id, latency_ms, status_code, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          l.id, l.api_key_id, l.model, l.protocol, l.input_tokens, l.output_tokens,
          l.cost_usd, l.seller_account_id ?? null, l.latency_ms, l.status_code, l.created_at
        );
      }

      this.sql.exec("DELETE FROM orders");
      for (const o of s.orders) {
        this.sql.exec(
          `INSERT INTO orders (id, user_id, email, plan_id, months, promo_code, discount_pct, amount_usd, currency, crypto_amount, deposit_address, status, tx_hash, issued_api_key, referred_by, affiliate_commission_usd, expires_at, created_at, paid_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          o.id, o.user_id ?? null, o.email ?? null, o.plan_id, o.months, o.promo_code ?? null,
          o.discount_pct, o.amount_usd, o.currency, o.crypto_amount, o.deposit_address, o.status,
          o.tx_hash ?? null, o.issued_api_key ?? null, o.referred_by ?? null, o.affiliate_commission_usd,
          o.expires_at, o.created_at, o.paid_at ?? null
        );
      }

      this.sql.exec("DELETE FROM mining");
      for (const m of s.mining) {
        this.sql.exec(
          `INSERT INTO mining (wallet_address, user_id, token_balance_usd, accrued_usd, total_claimed_usd, last_updated_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          m.wallet_address, m.user_id ?? null, m.token_balance_usd, m.accrued_usd,
          m.total_claimed_usd, m.last_updated_at, m.created_at
        );
      }

      this.sql.exec("DELETE FROM market");
      for (const m of s.market) {
        this.sql.exec(
          `INSERT INTO market (id, seller_user_id, seller_wallet, source_api_key_id, face_value_usd, ask_price_usdc, discount_pct, tier, status, buyer_user_id, buyer_wallet, tx_hash, created_at, sold_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          m.id, m.seller_user_id ?? null, m.seller_wallet, m.source_api_key_id ?? null,
          m.face_value_usd, m.ask_price_usdc, m.discount_pct, m.tier, m.status,
          m.buyer_user_id ?? null, m.buyer_wallet ?? null, m.tx_hash ?? null, m.created_at, m.sold_at ?? null
        );
      }

      this.sql.exec("DELETE FROM sellers");
      for (const r of s.sellers) {
        this.sql.exec(
          `INSERT INTO sellers (id, user_id, provider, label, credential_hint, credential_secret, status, requests_served, earned_usd, last_health_check, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          r.id, r.user_id, r.provider, r.label, r.credential_hint, r.credential_secret,
          r.status, r.requests_served, r.earned_usd, r.last_health_check ?? null, r.created_at
        );
      }

      this.sql.exec("DELETE FROM payouts");
      for (const p of s.payouts) {
        this.sql.exec(
          `INSERT INTO payouts (id, user_id, kind, amount_usd, wallet_address, tx_hash, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          p.id, p.user_id, p.kind, p.amount_usd, p.wallet_address, p.tx_hash ?? null, p.status, p.created_at
        );
      }

      this.sql.exec("DELETE FROM free_chat");
      for (const [k, v] of Object.entries(s.free_chat || {})) {
        this.sql.exec("INSERT INTO free_chat (day_key, count) VALUES (?, ?)", k, Number(v || 0));
      }
    });
  }

  private txHashUsed(txHash: string): boolean {
    const low = txHash.toLowerCase();
    const o = this.sql.exec("SELECT id FROM orders WHERE status = 'paid' AND LOWER(tx_hash) = ? LIMIT 1", low).toArray();
    if (o.length > 0) return true;
    const m = this.sql.exec("SELECT id FROM market WHERE status = 'sold' AND LOWER(tx_hash) = ? LIMIT 1", low).toArray();
    return m.length > 0;
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureMigrated();
    const url = new URL(request.url);
    const p = url.pathname;

    if (p === "/state" && request.method === "GET") {
      return json(this.readState());
    }

    if (p === "/stats" && request.method === "GET") {
      const users = Number((this.sql.exec("SELECT COUNT(*) AS c FROM users").toArray()[0]?.c) || 0);
      const keys = Number((this.sql.exec("SELECT COUNT(*) AS c FROM api_keys").toArray()[0]?.c) || 0);
      const orders = Number((this.sql.exec("SELECT COUNT(*) AS c FROM orders").toArray()[0]?.c) || 0);
      return json({ ok: true, engine: "sqlite-do", users, api_keys: keys, orders });
    }

    if (p === "/sync" && request.method === "POST") {
      const body = (await request.json()) as DbState;
      this.replaceAllState(body);
      return json({ ok: true });
    }

    // Atomic usage recording: deducts key balance, inserts log, and credits seller inside one SQLite tx.
    if (p === "/record-usage" && request.method === "POST") {
      const b = (await request.json()) as {
        log: UsageLogRow;
        sellerSharePct: number;
      };
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(
          "UPDATE api_keys SET consumed_usd = ROUND(consumed_usd + ?, 6) WHERE id = ?",
          b.log.cost_usd,
          b.log.api_key_id
        );
        this.sql.exec(
          `INSERT INTO usage_logs (id, api_key_id, model, protocol, input_tokens, output_tokens, cost_usd, seller_account_id, latency_ms, status_code, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          b.log.id, b.log.api_key_id, b.log.model, b.log.protocol, b.log.input_tokens, b.log.output_tokens,
          b.log.cost_usd, b.log.seller_account_id ?? null, b.log.latency_ms, b.log.status_code, b.log.created_at
        );
        if (b.log.seller_account_id) {
          const sellerCut = Number(((b.log.cost_usd * b.sellerSharePct) / 100).toFixed(6));
          this.sql.exec(
            "UPDATE sellers SET requests_served = requests_served + 1, earned_usd = ROUND(earned_usd + ?, 6) WHERE id = ?",
            sellerCut,
            b.log.seller_account_id
          );
          const sellerRow = this.sql.exec("SELECT user_id FROM sellers WHERE id = ?", b.log.seller_account_id).toArray()[0];
          if (sellerRow?.user_id) {
            this.sql.exec(
              "UPDATE users SET seller_balance_usd = ROUND(seller_balance_usd + ?, 6) WHERE id = ?",
              sellerCut,
              sellerRow.user_id
            );
          }
        }
      });
      return json({ ok: true });
    }

    // Atomic daily free-chat quota check & increment.
    if (p === "/free-chat-inc" && request.method === "POST") {
      const b = (await request.json()) as { dayKey: string; limit: number };
      const res = this.ctx.storage.transactionSync(() => {
        const row = this.sql.exec("SELECT count FROM free_chat WHERE day_key = ?", b.dayKey).toArray()[0];
        const cur = Number(row?.count || 0);
        if (cur >= b.limit) return { allowed: false, count: cur };
        const next = cur + 1;
        this.sql.exec("INSERT OR REPLACE INTO free_chat (day_key, count) VALUES (?, ?)", b.dayKey, next);
        return { allowed: true, count: next };
      });
      return json(res);
    }

    // Atomic checkout confirmation with anti-double-spend tx_hash guard.
    if (p === "/confirm-order" && request.method === "POST") {
      const b = (await request.json()) as {
        orderId: string;
        txHash: string;
        newKey: ApiKeyRow;
        affiliateSharePct: number;
      };
      const out = this.ctx.storage.transactionSync(() => {
        const ord = this.sql.exec("SELECT * FROM orders WHERE id = ?", b.orderId).toArray()[0] as unknown as OrderRow | undefined;
        if (!ord) return { status: 404, error: "Invoice not found" };
        if (ord.status === "paid") return { status: 200, alreadyPaid: true, order: ord };
        if (this.txHashUsed(b.txHash)) {
          return { status: 409, error: "This transaction hash has already been claimed." };
        }
        const now = Date.now();
        let comm = 0;
        if (ord.referred_by) {
          const ref = this.sql.exec(
            "SELECT id FROM users WHERE referral_code = ? AND (? IS NULL OR id != ?) LIMIT 1",
            ord.referred_by,
            ord.user_id ?? null,
            ord.user_id ?? null
          ).toArray()[0];
          if (ref?.id) {
            comm = Number(((ord.amount_usd * b.affiliateSharePct) / 100).toFixed(2));
            this.sql.exec(
              "UPDATE users SET affiliate_balance_usd = ROUND(affiliate_balance_usd + ?, 2) WHERE id = ?",
              comm,
              ref.id
            );
          }
        }
        this.sql.exec(
          "UPDATE orders SET status = 'paid', tx_hash = ?, issued_api_key = ?, affiliate_commission_usd = ?, paid_at = ? WHERE id = ?",
          b.txHash, b.newKey.key_value, comm, now, b.orderId
        );
        this.sql.exec(
          `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          b.newKey.id, b.newKey.user_id ?? null, b.newKey.key_value, b.newKey.key_prefix, b.newKey.name,
          b.newKey.plan_id, b.newKey.tier, b.newKey.budget_usd, b.newKey.consumed_usd,
          b.newKey.window_5h_limit_usd, b.newKey.window_7d_limit_usd, b.newKey.status, b.newKey.expires_at ?? null, b.newKey.created_at
        );
        return { status: 200, ok: true, tx_hash: b.txHash, issued_api_key: b.newKey.key_value };
      });
      return json(out, out.status);
    }

    // Atomic P2P market purchase with anti-double-spend tx_hash guard.
    if (p === "/buy-market" && request.method === "POST") {
      const b = (await request.json()) as {
        listingId: string;
        buyerUserId: string | null;
        buyerWallet: string;
        txHash: string;
        newKey: ApiKeyRow;
      };
      const out = this.ctx.storage.transactionSync(() => {
        const listing = this.sql.exec("SELECT * FROM market WHERE id = ?", b.listingId).toArray()[0] as unknown as MarketRow | undefined;
        if (!listing || listing.status !== "open") return { status: 404, error: "Listing unavailable" };
        if (this.txHashUsed(b.txHash)) {
          return { status: 409, error: "This transaction hash has already been claimed." };
        }
        const now = Date.now();
        this.sql.exec(
          "UPDATE market SET status = 'sold', buyer_user_id = ?, buyer_wallet = ?, tx_hash = ?, sold_at = ? WHERE id = ?",
          b.buyerUserId ?? null, b.buyerWallet, b.txHash, now, b.listingId
        );
        this.sql.exec(
          `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          b.newKey.id, b.newKey.user_id ?? null, b.newKey.key_value, b.newKey.key_prefix, b.newKey.name,
          b.newKey.plan_id, b.newKey.tier, b.newKey.budget_usd, b.newKey.consumed_usd,
          b.newKey.window_5h_limit_usd, b.newKey.window_7d_limit_usd, b.newKey.status, b.newKey.expires_at ?? null, b.newKey.created_at
        );
        return { status: 200, ok: true, tx_hash: b.txHash, issued_api_key: b.newKey.key_value };
      });
      return json(out, out.status);
    }

    // Atomic seller/affiliate payout queue (prevents double-withdrawal race).
    if (p === "/queue-payout" && request.method === "POST") {
      const b = (await request.json()) as {
        payoutId: string;
        userId: string;
        kind: "seller" | "affiliate";
        walletAddress: string;
        minAmount: number;
      };
      const out = this.ctx.storage.transactionSync(() => {
        const col = b.kind === "seller" ? "seller_balance_usd" : "affiliate_balance_usd";
        const u = this.sql.exec(`SELECT ${col} AS bal FROM users WHERE id = ?`, b.userId).toArray()[0];
        const bal = Number(u?.bal || 0);
        if (bal < b.minAmount) {
          return { status: 400, error: `Minimum payout is $${b.minAmount.toFixed(2)}` };
        }
        const now = Date.now();
        this.sql.exec(`UPDATE users SET ${col} = 0 WHERE id = ?`, b.userId);
        this.sql.exec(
          `INSERT INTO payouts (id, user_id, kind, amount_usd, wallet_address, tx_hash, status, created_at)
           VALUES (?, ?, ?, ?, ?, NULL, 'queued', ?)`,
          b.payoutId, b.userId, b.kind, bal, b.walletAddress, now
        );
        return {
          status: 200,
          ok: true,
          payout: {
            id: b.payoutId,
            user_id: b.userId,
            kind: b.kind,
            amount_usd: bal,
            wallet_address: b.walletAddress,
            tx_hash: null,
            status: "queued",
            created_at: now,
          },
        };
      });
      return json(out, out.status);
    }

    // Atomic admin payout resolution (mark paid with tx_hash, or reject & refund balance).
    if (p === "/resolve-payout" && request.method === "POST") {
      const b = (await request.json()) as {
        payoutId: string;
        action: "paid" | "rejected";
        txHash?: string | null;
      };
      const out = this.ctx.storage.transactionSync(() => {
        const pay = this.sql.exec("SELECT * FROM payouts WHERE id = ?", b.payoutId).toArray()[0] as unknown as PayoutRow | undefined;
        if (!pay) return { status: 404, error: "Payout not found" };
        if (pay.status !== "queued") return { status: 409, error: `Payout already ${pay.status}` };
        if (b.action === "paid") {
          this.sql.exec(
            "UPDATE payouts SET status = 'paid', tx_hash = ? WHERE id = ?",
            b.txHash || null,
            b.payoutId
          );
        } else {
          this.sql.exec("UPDATE payouts SET status = 'rejected' WHERE id = ?", b.payoutId);
          const col = pay.kind === "seller" ? "seller_balance_usd" : "affiliate_balance_usd";
          this.sql.exec(
            `UPDATE users SET ${col} = ROUND(${col} + ?, 2) WHERE id = ?`,
            pay.amount_usd,
            pay.user_id
          );
        }
        const user = this.sql.exec("SELECT email FROM users WHERE id = ?", pay.user_id).toArray()[0] as { email?: string | null } | undefined;
        return {
          status: 200,
          ok: true,
          payout: { ...pay, status: b.action, tx_hash: b.action === "paid" ? b.txHash || null : null },
          user_email: user?.email || null,
        };
      });
      return json(out, out.status);
    }

    // Atomic admin key status toggle (active <-> suspended).
    if (p === "/set-key-status" && request.method === "POST") {
      const b = (await request.json()) as { keyId: string; status: string };
      const out = this.ctx.storage.transactionSync(() => {
        const k = this.sql.exec("SELECT id FROM api_keys WHERE id = ?", b.keyId).toArray()[0];
        if (!k) return { status: 404, error: "Key not found" };
        this.sql.exec("UPDATE api_keys SET status = ? WHERE id = ?", b.status, b.keyId);
        return { status: 200, ok: true };
      });
      return json(out, out.status);
    }

    // Atomic admin reset: clear all test orders, keys, logs, payouts, market, sellers, mining, and non-treasury users.
    if (p === "/reset-data" && request.method === "POST") {
      const b = (await request.json().catch(() => ({}))) as { keepWallet?: string };
      const keep = (b.keepWallet || "").trim().toLowerCase();
      this.ctx.storage.transactionSync(() => {
        this.sql.exec("DELETE FROM usage_logs");
        this.sql.exec("DELETE FROM api_keys");
        this.sql.exec("DELETE FROM orders");
        this.sql.exec("DELETE FROM mining");
        this.sql.exec("DELETE FROM market");
        this.sql.exec("DELETE FROM sellers");
        this.sql.exec("DELETE FROM payouts");
        this.sql.exec("DELETE FROM free_chat");
        if (keep) {
          this.sql.exec("DELETE FROM users WHERE LOWER(COALESCE(wallet_address, '')) != ?", keep);
          this.sql.exec(
            "UPDATE users SET affiliate_balance_usd = 0, seller_balance_usd = 0 WHERE LOWER(COALESCE(wallet_address, '')) = ?",
            keep
          );
        } else {
          this.sql.exec("DELETE FROM users");
        }
      });
      return json({ ok: true });
    }

    return json({ error: "Not found" }, 404);
  }
}
