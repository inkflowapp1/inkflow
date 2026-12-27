import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { MODEL_CATALOG, estimateCostUsd, findModel } from "../src/lib/models";
import { CRYPTO_CURRENCIES, getPlanById } from "../src/lib/plans";
import { BRAND } from "../src/lib/brand";
export { InkflowDB } from "./db";

interface DurableObjectStub {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
}

interface DurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStub;
}

interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete?(key: string): Promise<void>;
}

interface ExecCtx {
  waitUntil(p: Promise<unknown>): void;
}

interface Env {
  INKFLOW_KV: KVNamespace;
  INKFLOW_DB: DurableObjectNamespace;
  ASSETS: { fetch(req: Request): Promise<Response> };
  JWT_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  TREASURY_EVM_ADDRESS?: string;
  PRIVY_APP_ID?: string;
  ADMIN_SECRET?: string;
}

interface UserRec {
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

interface ApiKeyRec {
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

interface UsageLogRec {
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

interface OrderRec {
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

interface MiningRec {
  wallet_address: string;
  user_id: string | null;
  token_balance_usd: number;
  accrued_usd: number;
  total_claimed_usd: number;
  last_updated_at: number;
  created_at: number;
}

interface MarketRec {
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

interface SellerRec {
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

interface PayoutRec {
  id: string;
  user_id: string;
  kind: "seller" | "affiliate";
  amount_usd: number;
  wallet_address: string;
  tx_hash: string | null;
  status: string;
  created_at: number;
}

interface State {
  users: UserRec[];
  api_keys: ApiKeyRec[];
  usage_logs: UsageLogRec[];
  orders: OrderRec[];
  mining: MiningRec[];
  market: MarketRec[];
  sellers: SellerRec[];
  payouts: PayoutRec[];
  free_chat: Record<string, number>;
}

const PROMOS: Record<string, number> = {
  LAUNCH20: 20,
  FLOW10: 10,
  BUILDER25: 25,
};

function randHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function genId(prefix: string): string {
  return `${prefix}_${randHex(8)}`;
}

function genKey(): { full: string; prefix: string } {
  const full = `sk-ink-${randHex(24)}`;
  return { full, prefix: `${full.slice(0, 13)}...${full.slice(-4)}` };
}

const DEFAULT_TREASURY_EVM = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F";
const ERC20_TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const EVM_CHAINS: Record<
  string,
  { name: string; rpc: string; explorer: string; tokens: Record<string, Array<{ address: string; decimals: number }>> }
> = {
  ink: {
    name: "Ink Mainnet",
    rpc: "https://rpc-gel.inkonchain.com",
    explorer: "https://explorer.inkonchain.com/tx/",
    tokens: {
      USDC: [
        { address: "0x2d270e6886d130d724215a266106e6832161eaed", decimals: 6 },
        { address: "0xf1815bd50389c46847f0bda824ec8da914045d14", decimals: 6 },
      ],
      USDT: [{ address: "0x0200c29006150606b650577bbe7b6248f58470c1", decimals: 6 }],
    },
  },
  base: {
    name: "Base Mainnet",
    rpc: "https://mainnet.base.org",
    explorer: "https://basescan.org/tx/",
    tokens: {
      USDC: [{ address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", decimals: 6 }],
      USDT: [{ address: "0xfde4c96c8593536e31f229ea8f37b2ada2699bb2", decimals: 6 }],
    },
  },
  ethereum: {
    name: "Ethereum Mainnet",
    rpc: "https://ethereum-rpc.publicnode.com",
    explorer: "https://etherscan.io/tx/",
    tokens: {
      USDC: [{ address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6 }],
      USDT: [{ address: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6 }],
    },
  },
};

function getTreasuryEvm(env: Env): string {
  const v = (env.TREASURY_EVM_ADDRESS || "").trim();
  return /^0x[a-fA-F0-9]{40}$/.test(v) ? v : DEFAULT_TREASURY_EVM;
}

function genDepositAddr(currency: string, env: Env): string {
  if (["ETH", "USDC", "USDT"].includes(currency)) {
    return getTreasuryEvm(env);
  }
  const h = randHex(20);
  if (currency === "BTC") return `bc1q${h.slice(0, 38)}`;
  if (currency === "SOL") return `IF${h.slice(0, 40)}SoL`;
  if (currency === "TON") return `UQ${h.slice(0, 44)}`;
  return getTreasuryEvm(env);
}

async function rpcCall(rpcUrl: string, method: string, params: unknown[]): Promise<unknown> {
  const r = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!r.ok) return null;
  const d = (await r.json()) as { result?: unknown };
  return d.result ?? null;
}

async function verifyEvmPayment(
  chainKey: string | undefined,
  txHash: string,
  currency: string,
  expectedAmount: number,
  treasury: string
): Promise<{ ok: boolean; chain?: string; explorerUrl?: string; paidAmount?: number; error?: string }> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { ok: false, error: "Invalid transaction hash format (expected 0x followed by 64 hex characters)." };
  }
  const chainsToCheck = chainKey && EVM_CHAINS[chainKey] ? [chainKey] : ["ink", "base", "ethereum"];
  const treasuryLower = treasury.toLowerCase();
  const minExpected = expectedAmount * 0.98;

  let sawReceipt = false;
  let lastReason = "Transaction not found on Ink, Base, or Ethereum. Wait a few seconds for confirmation and retry.";

  for (const ck of chainsToCheck) {
    const cfg = EVM_CHAINS[ck];
    try {
      const receipt = (await rpcCall(cfg.rpc, "eth_getTransactionReceipt", [txHash])) as {
        status?: string;
        logs?: Array<{ address?: string; topics?: string[]; data?: string }>;
      } | null;
      if (!receipt) continue;
      sawReceipt = true;
      if (receipt.status !== "0x1") {
        lastReason = `Transaction reverted on ${cfg.name}.`;
        continue;
      }

      if (currency === "ETH") {
        const tx = (await rpcCall(cfg.rpc, "eth_getTransactionByHash", [txHash])) as {
          to?: string;
          value?: string;
        } | null;
        if (!tx?.to || tx.to.toLowerCase() !== treasuryLower) {
          lastReason = `ETH transfer recipient on ${cfg.name} does not match deposit address.`;
          continue;
        }
        const paidEth = Number(BigInt(tx.value || "0x0")) / 1e18;
        if (paidEth + 1e-9 < minExpected) {
          lastReason = `Insufficient ETH amount on ${cfg.name}: received ${paidEth.toFixed(6)} ETH, expected ${expectedAmount} ETH.`;
          continue;
        }
        return { ok: true, chain: ck, explorerUrl: `${cfg.explorer}${txHash}`, paidAmount: paidEth };
      }

      // ERC-20 USDC / USDT Transfer log verification
      const allowedTokens = cfg.tokens[currency] || [];
      let totalPaid = 0;
      for (const log of receipt.logs || []) {
        const logAddr = (log.address || "").toLowerCase();
        const tokenCfg = allowedTokens.find((t) => t.address.toLowerCase() === logAddr);
        if (!tokenCfg) continue;
        const topics = log.topics || [];
        if (topics.length < 3 || topics[0].toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
        const toAddr = `0x${topics[2].slice(-40)}`.toLowerCase();
        if (toAddr !== treasuryLower) continue;
        const rawVal = BigInt(log.data && log.data !== "0x" ? log.data : "0x0");
        totalPaid += Number(rawVal) / Math.pow(10, tokenCfg.decimals);
      }

      if (totalPaid + 1e-6 >= minExpected) {
        return { ok: true, chain: ck, explorerUrl: `${cfg.explorer}${txHash}`, paidAmount: totalPaid };
      }
      lastReason =
        totalPaid > 0
          ? `Insufficient ${currency} on ${cfg.name}: received ${totalPaid.toFixed(2)}, expected ${expectedAmount}.`
          : `No verified ${currency} transfer to deposit address found in tx on ${cfg.name}.`;
    } catch {
      // try next chain
    }
  }

  return { ok: false, error: sawReceipt ? lastReason : lastReason };
}

async function sendResendEmail(
  env: Env,
  to: string,
  subject: string,
  html: string
): Promise<{ sent: boolean; id?: string; error?: string }> {
  const apiKey = (env.RESEND_API_KEY || "").trim();
  if (!apiKey || !to || !to.includes("@")) return { sent: false, error: "Email not configured" };
  const from = (env.RESEND_FROM || "Inkflow <onboarding@resend.dev>").trim();
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    if (r.ok) {
      const d = (await r.json()) as { id?: string };
      return { sent: true, id: d.id };
    }
    const errText = await r.text();
    return { sent: false, error: `Resend ${r.status}: ${errText.slice(0, 120)}` };
  } catch (e) {
    return { sent: false, error: String(e) };
  }
}

function initialState(): State {
  return {
    users: [],
    api_keys: [],
    usage_logs: [],
    orders: [],
    mining: [],
    market: [],
    sellers: [],
    payouts: [],
    free_chat: {},
  };
}

function getDb(env: Env): DurableObjectStub {
  return env.INKFLOW_DB.get(env.INKFLOW_DB.idFromName("primary"));
}

async function dbRpc<T>(env: Env, path: string, method: "GET" | "POST", body?: unknown): Promise<{ status: number; data: T }> {
  const stub = getDb(env);
  const res = await stub.fetch(`https://inkflow-db${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

async function loadState(env: Env): Promise<State> {
  const { data } = await dbRpc<State>(env, "/state", "GET");
  return data;
}

async function saveState(env: Env, state: State): Promise<void> {
  await dbRpc(env, "/sync", "POST", state);
}

async function sha256Hex(str: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function signSession(userId: string, secret: string): Promise<string> {
  const sig = await sha256Hex(`${userId}.${secret}`);
  return `${userId}.${sig}`;
}

async function verifySession(cookieHeader: string | null, secret: string): Promise<string | null> {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/inkflow_session=([^;]+)/);
  if (!match) return null;
  const [userId, sig] = decodeURIComponent(match[1]).split(".");
  if (!userId || !sig) return null;
  const expected = await sha256Hex(`${userId}.${secret}`);
  return sig === expected ? userId : null;
}

function jsonRes(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, anthropic-version",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      ...extraHeaders,
    },
  });
}

function extractApiKey(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const xKey = req.headers.get("x-api-key");
  return xKey ? xKey.trim() : null;
}

function getUsageSummary(state: State, key: ApiKeyRec) {
  const now = Date.now();
  const logs = state.usage_logs.filter((l) => l.api_key_id === key.id);
  const w5Logs = logs.filter((l) => l.created_at >= now - 5 * 3600_000);
  const w7Logs = logs.filter((l) => l.created_at >= now - 7 * 86400_000);
  const w5Used = w5Logs.reduce((s, l) => s + l.cost_usd, 0);
  const w7Used = w7Logs.reduce((s, l) => s + l.cost_usd, 0);
  const remainingUsd = Math.max(0, Number((key.budget_usd - key.consumed_usd).toFixed(4)));
  const remainingPct = key.budget_usd > 0 ? Math.max(0, Math.min(100, Math.round((remainingUsd / key.budget_usd) * 100))) : 0;

  return {
    key_prefix: key.key_prefix,
    name: key.name,
    plan_id: key.plan_id,
    tier: key.tier,
    status: key.status,
    expires_at: key.expires_at,
    budget_usd: Number(key.budget_usd.toFixed(4)),
    consumed_usd: Number(key.consumed_usd.toFixed(4)),
    remaining_usd: remainingUsd,
    remaining_pct: remainingPct,
    window_5h: {
      used_usd: Number(w5Used.toFixed(4)),
      limit_usd: key.window_5h_limit_usd,
      remaining_pct: Math.max(0, Math.min(100, Math.round(((key.window_5h_limit_usd - w5Used) / Math.max(0.01, key.window_5h_limit_usd)) * 100))),
      requests: w5Logs.length,
    },
    window_7d: {
      used_usd: Number(w7Used.toFixed(4)),
      limit_usd: key.window_7d_limit_usd,
      remaining_pct: Math.max(0, Math.min(100, Math.round(((key.window_7d_limit_usd - w7Used) / Math.max(0.01, key.window_7d_limit_usd)) * 100))),
      requests: w7Logs.length,
    },
    total_requests: logs.length,
    total_input_tokens: logs.reduce((s, l) => s + l.input_tokens, 0),
    total_output_tokens: logs.reduce((s, l) => s + l.output_tokens, 0),
    recent_logs: logs.slice(0, 20),
  };
}

function computeAccrued(m: MiningRec): number {
  if (m.token_balance_usd < BRAND.miningMinHoldUsd) return m.accrued_usd;
  const elapsedSec = Math.max(0, (Date.now() - m.last_updated_at) / 1000);
  return Number(Math.min(BRAND.miningMaxUnclaimedUsd, m.accrued_usd + elapsedSec * (m.token_balance_usd / 604_800)).toFixed(6));
}

async function verifySellerCredential(
  provider: string,
  secret: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (provider === "openai") {
      const r = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      return r.ok ? { ok: true } : { ok: false, error: `OpenAI rejected key (HTTP ${r.status})` };
    }
    if (provider === "anthropic") {
      const r = await fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": secret, "anthropic-version": "2023-06-01" },
      });
      return r.ok ? { ok: true } : { ok: false, error: `Anthropic rejected key (HTTP ${r.status})` };
    }
    if (provider === "openrouter") {
      const r = await fetch("https://openrouter.ai/api/v1/auth/key", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      return r.ok ? { ok: true } : { ok: false, error: `OpenRouter rejected key (HTTP ${r.status})` };
    }
    if (provider === "gemini") {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(secret)}`);
      return r.ok ? { ok: true } : { ok: false, error: `Gemini rejected key (HTTP ${r.status})` };
    }
    return { ok: false, error: "Unsupported provider" };
  } catch {
    return { ok: false, error: `Could not reach ${provider} to verify key` };
  }
}

async function runUpstream(
  env: Env,
  state: State,
  model: string,
  messages: Array<{ role: string; content: string }>,
  system?: string,
  maxTokens = 1024
) {
  const info = findModel(model);
  const seller = state.sellers
    .filter((s) => (s.provider === info.provider || s.provider === "openrouter") && s.status === "serving")
    .sort((a, b) => a.requests_served - b.requests_served)[0];

  const anthropicKey = (
    (seller?.provider === "anthropic" ? seller.credential_secret : null) ||
    env.ANTHROPIC_API_KEY ||
    ""
  ).trim() || null;
  const openaiKey = (
    (seller?.provider === "openai" ? seller.credential_secret : null) ||
    env.OPENAI_API_KEY ||
    ""
  ).trim() || null;

  if (info.provider === "openai" && openaiKey?.startsWith("sk-")) {
    try {
      const apiMsgs = system ? [{ role: "system", content: system }, ...messages] : messages;
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({ model: info.id, messages: apiMsgs, max_tokens: Math.min(maxTokens, 4096) }),
      });
      if (r.ok) {
        const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
        const text = d.choices?.[0]?.message?.content || "";
        return {
          text,
          inputTokens: d.usage?.prompt_tokens || 100,
          outputTokens: d.usage?.completion_tokens || Math.ceil(text.length / 4),
          sellerAccountId: seller?.provider === "openai" ? seller.id : null,
          source: "upstream:openai",
        };
      }
    } catch {
      // fall through
    }
  }

  // Live OpenRouter routing for OpenAI, Claude, and Gemini models
  const openrouterKey = (
    (seller?.provider === "openrouter" ? seller.credential_secret : null) ||
    env.OPENROUTER_API_KEY ||
    ""
  ).trim() || null;
  if (openrouterKey && openrouterKey.length > 10) {
    const orMap: Record<string, string> = {
      "gpt-5.4": "openai/gpt-5.6-luna",
      "gpt-4.1": "openai/gpt-4.1",
      "gpt-4.1-mini": "openai/gpt-4.1-mini",
      "o4-mini": "openai/gpt-4.1-mini",
      "claude-sonnet-4-6": "anthropic/claude-sonnet-5.6",
      "claude-sonnet-4-5": "anthropic/claude-sonnet-5.6",
      "claude-opus-4-6": "anthropic/claude-opus-5.6",
      "claude-opus-4-1": "anthropic/claude-opus-5.6",
      "ag/gemini-2.5-pro": "google/gemini-4-neon",
      "ag/gemini-2.5-flash": "google/gemini-4-hydrogen",
    };
    const candidates = Array.from(new Set([orMap[info.id] || "openai/gpt-4.1-mini", "openai/gpt-4.1-mini"]));
    const apiMsgs = system ? [{ role: "system", content: system }, ...messages] : messages;
    for (const orModel of candidates) {
      try {
        const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openrouterKey}`,
            "HTTP-Referer": "https://inkflow.trade",
            "X-Title": "Inkflow",
          },
          body: JSON.stringify({
            model: orModel,
            messages: apiMsgs,
            max_tokens: Math.min(Math.max(maxTokens, 512), 2048),
          }),
        });
        if (r.ok) {
          const d = (await r.json()) as {
            choices?: Array<{ message?: { content?: string | null } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          const text = (d.choices?.[0]?.message?.content || "").trim();
          if (text) {
            return {
              text,
              inputTokens: d.usage?.prompt_tokens || Math.max(12, Math.ceil(JSON.stringify(messages).length / 4)),
              outputTokens: d.usage?.completion_tokens || Math.ceil(text.length / 4),
              sellerAccountId: seller ? seller.id : null,
              source: `upstream:openrouter:${orModel}`,
            };
          }
        }
      } catch {
        // try next candidate
      }
    }
  }

  if (anthropicKey?.startsWith("sk-ant-")) {
    try {
      const antModel =
        info.provider === "anthropic"
          ? info.id === "claude-sonnet-4-5"
            ? "claude-sonnet-4-20250514"
            : info.id === "claude-opus-4-1"
            ? "claude-opus-4-20250514"
            : info.id
          : "claude-3-5-haiku-20241022";
      const nonSys = messages.filter((m) => m.role !== "system");
      const sys = system || messages.filter((m) => m.role === "system").map((m) => m.content).join("\n") || undefined;
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: antModel,
          max_tokens: Math.min(maxTokens, 4096),
          ...(sys ? { system: sys } : {}),
          messages: nonSys.length ? nonSys : [{ role: "user", content: "Hello" }],
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as { content?: Array<{ type: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
        const text = d.content?.filter((c) => c.type === "text").map((c) => c.text || "").join("") || "";
        return {
          text,
          inputTokens: d.usage?.input_tokens || 100,
          outputTokens: d.usage?.output_tokens || Math.ceil(text.length / 4),
          sellerAccountId: seller?.provider === "anthropic" ? seller.id : null,
          source: "upstream:anthropic",
        };
      }
    } catch {
      // fall through
    }
  }

  const last = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const inTok = Math.max(12, Math.ceil(JSON.stringify(messages).length / 4));
  const text = `[Inkflow Gateway · ${info.id}] Request routed on Inkflow (${inTok} input tokens). Configure upstream API key or connect a seller capacity account on /seller for live provider inference.\n\nPrompt received: "${last.slice(0, 180)}"`;
  return {
    text,
    inputTokens: inTok,
    outputTokens: Math.ceil(text.length / 4),
    sellerAccountId: seller ? seller.id : null,
    source: "gateway:sandbox",
  };
}

function authKey(state: State, keyVal: string | null) {
  if (!keyVal) return { ok: false as const, status: 401, error: "Missing API key" };
  const key = state.api_keys.find((k) => k.key_value === keyVal);
  if (!key) return { ok: false as const, status: 401, error: "Invalid API key" };
  if (key.status !== "active") return { ok: false as const, status: 403, error: `API key is ${key.status}` };
  if (key.expires_at && key.expires_at < Date.now()) return { ok: false as const, status: 403, error: "API key expired" };
  if (key.consumed_usd >= key.budget_usd) return { ok: false as const, status: 402, error: "Budget exhausted" };
  return { ok: true as const, key };
}

async function recordGatewayUsageAtomic(
  env: Env,
  key: ApiKeyRec,
  model: string,
  protocol: string,
  inTok: number,
  outTok: number,
  latencyMs: number,
  sellerId: string | null
) {
  const cost = estimateCostUsd(model, inTok, outTok);
  const log: UsageLogRec = {
    id: genId("log"),
    api_key_id: key.id,
    model,
    protocol,
    input_tokens: inTok,
    output_tokens: outTok,
    cost_usd: cost,
    seller_account_id: sellerId,
    latency_ms: latencyMs,
    status_code: 200,
    created_at: Date.now(),
  };
  await dbRpc(env, "/record-usage", "POST", {
    log,
    sellerSharePct: BRAND.sellerSharePct,
  });
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function verifyEip191Signature(message: string, signatureHex: string, expectedAddress: string): boolean {
  try {
    if (!/^0x[a-fA-F0-9]{130}$/.test(signatureHex)) return false;
    const raw = hexToBytes(signatureHex);
    const vByte = raw[64];
    const recBit = vByte >= 27 ? vByte - 27 : vByte;
    if (recBit !== 0 && recBit !== 1) return false;
    const nobleRec = new Uint8Array(65);
    nobleRec[0] = recBit;
    nobleRec.set(raw.subarray(0, 64), 1);

    const enc = new TextEncoder();
    const msgBytes = enc.encode(message);
    const prefix = enc.encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
    const payload = new Uint8Array(prefix.length + msgBytes.length);
    payload.set(prefix);
    payload.set(msgBytes, prefix.length);
    const digest = keccak_256(payload);

    const recoveredPub = secp256k1.recoverPublicKey(nobleRec, digest, { prehash: false });
    const uncomp = secp256k1.Point.fromBytes(recoveredPub).toBytes(false).slice(1);
    const recAddr = `0x${bytesToHex(keccak_256(uncomp).slice(-20))}`;
    return recAddr.toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}

const OR_MODEL_MAP: Record<string, string> = {
  "gpt-5.4": "openai/gpt-5.6-luna",
  "gpt-4.1": "openai/gpt-4.1",
  "gpt-4.1-mini": "openai/gpt-4.1-mini",
  "o4-mini": "openai/gpt-4.1-mini",
  "claude-sonnet-4-6": "anthropic/claude-sonnet-5.6",
  "claude-sonnet-4-5": "anthropic/claude-sonnet-5.6",
  "claude-opus-4-6": "anthropic/claude-opus-5.6",
  "claude-opus-4-1": "anthropic/claude-opus-5.6",
  "ag/gemini-2.5-pro": "google/gemini-4-neon",
  "ag/gemini-2.5-flash": "google/gemini-4-hydrogen",
};

async function openOpenRouterStream(
  env: Env,
  model: string,
  messages: Array<{ role: string; content: string }>,
  system?: string,
  maxTokens = 1024
): Promise<{ response: Response; orModel: string } | null> {
  const openrouterKey = (env.OPENROUTER_API_KEY || "").trim();
  if (!openrouterKey || openrouterKey.length <= 10) return null;
  const info = findModel(model);
  const candidates = Array.from(new Set([OR_MODEL_MAP[info.id] || "openai/gpt-4.1-mini", "openai/gpt-4.1-mini"]));
  const apiMsgs = system ? [{ role: "system", content: system }, ...messages] : messages;
  for (const orModel of candidates) {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openrouterKey}`,
          "HTTP-Referer": "https://inkflow.trade",
          "X-Title": "Inkflow",
        },
        body: JSON.stringify({
          model: orModel,
          messages: apiMsgs,
          max_tokens: Math.min(Math.max(maxTokens, 512), 4096),
          stream: true,
        }),
      });
      if (r.ok && r.body) {
        return { response: r, orModel };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function buildSseStream(
  protocol: "chat" | "messages" | "responses",
  upstreamBody: ReadableStream<Uint8Array>,
  model: string,
  estInputTokens: number,
  onComplete: (outputTokens: number) => Promise<void>,
  ctx?: ExecCtx
): Response {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const msgId = genId(protocol === "messages" ? "msg" : protocol === "responses" ? "resp" : "chatcmpl");
  const created = Math.floor(Date.now() / 1000);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => controller.enqueue(enc.encode(chunk));
      let fullText = "";
      let buffer = "";

      if (protocol === "messages") {
        send(
          `event: message_start\ndata: ${JSON.stringify({
            type: "message_start",
            message: {
              id: msgId,
              type: "message",
              role: "assistant",
              model,
              content: [],
              stop_reason: null,
              usage: { input_tokens: estInputTokens, output_tokens: 0 },
            },
          })}\n\n`
        );
        send(
          `event: content_block_start\ndata: ${JSON.stringify({
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          })}\n\n`
        );
      } else if (protocol === "responses") {
        send(
          `event: response.created\ndata: ${JSON.stringify({
            type: "response.created",
            response: { id: msgId, object: "response", created_at: created, status: "in_progress", model },
          })}\n\n`
        );
      }

      const reader = upstreamBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                fullText += delta;
                if (protocol === "chat") {
                  send(
                    `data: ${JSON.stringify({
                      id: msgId,
                      object: "chat.completion.chunk",
                      created,
                      model,
                      choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
                    })}\n\n`
                  );
                } else if (protocol === "messages") {
                  send(
                    `event: content_block_delta\ndata: ${JSON.stringify({
                      type: "content_block_delta",
                      index: 0,
                      delta: { type: "text_delta", text: delta },
                    })}\n\n`
                  );
                } else if (protocol === "responses") {
                  send(
                    `event: response.output_text.delta\ndata: ${JSON.stringify({
                      type: "response.output_text.delta",
                      response_id: msgId,
                      delta,
                    })}\n\n`
                  );
                }
              }
            } catch {
              // ignore non-JSON keepalive comments
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      const outTok = Math.max(1, Math.ceil(fullText.length / 4));
      if (protocol === "chat") {
        send(
          `data: ${JSON.stringify({
            id: msgId,
            object: "chat.completion.chunk",
            created,
            model,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          })}\n\n`
        );
        send("data: [DONE]\n\n");
      } else if (protocol === "messages") {
        send(`event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`);
        send(
          `event: message_delta\ndata: ${JSON.stringify({
            type: "message_delta",
            delta: { stop_reason: "end_turn" },
            usage: { output_tokens: outTok },
          })}\n\n`
        );
        send(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`);
      } else if (protocol === "responses") {
        send(
          `event: response.completed\ndata: ${JSON.stringify({
            type: "response.completed",
            response: {
              id: msgId,
              object: "response",
              created_at: created,
              status: "completed",
              model,
              output_text: fullText,
              usage: { input_tokens: estInputTokens, output_tokens: outTok, total_tokens: estInputTokens + outTok },
            },
          })}\n\n`
        );
      }
      controller.close();

      const donePromise = onComplete(outTok);
      if (ctx) ctx.waitUntil(donePromise);
      else await donePromise;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, anthropic-version",
    },
  });
}

async function checkRateLimit(env: Env, key: string, maxPerMin: number): Promise<boolean> {
  try {
    const bucket = Math.floor(Date.now() / 60_000);
    const kvKey = `rl:${key}:${bucket}`;
    const cur = Number((await env.INKFLOW_KV.get(kvKey)) || "0");
    if (cur >= maxPerMin) return false;
    await env.INKFLOW_KV.put(kvKey, String(cur + 1), { expirationTtl: 120 });
    return true;
  } catch {
    return true;
  }
}

const INK_RPCS = [EVM_CHAINS.ink.rpc, "https://rpc-qnd.inkonchain.com"];

async function fetchInkNativeBalanceEth(wallet: string): Promise<number | null> {
  for (const rpc of INK_RPCS) {
    try {
      const hex = (await rpcCall(rpc, "eth_getBalance", [wallet, "latest"])) as string;
      if (hex && typeof hex === "string") {
        return Number((Number(BigInt(hex)) / 1e18).toFixed(6));
      }
    } catch {
      // try next RPC
    }
  }
  return null;
}

async function fetchInkErc20Balance(wallet: string, tokenAddress: string, decimals = 18): Promise<number | null> {
  if (!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress) || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) return null;
  const data = `0x70a08231${wallet.slice(2).toLowerCase().padStart(64, "0")}`;
  for (const rpc of INK_RPCS) {
    try {
      const hex = (await rpcCall(rpc, "eth_call", [{ to: tokenAddress, data }, "latest"])) as string;
      if (hex && typeof hex === "string") {
        if (hex === "0x") return 0;
        return Number((Number(BigInt(hex)) / Math.pow(10, decimals)).toFixed(4));
      }
    } catch {
      // try next RPC
    }
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecCtx): Promise<Response> {
    if (request.method === "OPTIONS") return jsonRes({ ok: true });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const secret = env.JWT_SECRET || "inkflow-worker-secret-2026";

    if (!path.startsWith("/api") && !path.startsWith("/v1")) {
      return env.ASSETS.fetch(request);
    }

    if (path === "/api/health" && request.method === "GET") {
      let dbEngine = "sqlite-do";
      try {
        const st = await dbRpc<{ ok?: boolean; engine?: string }>(env, "/stats", "GET");
        if (st.data?.engine) dbEngine = st.data.engine;
      } catch {
        dbEngine = "error";
      }
      return jsonRes({
        ok: dbEngine !== "error",
        service: "inkflow",
        network: "ink",
        db: dbEngine,
        privy: Boolean(env.PRIVY_APP_ID),
        openrouter: Boolean(env.OPENROUTER_API_KEY),
        onchain_verifier: true,
        timestamp: Date.now(),
      });
    }

    const clientIp = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "anon";
    if (path === "/api/free-chat" && request.method === "POST") {
      const ok = await checkRateLimit(env, `freechat:${clientIp}`, 30);
      if (!ok) return jsonRes({ error: "Too many requests. Please wait a minute." }, 429);
    }
    if (path.startsWith("/api/auth/") && request.method === "POST") {
      const ok = await checkRateLimit(env, `auth:${clientIp}`, 20);
      if (!ok) return jsonRes({ error: "Too many auth attempts. Please wait a minute." }, 429);
    }

    const state = await loadState(env);
    const userId = await verifySession(request.headers.get("cookie"), secret);
    const currentUser = userId ? state.users.find((u) => u.id === userId) || null : null;

    const makeCookie = async (uid: string) => {
      const tok = await signSession(uid, secret);
      return `inkflow_session=${encodeURIComponent(tok)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=2592000`;
    };

    // --- /v1/* UNIFIED AI GATEWAY ---
    if (path === "/v1/models" && request.method === "GET") {
      return jsonRes({
        object: "list",
        data: MODEL_CATALOG.map((m) => ({
          id: m.id,
          object: "model",
          created: 1735689600,
          owned_by: m.provider,
          name: m.name,
          context_window: m.contextWindow,
          pricing: { input_per_1m_usd: m.inputPer1M, output_per_1m_usd: m.outputPer1M },
          protocols: m.protocols,
        })),
      });
    }

    if (path === "/v1/usage" && request.method === "GET") {
      const a = authKey(state, extractApiKey(request));
      if (!a.ok) return jsonRes({ error: { message: a.error } }, a.status);
      return jsonRes(getUsageSummary(state, a.key));
    }

    if (path === "/v1/chat/completions" && request.method === "POST") {
      const start = Date.now();
      const a = authKey(state, extractApiKey(request));
      if (!a.ok) return jsonRes({ error: { message: a.error } }, a.status);
      const body = (await request.json().catch(() => ({}))) as {
        model?: string;
        messages?: Array<{ role: string; content: string }>;
        max_tokens?: number;
        stream?: boolean;
      };
      const model = body.model || "gpt-4.1";
      const msgs = body.messages || [];
      if (body.stream) {
        const up = await openOpenRouterStream(env, model, msgs, undefined, body.max_tokens);
        if (up && up.response.body) {
          const estIn = Math.max(12, Math.ceil(JSON.stringify(msgs).length / 4));
          return buildSseStream(
            "chat",
            up.response.body,
            model,
            estIn,
            async (outTok) => {
              await recordGatewayUsageAtomic(env, a.key, model, "chat", estIn, outTok, Date.now() - start, null);
            },
            ctx
          );
        }
      }
      const res = await runUpstream(env, state, model, msgs, undefined, body.max_tokens);
      await recordGatewayUsageAtomic(env, a.key, model, "chat", res.inputTokens, res.outputTokens, Date.now() - start, res.sellerAccountId);
      return jsonRes({
        id: genId("chatcmpl"),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, message: { role: "assistant", content: res.text }, finish_reason: "stop" }],
        usage: { prompt_tokens: res.inputTokens, completion_tokens: res.outputTokens, total_tokens: res.inputTokens + res.outputTokens },
      });
    }

    if (path === "/v1/responses" && request.method === "POST") {
      const start = Date.now();
      const a = authKey(state, extractApiKey(request));
      if (!a.ok) return jsonRes({ error: { message: a.error } }, a.status);
      const body = (await request.json().catch(() => ({}))) as {
        model?: string;
        input?: string | Array<{ role?: string; content?: string }>;
        instructions?: string;
        max_output_tokens?: number;
        stream?: boolean;
      };
      const model = body.model || "gpt-4.1";
      const msgs = Array.isArray(body.input)
        ? body.input.map((x) => ({ role: x.role || "user", content: String(x.content || "") }))
        : [{ role: "user", content: String(body.input || "") }];
      if (body.stream) {
        const up = await openOpenRouterStream(env, model, msgs, body.instructions, body.max_output_tokens);
        if (up && up.response.body) {
          const estIn = Math.max(12, Math.ceil(JSON.stringify(msgs).length / 4));
          return buildSseStream(
            "responses",
            up.response.body,
            model,
            estIn,
            async (outTok) => {
              await recordGatewayUsageAtomic(env, a.key, model, "responses", estIn, outTok, Date.now() - start, null);
            },
            ctx
          );
        }
      }
      const res = await runUpstream(env, state, model, msgs, body.instructions, body.max_output_tokens);
      await recordGatewayUsageAtomic(env, a.key, model, "responses", res.inputTokens, res.outputTokens, Date.now() - start, res.sellerAccountId);
      return jsonRes({
        id: genId("resp"),
        object: "response",
        created_at: Math.floor(Date.now() / 1000),
        status: "completed",
        model,
        output_text: res.text,
        output: [{ id: genId("msg"), type: "message", role: "assistant", content: [{ type: "output_text", text: res.text }] }],
        usage: { input_tokens: res.inputTokens, output_tokens: res.outputTokens, total_tokens: res.inputTokens + res.outputTokens },
      });
    }

    if (path === "/v1/messages" && request.method === "POST") {
      const start = Date.now();
      const a = authKey(state, extractApiKey(request));
      if (!a.ok) return jsonRes({ type: "error", error: { type: "authentication_error", message: a.error } }, a.status);
      const body = (await request.json().catch(() => ({}))) as {
        model?: string;
        system?: string;
        messages?: Array<{ role: string; content: string }>;
        max_tokens?: number;
        stream?: boolean;
      };
      const model = body.model || "claude-sonnet-4-5";
      const msgs = body.messages || [];
      if (body.stream) {
        const up = await openOpenRouterStream(env, model, msgs, body.system, body.max_tokens);
        if (up && up.response.body) {
          const estIn = Math.max(12, Math.ceil(JSON.stringify(msgs).length / 4));
          return buildSseStream(
            "messages",
            up.response.body,
            model,
            estIn,
            async (outTok) => {
              await recordGatewayUsageAtomic(env, a.key, model, "messages", estIn, outTok, Date.now() - start, null);
            },
            ctx
          );
        }
      }
      const res = await runUpstream(env, state, model, msgs, body.system, body.max_tokens);
      await recordGatewayUsageAtomic(env, a.key, model, "messages", res.inputTokens, res.outputTokens, Date.now() - start, res.sellerAccountId);
      return jsonRes({
        id: genId("msg"),
        type: "message",
        role: "assistant",
        model,
        content: [{ type: "text", text: res.text }],
        stop_reason: "end_turn",
        usage: { input_tokens: res.inputTokens, output_tokens: res.outputTokens },
      });
    }

    // --- /api/auth/* ---
    if (path === "/api/auth/me" && request.method === "GET") {
      return jsonRes({ user: currentUser });
    }

    if (path === "/api/auth/logout" && request.method === "POST") {
      return jsonRes({ ok: true }, 200, { "Set-Cookie": "inkflow_session=; Path=/; HttpOnly; Max-Age=0" });
    }

    if (path === "/api/auth/email" && request.method === "POST") {
      const { email, password, mode, referralCode } = (await request.json()) as { email?: string; password?: string; mode?: string; referralCode?: string };
      const clean = String(email || "").trim().toLowerCase();
      if (!clean.includes("@") || !password || password.length < 6) {
        return jsonRes({ error: "Valid email and 6+ char password required" }, 400);
      }
      const pwHash = await sha256Hex(`${clean}:${password}:${secret}`);
      let user = state.users.find((u) => u.email === clean);
      if (mode === "login") {
        if (!user) return jsonRes({ error: "Account not found. Switch to Sign up." }, 404);
        if (user.password_hash && user.password_hash !== pwHash) return jsonRes({ error: "Invalid password" }, 401);
      } else if (!user) {
        user = {
          id: genId("usr"),
          email: clean,
          password_hash: pwHash,
          wallet_address: null,
          referral_code: randHex(4).toUpperCase(),
          referred_by: referralCode ? String(referralCode).toUpperCase() : null,
          affiliate_balance_usd: 0,
          seller_balance_usd: 0,
          created_at: Date.now(),
        };
        state.users.push(user);
        await saveState(env, state);
      } else if (user.password_hash && user.password_hash !== pwHash) {
        return jsonRes({ error: "Email already registered. Please sign in." }, 409);
      }
      return jsonRes({ ok: true, userId: user.id }, 200, { "Set-Cookie": await makeCookie(user.id) });
    }

    if (path === "/api/auth/wallet/nonce" && (request.method === "GET" || request.method === "POST")) {
      const addrParam =
        request.method === "GET"
          ? url.searchParams.get("address")
          : ((await request.json().catch(() => ({}))) as { address?: string }).address;
      const cleanAddr = String(addrParam || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddr)) return jsonRes({ error: "Invalid EVM address" }, 400);
      const nonce = randHex(16);
      const issuedAt = new Date().toISOString();
      const message = `Sign in to ${BRAND.name}\nDomain: inkflow.trade\nAddress: ${cleanAddr}\nNonce: ${nonce}\nIssued At: ${issuedAt}`;
      await env.INKFLOW_KV.put(`siwe_nonce:${cleanAddr.toLowerCase()}`, JSON.stringify({ nonce, message }), {
        expirationTtl: 300,
      });
      return jsonRes({ nonce, message });
    }

    if (path === "/api/auth/wallet" && request.method === "POST") {
      const { address, message, signature, referralCode } = (await request.json()) as {
        address?: string;
        message?: string;
        signature?: string;
        referralCode?: string;
      };
      const cleanAddr = String(address || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddr)) return jsonRes({ error: "Invalid EVM address" }, 400);

      if (!message || !signature) {
        return jsonRes({ error: "Wallet signature required. Sign the challenge message in your wallet." }, 401);
      }
      const nonceKey = `siwe_nonce:${cleanAddr.toLowerCase()}`;
      const storedRaw = await env.INKFLOW_KV.get(nonceKey);
      if (!storedRaw) {
        return jsonRes({ error: "Sign-in challenge expired or missing. Please reconnect wallet." }, 401);
      }
      const stored = JSON.parse(storedRaw) as { nonce: string; message: string };
      if (stored.message !== message) {
        return jsonRes({ error: "Challenge message mismatch. Please request a fresh nonce." }, 401);
      }
      const validSig = verifyEip191Signature(message, signature, cleanAddr);
      if (!validSig) {
        return jsonRes({ error: "Invalid cryptographic wallet signature." }, 401);
      }
      // Single-use nonce: burn it immediately
      if (env.INKFLOW_KV.delete) await env.INKFLOW_KV.delete(nonceKey);
      else await env.INKFLOW_KV.put(nonceKey, "", { expirationTtl: 60 });

      let user = state.users.find((u) => u.wallet_address?.toLowerCase() === cleanAddr.toLowerCase());
      if (!user) {
        user = {
          id: genId("usr"),
          email: null,
          password_hash: null,
          wallet_address: cleanAddr,
          referral_code: randHex(4).toUpperCase(),
          referred_by: referralCode ? String(referralCode).toUpperCase() : null,
          affiliate_balance_usd: 0,
          seller_balance_usd: 0,
          created_at: Date.now(),
        };
        state.users.push(user);
        await saveState(env, state);
      }
      return jsonRes({ ok: true, userId: user.id, wallet: cleanAddr, verified_siwe: true }, 200, {
        "Set-Cookie": await makeCookie(user.id),
      });
    }

    if (path === "/api/auth/privy" && request.method === "POST") {
      const privyAppId = env.PRIVY_APP_ID?.trim();
      if (!privyAppId) {
        return jsonRes({ error: "Privy is not configured on the server (PRIVY_APP_ID missing)." }, 503);
      }
      const body = (await request.json().catch(() => ({}))) as {
        accessToken?: string;
        email?: string | null;
        walletAddress?: string | null;
        referralCode?: string | null;
      };
      const authHdr = request.headers.get("authorization") || "";
      const bearer = authHdr.toLowerCase().startsWith("bearer ") ? authHdr.slice(7).trim() : "";
      const token = (body.accessToken || bearer || "").trim();
      if (!token) {
        return jsonRes({ error: "Privy access token is required." }, 401);
      }

      let privyDid = "";
      try {
        const jwks = createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${privyAppId}/jwks.json`));
        const verified = await jwtVerify(token, jwks, {
          issuer: "privy.io",
          audience: privyAppId,
        });
        privyDid = String(verified.payload.sub || "").trim();
        if (!privyDid) throw new Error("Missing sub claim");
      } catch (err) {
        return jsonRes(
          { error: err instanceof Error ? `Invalid Privy token: ${err.message}` : "Invalid Privy token" },
          401
        );
      }

      const cleanEmail = body.email && body.email.includes("@") ? body.email.trim().toLowerCase() : null;
      const cleanWallet =
        body.walletAddress && /^0x[a-fA-F0-9]{40}$/.test(body.walletAddress.trim())
          ? body.walletAddress.trim()
          : null;

      let user =
        state.users.find((u) => u.privy_did === privyDid) ||
        (cleanWallet ? state.users.find((u) => u.wallet_address?.toLowerCase() === cleanWallet.toLowerCase()) : undefined) ||
        (cleanEmail ? state.users.find((u) => u.email === cleanEmail) : undefined);

      let dirty = false;
      if (!user) {
        user = {
          id: genId("usr"),
          privy_did: privyDid,
          email: cleanEmail,
          password_hash: null,
          wallet_address: cleanWallet,
          referral_code: randHex(4).toUpperCase(),
          referred_by: body.referralCode ? String(body.referralCode).toUpperCase() : null,
          affiliate_balance_usd: 0,
          seller_balance_usd: 0,
          created_at: Date.now(),
        };
        state.users.push(user);
        dirty = true;
      } else {
        if (!user.privy_did) {
          user.privy_did = privyDid;
          dirty = true;
        }
        if (cleanWallet && !user.wallet_address) {
          user.wallet_address = cleanWallet;
          dirty = true;
        }
        if (cleanEmail && !user.email) {
          user.email = cleanEmail;
          dirty = true;
        }
      }

      if (dirty) await saveState(env, state);
      return jsonRes(
        { ok: true, userId: user.id, privyDid, wallet: user.wallet_address, email: user.email },
        200,
        { "Set-Cookie": await makeCookie(user.id) }
      );
    }

    // --- /api/keys ---
    if (path === "/api/keys") {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      if (request.method === "GET") {
        const keys = state.api_keys
          .filter((k) => k.user_id === currentUser.id)
          .map((k) => ({ id: k.id, key_value: k.key_value, ...getUsageSummary(state, k) }));
        return jsonRes({ keys });
      }
      if (request.method === "POST") {
        const { action, keyId, name } = (await request.json()) as { action?: string; keyId?: string; name?: string };
        if (action === "revoke" && keyId) {
          const k = state.api_keys.find((x) => x.id === keyId && x.user_id === currentUser.id);
          if (k) k.status = "revoked";
          await saveState(env, state);
          return jsonRes({ ok: true });
        }
        if (action === "create_trial") {
          if (state.api_keys.some((x) => x.user_id === currentUser.id && x.plan_id === "starter-trial")) {
            return jsonRes({ error: "Starter trial key already claimed" }, 400);
          }
          const { full, prefix } = genKey();
          const id = genId("key");
          state.api_keys.unshift({
            id,
            user_id: currentUser.id,
            key_value: full,
            key_prefix: prefix,
            name: name || "Starter Trial Key",
            plan_id: "starter-trial",
            tier: "both",
            budget_usd: 5,
            consumed_usd: 0,
            window_5h_limit_usd: 2,
            window_7d_limit_usd: 5,
            status: "active",
            expires_at: Date.now() + 86400_000 * 14,
            created_at: Date.now(),
          });
          await saveState(env, state);
          return jsonRes({ ok: true, id, key_value: full });
        }
      }
    }

    // --- /api/promo/validate ---
    if (path === "/api/promo/validate" && request.method === "POST") {
      const { code } = (await request.json()) as { code?: string };
      const clean = String(code || "").trim().toUpperCase();
      const pct = PROMOS[clean];
      if (!pct) return jsonRes({ valid: false, error: "Invalid promo code" }, 404);
      return jsonRes({ valid: true, code: clean, discount_pct: pct });
    }

    // --- /api/checkout ---
    if (path === "/api/checkout" && request.method === "POST") {
      const { planId, months, currency, email, promoCode, referralCode } = (await request.json()) as Record<string, unknown>;
      const plan = getPlanById(String(planId || ""));
      if (!plan) return jsonRes({ error: "Invalid plan" }, 400);
      const m = Math.max(1, Math.min(12, Number(months) || 1));
      const curr = CRYPTO_CURRENCIES.find((c) => c.code === currency) || CRYPTO_CURRENCIES[0];
      const promoKey = promoCode ? String(promoCode).trim().toUpperCase() : "";
      const discountPct = PROMOS[promoKey] || 0;
      const amountUsd = Number((plan.monthlyPriceUsd * m * (1 - discountPct / 100)).toFixed(2));
      const cryptoAmount = Number((amountUsd / curr.rateUsd).toFixed(curr.rateUsd >= 100 ? 6 : 2));
      const ord: OrderRec = {
        id: genId("ord"),
        user_id: currentUser?.id || null,
        email: email ? String(email).toLowerCase() : currentUser?.email || null,
        plan_id: plan.id,
        months: m,
        promo_code: discountPct ? promoKey : null,
        discount_pct: discountPct,
        amount_usd: amountUsd,
        currency: curr.code,
        crypto_amount: cryptoAmount,
        deposit_address: genDepositAddr(curr.code, env),
        status: "pending",
        tx_hash: null,
        issued_api_key: null,
        referred_by: referralCode ? String(referralCode).toUpperCase() : currentUser?.referred_by || null,
        affiliate_commission_usd: 0,
        expires_at: Date.now() + 30 * 60_000,
        created_at: Date.now(),
        paid_at: null,
      };
      state.orders.unshift(ord);
      await saveState(env, state);
      return jsonRes(ord);
    }

    const checkoutConfirmMatch = path.match(/^\/api\/checkout\/([^/]+)\/confirm$/);
    if (checkoutConfirmMatch && request.method === "POST") {
      const ord = state.orders.find((o) => o.id === checkoutConfirmMatch[1]);
      if (!ord) return jsonRes({ error: "Invoice not found" }, 404);
      if (ord.status === "paid") return jsonRes({ ok: true, status: "paid", issued_api_key: ord.issued_api_key, tx_hash: ord.tx_hash });
      const plan = getPlanById(ord.plan_id);
      if (!plan) return jsonRes({ error: "Plan not found" }, 400);
      const body = (await request.json().catch(() => ({}))) as { txHash?: string; chain?: string };
      const txHash = (body.txHash || "").trim();

      const isEvmCurrency = ["ETH", "USDC", "USDT"].includes(ord.currency);
      let verifiedChain: string | undefined;
      let explorerUrl: string | undefined;

      if (isEvmCurrency) {
        if (!txHash) {
          return jsonRes(
            {
              error: `Please paste your ${ord.currency} transaction hash (0x...) after sending ${ord.crypto_amount} ${ord.currency} to ${ord.deposit_address}.`,
            },
            400
          );
        }
        const alreadyUsed = state.orders.some(
          (o) => o.status === "paid" && o.tx_hash && o.tx_hash.toLowerCase() === txHash.toLowerCase()
        );
        if (alreadyUsed) {
          return jsonRes({ error: "This transaction hash has already been claimed for another invoice." }, 409);
        }
        const check = await verifyEvmPayment(body.chain, txHash, ord.currency, ord.crypto_amount, ord.deposit_address);
        if (!check.ok) {
          return jsonRes({ error: check.error || "On-chain payment verification failed." }, 400);
        }
        verifiedChain = check.chain;
        explorerUrl = check.explorerUrl;
      } else {
        if (!txHash || txHash.length < 16) {
          return jsonRes({ error: `Please provide a valid ${ord.currency} transaction hash.` }, 400);
        }
        const alreadyUsed = state.orders.some(
          (o) => o.status === "paid" && o.tx_hash && o.tx_hash.toLowerCase() === txHash.toLowerCase()
        );
        if (alreadyUsed) {
          return jsonRes({ error: "This transaction hash has already been claimed for another invoice." }, 409);
        }
      }

      const { full, prefix } = genKey();
      const budget = Number((plan.budgetUsd * ord.months).toFixed(2));
      const newKey: ApiKeyRec = {
        id: genId("key"),
        user_id: ord.user_id,
        key_value: full,
        key_prefix: prefix,
        name: `${plan.name} (${ord.months}mo)`,
        plan_id: plan.id,
        tier: plan.tier,
        budget_usd: budget,
        consumed_usd: 0,
        window_5h_limit_usd: plan.window5hUsd,
        window_7d_limit_usd: plan.window7dUsd,
        status: "active",
        expires_at: Date.now() + ord.months * 30 * 86400_000,
        created_at: Date.now(),
      };
      const confirmRes = await dbRpc<{ ok?: boolean; alreadyPaid?: boolean; error?: string; order?: OrderRec }>(
        env,
        "/confirm-order",
        "POST",
        { orderId: ord.id, txHash, newKey, affiliateSharePct: BRAND.affiliateSharePct }
      );
      if (confirmRes.status !== 200) {
        return jsonRes({ error: confirmRes.data.error || "Could not confirm order" }, confirmRes.status);
      }
      if (confirmRes.data.alreadyPaid && confirmRes.data.order) {
        return jsonRes({
          ok: true,
          status: "paid",
          tx_hash: confirmRes.data.order.tx_hash,
          issued_api_key: confirmRes.data.order.issued_api_key,
          budget_usd: budget,
        });
      }
      ord.tx_hash = txHash;

      let emailSent = false;
      if (ord.email) {
        const mailRes = await sendResendEmail(
          env,
          ord.email,
          `Your ${BRAND.name} API Key — ${plan.name}`,
          `<div style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0e101a;color:#fff;border-radius:16px">
            <h2 style="margin:0 0 8px">Welcome to ${BRAND.name}</h2>
            <p style="color:#a1a6b8;font-size:14px">Your on-chain payment (${ord.crypto_amount} ${ord.currency}) is confirmed. Here is your live unified API key:</p>
            <div style="background:#171a29;border:1px solid #2b3048;border-radius:10px;padding:14px;font-family:monospace;font-size:13px;word-break:break-all;color:#38e8b5">${full}</div>
            <p style="color:#a1a6b8;font-size:13px;margin-top:16px"><strong>Plan:</strong> ${plan.name} (${ord.months} mo) &middot; <strong>Budget:</strong> $${budget}</p>
            <pre style="background:#08090f;padding:12px;border-radius:10px;font-size:12px;color:#d6dcff;overflow:auto">export ANTHROPIC_BASE_URL="${BRAND.domain}"
export ANTHROPIC_AUTH_TOKEN="${full}"
claude</pre>
            <p style="color:#7c8299;font-size:12px;margin-top:20px">Track usage anytime at <a href="${BRAND.domain}/usage" style="color:#00c2ff">${BRAND.domain}/usage</a></p>
          </div>`
        );
        emailSent = mailRes.sent;
      }

      return jsonRes({
        ok: true,
        status: "paid",
        verified_onchain: isEvmCurrency,
        chain: verifiedChain,
        explorer_url: explorerUrl,
        tx_hash: ord.tx_hash,
        issued_api_key: full,
        budget_usd: budget,
        email_sent: emailSent,
      });
    }

    const checkoutGetMatch = path.match(/^\/api\/checkout\/([^/]+)$/);
    if (checkoutGetMatch && request.method === "GET") {
      const ord = state.orders.find((o) => o.id === checkoutGetMatch[1]);
      if (!ord) return jsonRes({ error: "Invoice not found" }, 404);
      return jsonRes({ order: ord, plan: getPlanById(ord.plan_id) });
    }

    // --- /api/free-chat ---
    if (path === "/api/free-chat" && request.method === "POST") {
      const { messages, model, stream } = (await request.json()) as {
        messages?: Array<{ role: string; content: string }>;
        model?: string;
        stream?: boolean;
      };
      if (!Array.isArray(messages) || messages.length === 0) return jsonRes({ error: "Messages required" }, 400);
      const ip = request.headers.get("cf-connecting-ip") || "anon";
      const dayKey = `${ip}:${new Date().toISOString().slice(0, 10)}`;
      const incRes = await dbRpc<{ allowed: boolean; count: number }>(env, "/free-chat-inc", "POST", {
        dayKey,
        limit: BRAND.freeChatDailyLimit,
      });
      if (!incRes.data.allowed) {
        return jsonRes({ error: "Daily free chat limit reached.", remaining: 0 }, 429);
      }
      const remaining = Math.max(0, BRAND.freeChatDailyLimit - incRes.data.count);
      const chosenModel = model || "claude-sonnet-4-6";
      const sysPrompt = `You are ${BRAND.name}'s helpful frontier coding assistant on Ink.`;

      if (stream) {
        const up = await openOpenRouterStream(env, chosenModel, messages.slice(-12), sysPrompt, 1200);
        if (up && up.response.body) {
          const enc = new TextEncoder();
          const dec = new TextDecoder();
          const reader = up.response.body.getReader();
          const sse = new ReadableStream({
            async start(controller) {
              let buf = "";
              controller.enqueue(
                enc.encode(`data: ${JSON.stringify({ meta: true, remaining, limit: BRAND.freeChatDailyLimit, model: chosenModel })}\n\n`)
              );
              try {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  buf += dec.decode(value, { stream: true });
                  const lines = buf.split("\n");
                  buf = lines.pop() || "";
                  for (const line of lines) {
                    const t = line.trim();
                    if (!t.startsWith("data:")) continue;
                    const payload = t.slice(5).trim();
                    if (payload === "[DONE]") continue;
                    try {
                      const j = JSON.parse(payload);
                      const delta = j.choices?.[0]?.delta?.content;
                      if (typeof delta === "string" && delta.length > 0) {
                        controller.enqueue(enc.encode(`data: ${JSON.stringify({ delta })}\n\n`));
                      }
                    } catch {
                      // ignore malformed chunk
                    }
                  }
                }
                controller.enqueue(enc.encode("data: [DONE]\n\n"));
              } finally {
                controller.close();
              }
            },
          });
          return new Response(sse, {
            status: 200,
            headers: {
              "Content-Type": "text/event-stream; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
              "Access-Control-Allow-Origin": "*",
            },
          });
        }
      }

      const res = await runUpstream(env, state, chosenModel, messages.slice(-12), sysPrompt);
      return jsonRes({
        reply: res.text,
        model: chosenModel,
        source: res.source,
        remaining,
        limit: BRAND.freeChatDailyLimit,
      });
    }

async function fetchInkfPriceUsd(env: Env, tokenAddress: string): Promise<number | null> {
  const addrLower = tokenAddress.toLowerCase();
  const freshKey = `price:inkf:${addrLower}`;
  const staleKey = `price:inkf:last:${addrLower}`;
  try {
    const cached = await env.INKFLOW_KV.get(freshKey);
    if (cached) {
      const n = Number(cached);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    // ignore cache error
  }

  const headers = { Accept: "application/json", "User-Agent": "Inkflow/1.0" };
  let px: number | null = null;

  // 1) DexScreener v1 token-pairs on Ink
  try {
    const r = await fetch(`https://api.dexscreener.com/token-pairs/v1/ink/${tokenAddress}`, { headers });
    if (r.ok) {
      const arr = (await r.json()) as Array<{ priceUsd?: string; liquidity?: { usd?: number } }>;
      if (Array.isArray(arr)) {
        const pairs = arr.filter((p) => p.priceUsd && Number(p.priceUsd) > 0);
        if (pairs.length) {
          pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
          const n = Number(pairs[0].priceUsd);
          if (Number.isFinite(n) && n > 0) px = n;
        }
      }
    }
  } catch {
    // try next source
  }

  // 2) DexScreener latest/dex/tokens
  if (px === null) {
    try {
      const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`, { headers });
      if (r.ok) {
        const d = (await r.json()) as { pairs?: Array<{ priceUsd?: string; liquidity?: { usd?: number } }> };
        const pairs = (d.pairs || []).filter((p) => p.priceUsd && Number(p.priceUsd) > 0);
        if (pairs.length) {
          pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
          const n = Number(pairs[0].priceUsd);
          if (Number.isFinite(n) && n > 0) px = n;
        }
      }
    } catch {
      // try next source
    }
  }

  // 3) GeckoTerminal Ink token price
  if (px === null) {
    try {
      const r = await fetch(`https://api.geckoterminal.com/api/v2/networks/ink/tokens/${addrLower}`, { headers });
      if (r.ok) {
        const d = (await r.json()) as { data?: { attributes?: { price_usd?: string } } };
        const n = Number(d.data?.attributes?.price_usd);
        if (Number.isFinite(n) && n > 0) px = n;
      }
    } catch {
      // fall through to stale cache
    }
  }

  if (px !== null) {
    try {
      await Promise.all([
        env.INKFLOW_KV.put(freshKey, String(px), { expirationTtl: 60 }),
        env.INKFLOW_KV.put(staleKey, String(px), { expirationTtl: 86_400 }),
      ]);
    } catch {
      // ignore cache write error
    }
    return px;
  }

  try {
    const stale = await env.INKFLOW_KV.get(staleKey);
    if (stale) {
      const n = Number(stale);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    // ignore
  }
  return null;
}

    // --- /api/credits ---
    if (path === "/api/credits") {
      if (request.method === "GET") {
        const w = url.searchParams.get("wallet") || currentUser?.wallet_address;
        const inkfPriceUsd = await fetchInkfPriceUsd(env, BRAND.tokenAddress);
        if (!w) {
          return jsonRes({
            position: null,
            token_address: BRAND.tokenAddress,
            token_status: BRAND.tokenStatus,
            inkf_price_usd: inkfPriceUsd,
          });
        }
        const pos = state.mining.find((m) => m.wallet_address.toLowerCase() === w.toLowerCase());
        const [onchainEth, onchainInkf] = /^0x[a-fA-F0-9]{40}$/.test(w)
          ? await Promise.all([
              fetchInkNativeBalanceEth(w),
              fetchInkErc20Balance(w, BRAND.tokenAddress, 18),
            ])
          : [null, null];
        const onchainInkfUsd =
          onchainInkf !== null && inkfPriceUsd !== null
            ? Number((onchainInkf * inkfPriceUsd).toFixed(2))
            : null;
        if (!pos) {
          return jsonRes({
            position: null,
            token_address: BRAND.tokenAddress,
            token_status: BRAND.tokenStatus,
            onchain_ink_eth: onchainEth,
            onchain_inkf: onchainInkf,
            inkf_price_usd: inkfPriceUsd,
            onchain_inkf_usd: onchainInkfUsd,
          });
        }
        return jsonRes({
          token_address: BRAND.tokenAddress,
          token_status: BRAND.tokenStatus,
          onchain_ink_eth: onchainEth,
          onchain_inkf: onchainInkf,
          inkf_price_usd: inkfPriceUsd,
          onchain_inkf_usd: onchainInkfUsd,
          position: {
            ...pos,
            accrued_usd: computeAccrued(pos),
            rate_per_sec: pos.token_balance_usd >= BRAND.miningMinHoldUsd ? pos.token_balance_usd / 604_800 : 0,
            weekly_rate_usd: pos.token_balance_usd >= BRAND.miningMinHoldUsd ? pos.token_balance_usd : 0,
            max_unclaimed_usd: BRAND.miningMaxUnclaimedUsd,
          },
        });
      }
      if (request.method === "POST") {
        const { action, wallet } = (await request.json()) as { action?: string; wallet?: string };
        const w = String(wallet || currentUser?.wallet_address || "").trim();
        if (!/^0x[a-fA-F0-9]{40}$/.test(w)) return jsonRes({ error: "Invalid EVM wallet" }, 400);
        let pos = state.mining.find((m) => m.wallet_address.toLowerCase() === w.toLowerCase());
        if (action === "sync") {
          const [onchainInkf, inkfPriceUsd] = await Promise.all([
            fetchInkErc20Balance(w, BRAND.tokenAddress, 18),
            fetchInkfPriceUsd(env, BRAND.tokenAddress),
          ]);
          if (onchainInkf === null || inkfPriceUsd === null) {
            return jsonRes({ error: "Could not read live $INKF balance or price on Ink. Please retry." }, 502);
          }
          const bal = Number((onchainInkf * inkfPriceUsd).toFixed(2));
          if (!pos) {
            pos = {
              wallet_address: w,
              user_id: currentUser?.id || null,
              token_balance_usd: bal,
              accrued_usd: 0,
              total_claimed_usd: 0,
              last_updated_at: Date.now(),
              created_at: Date.now(),
            };
            state.mining.push(pos);
          } else {
            pos.accrued_usd = computeAccrued(pos);
            pos.token_balance_usd = bal;
            if (currentUser?.id && !pos.user_id) pos.user_id = currentUser.id;
            pos.last_updated_at = Date.now();
          }
          await saveState(env, state);
          return jsonRes({
            ok: true,
            onchain_inkf: onchainInkf,
            inkf_price_usd: inkfPriceUsd,
            onchain_inkf_usd: bal,
            position: {
              ...pos,
              accrued_usd: computeAccrued(pos),
              rate_per_sec: pos.token_balance_usd >= BRAND.miningMinHoldUsd ? pos.token_balance_usd / 604_800 : 0,
              weekly_rate_usd: pos.token_balance_usd >= BRAND.miningMinHoldUsd ? pos.token_balance_usd : 0,
              max_unclaimed_usd: BRAND.miningMaxUnclaimedUsd,
            },
          });
        }
        if (action === "claim") {
          if (!currentUser || !currentUser.wallet_address || currentUser.wallet_address.toLowerCase() !== w.toLowerCase()) {
            return jsonRes({ error: "Sign in with this exact wallet to claim mined $INKF credits." }, 401);
          }
          if (!pos) return jsonRes({ error: "No active mining position. Sync your on-chain $INKF balance first." }, 404);
          const [onchainInkf, inkfPriceUsd] = await Promise.all([
            fetchInkErc20Balance(w, BRAND.tokenAddress, 18),
            fetchInkfPriceUsd(env, BRAND.tokenAddress),
          ]);
          if (onchainInkf !== null && inkfPriceUsd !== null) {
            pos.accrued_usd = computeAccrued(pos);
            pos.token_balance_usd = Number((onchainInkf * inkfPriceUsd).toFixed(2));
            pos.last_updated_at = Date.now();
          }
          if (pos.token_balance_usd < BRAND.miningMinHoldUsd) {
            return jsonRes(
              { error: `Hold at least $${BRAND.miningMinHoldUsd} of $INKF on Ink to claim (current: $${pos.token_balance_usd.toFixed(2)}).` },
              400
            );
          }
          const amt = computeAccrued(pos);
          if (amt < 0.01) return jsonRes({ error: "Nothing to claim yet (min $0.01 accrued)." }, 400);
          pos.accrued_usd = 0;
          pos.total_claimed_usd = Number((pos.total_claimed_usd + amt).toFixed(4));
          pos.last_updated_at = Date.now();
          const existingKey = state.api_keys.find((k) => k.user_id === currentUser.id && k.status === "active");
          let keyVal = "";
          if (existingKey) {
            existingKey.budget_usd = Number((existingKey.budget_usd + amt).toFixed(4));
            keyVal = existingKey.key_value;
          } else {
            const { full, prefix } = genKey();
            keyVal = full;
            state.api_keys.unshift({
              id: genId("key"),
              user_id: currentUser.id,
              key_value: full,
              key_prefix: prefix,
              name: `Mined $INKF Credits (${w.slice(0, 6)}...${w.slice(-4)})`,
              plan_id: "mined-credits",
              tier: "both",
              budget_usd: amt,
              consumed_usd: 0,
              window_5h_limit_usd: 25,
              window_7d_limit_usd: 100,
              status: "active",
              expires_at: null,
              created_at: Date.now(),
            });
          }
          await saveState(env, state);
          return jsonRes({ ok: true, claimed_usd: amt, api_key: keyVal });
        }
      }
    }

    // --- /api/market ---
    if (path === "/api/market") {
      if (request.method === "GET") {
        return jsonRes({ listings: state.market });
      }
      if (request.method === "POST") {
        if (!currentUser) return jsonRes({ error: "Sign in to list credits" }, 401);
        const { faceValueUsd, askPriceUsdc, sellerWallet, sourceApiKeyId } = (await request.json()) as {
          faceValueUsd?: number;
          askPriceUsdc?: number;
          sellerWallet?: string;
          sourceApiKeyId?: string;
        };
        const face = Number(faceValueUsd);
        const ask = Number(askPriceUsdc);
        const w = String(sellerWallet || currentUser.wallet_address || "").trim();
        if (!face || face < 5 || !ask || ask <= 0 || ask >= face || !/^0x[a-fA-F0-9]{40}$/.test(w)) {
          return jsonRes({ error: "Invalid listing parameters" }, 400);
        }
        const sourceKey = state.api_keys.find(
          (k) =>
            k.user_id === currentUser.id &&
            k.status === "active" &&
            (sourceApiKeyId ? k.id === sourceApiKeyId : k.budget_usd - k.consumed_usd >= face)
        );
        if (!sourceKey) {
          return jsonRes(
            { error: "An active Inkflow API key with sufficient remaining credit balance is required to escrow a listing." },
            400
          );
        }
        const remaining = Number((sourceKey.budget_usd - sourceKey.consumed_usd).toFixed(4));
        if (remaining < face) {
          return jsonRes(
            { error: `Selected API key only has $${remaining.toFixed(2)} remaining (need $${face.toFixed(2)} to escrow).` },
            400
          );
        }
        sourceKey.budget_usd = Number((sourceKey.budget_usd - face).toFixed(4));
        const id = genId("mkt");
        state.market.unshift({
          id,
          seller_user_id: currentUser.id,
          seller_wallet: w,
          source_api_key_id: sourceKey.id,
          face_value_usd: face,
          ask_price_usdc: ask,
          discount_pct: Math.round(((face - ask) / face) * 100),
          tier: sourceKey.tier || "both",
          status: "open",
          buyer_user_id: null,
          buyer_wallet: null,
          tx_hash: null,
          created_at: Date.now(),
          sold_at: null,
        });
        await saveState(env, state);
        return jsonRes({ ok: true, id, escrowed_from_key: sourceKey.key_prefix });
      }
    }

    const marketDeleteMatch = path.match(/^\/api\/market\/([^/]+)$/);
    if (marketDeleteMatch && request.method === "DELETE") {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      const idx = state.market.findIndex((m) => m.id === marketDeleteMatch[1] && m.seller_user_id === currentUser.id);
      if (idx === -1) return jsonRes({ error: "Listing not found" }, 404);
      const listing = state.market[idx];
      if (listing.status !== "open") return jsonRes({ error: "Only open listings can be cancelled" }, 409);
      if (listing.source_api_key_id) {
        const src = state.api_keys.find((k) => k.id === listing.source_api_key_id);
        if (src) src.budget_usd = Number((src.budget_usd + listing.face_value_usd).toFixed(4));
      }
      state.market.splice(idx, 1);
      await saveState(env, state);
      return jsonRes({ ok: true, refunded_usd: listing.face_value_usd });
    }

    const marketBuyMatch = path.match(/^\/api\/market\/([^/]+)\/buy$/);
    if (marketBuyMatch && request.method === "POST") {
      const listing = state.market.find((m) => m.id === marketBuyMatch[1]);
      if (!listing) return jsonRes({ error: "Listing not found" }, 404);
      if (listing.status !== "open") return jsonRes({ error: "Already sold" }, 409);

      const body = (await request.json().catch(() => ({}))) as {
        txHash?: string;
        chain?: string;
        buyerWallet?: string;
      };
      const txHash = (body.txHash || "").trim();
      if (!txHash) {
        return jsonRes(
          { error: `Send ${listing.ask_price_usdc} USDC to ${listing.seller_wallet} on Ink/Base/Ethereum and submit the transaction hash.` },
          400
        );
      }
      const alreadyUsed =
        state.orders.some((o) => o.tx_hash && o.tx_hash.toLowerCase() === txHash.toLowerCase()) ||
        state.market.some((m) => m.tx_hash && m.tx_hash.toLowerCase() === txHash.toLowerCase());
      if (alreadyUsed) {
        return jsonRes({ error: "This transaction hash has already been used." }, 409);
      }

      const check = await verifyEvmPayment(body.chain, txHash, "USDC", listing.ask_price_usdc, listing.seller_wallet);
      if (!check.ok) {
        return jsonRes({ error: check.error || "On-chain USDC payment verification failed." }, 400);
      }

      const { full, prefix } = genKey();
      const newKey: ApiKeyRec = {
        id: genId("key"),
        user_id: currentUser?.id || null,
        key_value: full,
        key_prefix: prefix,
        name: `Market Credits ($${listing.face_value_usd})`,
        plan_id: "market-purchase",
        tier: listing.tier,
        budget_usd: listing.face_value_usd,
        consumed_usd: 0,
        window_5h_limit_usd: Math.max(15, Number((listing.face_value_usd * 0.2).toFixed(2))),
        window_7d_limit_usd: Math.max(60, Number((listing.face_value_usd * 0.6).toFixed(2))),
        status: "active",
        expires_at: null,
        created_at: Date.now(),
      };
      const buyRes = await dbRpc<{ ok?: boolean; error?: string }>(env, "/buy-market", "POST", {
        listingId: listing.id,
        buyerUserId: currentUser?.id || null,
        buyerWallet: body.buyerWallet || currentUser?.wallet_address || "",
        txHash,
        newKey,
      });
      if (buyRes.status !== 200) {
        return jsonRes({ error: buyRes.data.error || "Could not complete purchase" }, buyRes.status);
      }
      return jsonRes({
        ok: true,
        tx_hash: txHash,
        verified_chain: check.chain,
        explorer_url: check.explorerUrl,
        issued_api_key: full,
        face_value_usd: listing.face_value_usd,
      });
    }

    // --- /api/seller ---
    if (path === "/api/seller") {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      if (request.method === "GET") {
        return jsonRes({
          balance_usd: Number(currentUser.seller_balance_usd.toFixed(4)),
          wallet_address: currentUser.wallet_address,
          accounts: state.sellers.filter((s) => s.user_id === currentUser.id).map(({ credential_secret: _, ...rest }) => rest),
          payouts: state.payouts.filter((p) => p.user_id === currentUser.id && p.kind === "seller"),
        });
      }
      if (request.method === "POST") {
        const { provider, label, credential } = (await request.json()) as { provider?: string; label?: string; credential?: string };
        const p = String(provider || "").toLowerCase();
        const sec = String(credential || "").trim();
        if (!["anthropic", "openai", "openrouter", "gemini"].includes(p) || sec.length < 8) {
          return jsonRes({ error: "Valid provider and API key required" }, 400);
        }
        const check = await verifySellerCredential(p, sec);
        if (!check.ok) {
          return jsonRes({ error: check.error || "Upstream API key verification failed" }, 400);
        }
        const id = genId("sel");
        state.sellers.unshift({
          id,
          user_id: currentUser.id,
          provider: p,
          label: String(label || `${p.toUpperCase()} Account`).trim(),
          credential_hint: `${sec.slice(0, 6)}...${sec.slice(-4)}`,
          credential_secret: sec,
          status: "serving",
          requests_served: 0,
          earned_usd: 0,
          last_health_check: Date.now(),
          created_at: Date.now(),
        });
        await saveState(env, state);
        return jsonRes({ ok: true, id, verified: true });
      }
    }

    if (path === "/api/seller/payout" && request.method === "POST") {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      const { walletAddress } = (await request.json().catch(() => ({}))) as { walletAddress?: string };
      const w = String(walletAddress || currentUser.wallet_address || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(w)) return jsonRes({ error: "Valid EVM wallet required" }, 400);
      const payoutId = genId("pay");
      const payRes = await dbRpc<{ ok?: boolean; error?: string; payout?: PayoutRec }>(env, "/queue-payout", "POST", {
        payoutId,
        userId: currentUser.id,
        kind: "seller",
        walletAddress: w,
        minAmount: 1,
      });
      if (payRes.status !== 200 || !payRes.data.payout) {
        return jsonRes({ error: payRes.data.error || "Minimum cashout is $1.00" }, payRes.status || 400);
      }
      const amount = Number(payRes.data.payout.amount_usd.toFixed(2));
      let emailSent = false;
      if (currentUser.email) {
        const em = await sendResendEmail(
          env,
          currentUser.email,
          `Inkflow Seller Payout Queued ($${amount} USDC)`,
          `<p>Your seller payout request <strong>${payoutId}</strong> for <strong>$${amount} USDC</strong> to <code>${w}</code> has been queued for Ink treasury settlement (usually within 24 hours).</p>`
        );
        emailSent = em.sent;
      }
      return jsonRes({ ok: true, id: payoutId, amount_usd: amount, status: "queued", tx_hash: null, email_sent: emailSent });
    }

    const sellerIdMatch = path.match(/^\/api\/seller\/([^/]+)$/);
    if (sellerIdMatch) {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      const idx = state.sellers.findIndex((s) => s.id === sellerIdMatch[1] && s.user_id === currentUser.id);
      if (idx === -1) return jsonRes({ error: "Not found" }, 404);
      if (request.method === "PATCH") {
        const { status } = (await request.json()) as { status?: string };
        if (status && ["serving", "paused"].includes(status)) state.sellers[idx].status = status;
        state.sellers[idx].last_health_check = Date.now();
        await saveState(env, state);
        return jsonRes({ ok: true });
      }
      if (request.method === "DELETE") {
        state.sellers.splice(idx, 1);
        await saveState(env, state);
        return jsonRes({ ok: true });
      }
    }

    // --- /api/affiliates ---
    if (path === "/api/affiliates") {
      if (!currentUser) return jsonRes({ error: "Unauthorized" }, 401);
      if (request.method === "GET") {
        return jsonRes({
          referral_code: currentUser.referral_code,
          wallet_address: currentUser.wallet_address,
          balance_usd: Number(currentUser.affiliate_balance_usd.toFixed(2)),
          referred_users: state.users.filter((u) => u.referred_by === currentUser.referral_code).length,
          orders: state.orders.filter((o) => o.referred_by === currentUser.referral_code),
          payouts: state.payouts.filter((p) => p.user_id === currentUser.id && p.kind === "affiliate"),
        });
      }
      if (request.method === "POST") {
        const { walletAddress } = (await request.json().catch(() => ({}))) as { walletAddress?: string };
        const w = String(walletAddress || currentUser.wallet_address || "").trim();
        if (!/^0x[a-fA-F0-9]{40}$/.test(w)) return jsonRes({ error: "Valid EVM wallet required" }, 400);
        const payoutId = genId("pay");
        const payRes = await dbRpc<{ ok?: boolean; error?: string; payout?: PayoutRec }>(env, "/queue-payout", "POST", {
          payoutId,
          userId: currentUser.id,
          kind: "affiliate",
          walletAddress: w,
          minAmount: 1,
        });
        if (payRes.status !== 200 || !payRes.data.payout) {
          return jsonRes({ error: payRes.data.error || "Minimum payout is $1.00" }, payRes.status || 400);
        }
        const amount = Number(payRes.data.payout.amount_usd.toFixed(2));
        let emailSent = false;
        if (currentUser.email) {
          const em = await sendResendEmail(
            env,
            currentUser.email,
            `Inkflow Affiliate Payout Queued ($${amount} USDC)`,
            `<p>Your affiliate payout request <strong>${payoutId}</strong> for <strong>$${amount} USDC</strong> to <code>${w}</code> has been queued for Ink treasury settlement (usually within 24 hours).</p>`
          );
          emailSent = em.sent;
        }
        return jsonRes({ ok: true, id: payoutId, amount_usd: amount, status: "queued", tx_hash: null, email_sent: emailSent });
      }
    }

    // --- /api/admin/* (Treasury Wallet or ADMIN_SECRET gated) ---
    if (path.startsWith("/api/admin")) {
      const treasuryLower = getTreasuryEvm(env).toLowerCase();
      const walletMatch = Boolean(currentUser?.wallet_address && currentUser.wallet_address.toLowerCase() === treasuryLower);
      const tokenHeader = (request.headers.get("x-admin-token") || "").trim();
      const secretMatch = Boolean(env.ADMIN_SECRET && tokenHeader && tokenHeader === env.ADMIN_SECRET.trim());
      if (!walletMatch && !secretMatch) {
        return jsonRes({ error: "Admin access required. Connect the treasury wallet or provide admin token." }, 403);
      }

      if (path === "/api/admin/overview" && request.method === "GET") {
        const paidOrders = state.orders.filter((o) => o.status === "paid");
        const revenueUsd = Number(paidOrders.reduce((acc, o) => acc + o.amount_usd, 0).toFixed(2));
        const pendingOrders = state.orders.filter((o) => o.status === "pending").length;
        const totalApiSpendUsd = Number(state.api_keys.reduce((acc, k) => acc + k.consumed_usd, 0).toFixed(4));
        const queuedPayouts = state.payouts.filter((p) => p.status === "queued");
        const queuedPayoutsUsd = Number(queuedPayouts.reduce((acc, p) => acc + p.amount_usd, 0).toFixed(2));
        return jsonRes({
          treasury: getTreasuryEvm(env),
          stats: {
            revenue_usd: revenueUsd,
            paid_orders: paidOrders.length,
            pending_orders: pendingOrders,
            total_users: state.users.length,
            active_keys: state.api_keys.filter((k) => k.status === "active").length,
            total_keys: state.api_keys.length,
            total_api_spend_usd: totalApiSpendUsd,
            total_requests: state.usage_logs.length,
            queued_payouts_count: queuedPayouts.length,
            queued_payouts_usd: queuedPayoutsUsd,
            open_market_listings: state.market.filter((m) => m.status === "open").length,
            active_sellers: state.sellers.filter((s) => s.status === "serving").length,
          },
          orders: state.orders.slice(0, 100),
          payouts: state.payouts.slice(0, 100),
          api_keys: state.api_keys.slice(0, 100).map((k) => ({
            id: k.id,
            user_id: k.user_id,
            key_prefix: k.key_prefix,
            name: k.name,
            plan_id: k.plan_id,
            tier: k.tier,
            budget_usd: k.budget_usd,
            consumed_usd: k.consumed_usd,
            status: k.status,
            expires_at: k.expires_at,
            created_at: k.created_at,
          })),
          users: state.users.slice(0, 100).map((u) => ({
            id: u.id,
            email: u.email,
            wallet_address: u.wallet_address,
            referral_code: u.referral_code,
            referred_by: u.referred_by,
            affiliate_balance_usd: u.affiliate_balance_usd,
            seller_balance_usd: u.seller_balance_usd,
            created_at: u.created_at,
          })),
        });
      }

      const adminPayoutMatch = path.match(/^\/api\/admin\/payouts\/([^/]+)$/);
      if (adminPayoutMatch && request.method === "POST") {
        const { action, txHash } = (await request.json().catch(() => ({}))) as {
          action?: "paid" | "rejected";
          txHash?: string;
        };
        if (action !== "paid" && action !== "rejected") {
          return jsonRes({ error: "Action must be 'paid' or 'rejected'" }, 400);
        }
        const cleanTx = (txHash || "").trim() || null;
        if (action === "paid" && cleanTx && !/^0x[a-fA-F0-9]{64}$/.test(cleanTx)) {
          return jsonRes({ error: "Invalid EVM transaction hash (expected 0x + 64 hex chars)" }, 400);
        }
        const res = await dbRpc<{ ok?: boolean; error?: string; payout?: PayoutRec; user_email?: string | null }>(
          env,
          "/resolve-payout",
          "POST",
          { payoutId: adminPayoutMatch[1], action, txHash: cleanTx }
        );
        if (res.status !== 200 || !res.data.payout) {
          return jsonRes({ error: res.data.error || "Could not update payout" }, res.status || 400);
        }
        let emailSent = false;
        if (res.data.user_email) {
          const p = res.data.payout;
          const subj =
            action === "paid"
              ? `Inkflow Payout Sent ($${p.amount_usd.toFixed(2)} USDC)`
              : `Inkflow Payout Returned ($${p.amount_usd.toFixed(2)} USDC)`;
          const bodyHtml =
            action === "paid"
              ? `<p>Your ${p.kind} payout <strong>${p.id}</strong> for <strong>$${p.amount_usd.toFixed(2)} USDC</strong> has been sent to <code>${p.wallet_address}</code>.${cleanTx ? `<br/>Tx: <code>${cleanTx}</code>` : ""}</p>`
              : `<p>Your ${p.kind} payout request <strong>${p.id}</strong> ($${p.amount_usd.toFixed(2)}) was returned and refunded to your Inkflow account balance.</p>`;
          const em = await sendResendEmail(env, res.data.user_email, subj, bodyHtml);
          emailSent = em.sent;
        }
        return jsonRes({ ok: true, payout: res.data.payout, email_sent: emailSent });
      }

      if (path === "/api/admin/reset" && request.method === "POST") {
        await dbRpc(env, "/reset-data", "POST", { keepWallet: getTreasuryEvm(env) });
        return jsonRes({ ok: true, reset: true });
      }

      const adminKeyMatch = path.match(/^\/api\/admin\/keys\/([^/]+)$/);
      if (adminKeyMatch && request.method === "PATCH") {
        const { status } = (await request.json().catch(() => ({}))) as { status?: string };
        if (status !== "active" && status !== "suspended") {
          return jsonRes({ error: "Status must be 'active' or 'suspended'" }, 400);
        }
        const res = await dbRpc<{ ok?: boolean; error?: string }>(env, "/set-key-status", "POST", {
          keyId: adminKeyMatch[1],
          status,
        });
        if (res.status !== 200) {
          return jsonRes({ error: res.data.error || "Key update failed" }, res.status || 400);
        }
        return jsonRes({ ok: true, status });
      }
    }

    return jsonRes({ error: "Not found" }, 404);
  },
};
