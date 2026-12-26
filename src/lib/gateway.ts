import { getDb, generateId } from "./db";
import { estimateCostUsd, findModel } from "./models";
import { BRAND } from "./brand";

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

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function extractApiKey(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const xKey = req.headers.get("x-api-key");
  if (xKey) return xKey.trim();
  return null;
}

export function authenticateApiKey(
  keyValue: string | null
): { ok: true; key: ApiKeyRow } | { ok: false; status: number; error: string } {
  if (!keyValue) {
    return { ok: false, status: 401, error: "Missing API key (use Authorization: Bearer sk-... or x-api-key)" };
  }
  const db = getDb();
  const key = db
    .prepare(`SELECT * FROM api_keys WHERE key_value = ?`)
    .get(keyValue) as ApiKeyRow | undefined;

  if (!key) {
    return { ok: false, status: 401, error: "Invalid API key" };
  }
  if (key.status !== "active") {
    return { ok: false, status: 403, error: `API key is ${key.status}` };
  }
  if (key.expires_at && key.expires_at < Date.now()) {
    return { ok: false, status: 403, error: "API key has expired" };
  }
  if (key.consumed_usd >= key.budget_usd) {
    return { ok: false, status: 402, error: "API key budget exhausted. Top up or claim mined credits." };
  }

  // Check rolling windows
  const usage = getKeyUsageSummary(key);
  if (usage.window_5h.used_usd >= usage.window_5h.limit_usd) {
    return { ok: false, status: 429, error: "5-hour rolling usage limit reached" };
  }
  if (usage.window_7d.used_usd >= usage.window_7d.limit_usd) {
    return { ok: false, status: 429, error: "7-day rolling usage limit reached" };
  }

  return { ok: true, key };
}

export function getKeyUsageSummary(key: ApiKeyRow) {
  const db = getDb();
  const now = Date.now();
  const since5h = now - 5 * 3600_000;
  const since7d = now - 7 * 86400_000;

  const w5 = db
    .prepare(
      `SELECT COALESCE(SUM(cost_usd), 0) as total, COUNT(*) as reqs FROM usage_logs WHERE api_key_id = ? AND created_at >= ?`
    )
    .get(key.id, since5h) as { total: number; reqs: number };

  const w7 = db
    .prepare(
      `SELECT COALESCE(SUM(cost_usd), 0) as total, COUNT(*) as reqs FROM usage_logs WHERE api_key_id = ? AND created_at >= ?`
    )
    .get(key.id, since7d) as { total: number; reqs: number };

  const totals = db
    .prepare(
      `SELECT COUNT(*) as reqs, COALESCE(SUM(input_tokens), 0) as in_tok, COALESCE(SUM(output_tokens), 0) as out_tok FROM usage_logs WHERE api_key_id = ?`
    )
    .get(key.id) as { reqs: number; in_tok: number; out_tok: number };

  const recentLogs = db
    .prepare(
      `SELECT id, model, protocol, input_tokens, output_tokens, cost_usd, latency_ms, status_code, created_at
       FROM usage_logs WHERE api_key_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .all(key.id);

  const remainingUsd = Math.max(0, Number((key.budget_usd - key.consumed_usd).toFixed(4)));
  const remainingPct =
    key.budget_usd > 0
      ? Math.max(0, Math.min(100, Math.round((remainingUsd / key.budget_usd) * 100)))
      : 0;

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
      used_usd: Number(w5.total.toFixed(4)),
      limit_usd: key.window_5h_limit_usd,
      remaining_pct: Math.max(
        0,
        Math.min(100, Math.round(((key.window_5h_limit_usd - w5.total) / Math.max(0.01, key.window_5h_limit_usd)) * 100))
      ),
      requests: w5.reqs,
    },
    window_7d: {
      used_usd: Number(w7.total.toFixed(4)),
      limit_usd: key.window_7d_limit_usd,
      remaining_pct: Math.max(
        0,
        Math.min(100, Math.round(((key.window_7d_limit_usd - w7.total) / Math.max(0.01, key.window_7d_limit_usd)) * 100))
      ),
      requests: w7.reqs,
    },
    total_requests: totals.reqs,
    total_input_tokens: totals.in_tok,
    total_output_tokens: totals.out_tok,
    recent_logs: recentLogs,
  };
}

interface UpstreamResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  sellerAccountId: string | null;
  upstreamSource: string;
}

export async function runUpstreamInference(params: {
  model: string;
  messages: ChatMessage[];
  system?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<UpstreamResult> {
  const modelInfo = findModel(params.model);
  const maxTokens = Math.min(params.maxTokens || 1024, 4096);
  const db = getDb();

  // Check if a seller account is serving for this provider
  const sellerAcc = db
    .prepare(
      `SELECT id, user_id, provider, credential_secret FROM seller_accounts
       WHERE provider = ? AND status = 'serving'
       ORDER BY requests_served ASC LIMIT 1`
    )
    .get(modelInfo.provider) as
    | { id: string; user_id: string; provider: string; credential_secret: string }
    | undefined;

  const anthropicKey =
    (sellerAcc?.provider === "anthropic" ? sellerAcc.credential_secret : null) ||
    process.env.ANTHROPIC_API_KEY ||
    null;
  const openaiKey =
    (sellerAcc?.provider === "openai" ? sellerAcc.credential_secret : null) ||
    process.env.OPENAI_API_KEY ||
    null;

  // 1. OpenAI upstream if requested & key present
  if (modelInfo.provider === "openai" && openaiKey && openaiKey.startsWith("sk-")) {
    try {
      const apiMessages = params.system
        ? [{ role: "system", content: params.system }, ...params.messages]
        : params.messages;
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: modelInfo.id,
          messages: apiMessages,
          max_tokens: maxTokens,
          temperature: params.temperature ?? 0.7,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || "";
        return {
          text,
          inputTokens: data.usage?.prompt_tokens || Math.ceil(JSON.stringify(apiMessages).length / 4),
          outputTokens: data.usage?.completion_tokens || Math.ceil(text.length / 4),
          sellerAccountId: sellerAcc?.provider === "openai" ? sellerAcc.id : null,
          upstreamSource: sellerAcc?.provider === "openai" ? "seller_pool:openai" : "upstream:openai",
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Anthropic upstream (primary for Claude, and clean fallback when ANTHROPIC_API_KEY is available)
  if (anthropicKey && anthropicKey.startsWith("sk-ant-")) {
    try {
      const anthropicModel =
        modelInfo.provider === "anthropic"
          ? modelInfo.id === "claude-sonnet-4-5"
            ? "claude-sonnet-4-20250514"
            : modelInfo.id === "claude-opus-4-1"
            ? "claude-opus-4-20250514"
            : modelInfo.id
          : "claude-3-5-haiku-20241022";

      const nonSystem = params.messages.filter((m) => m.role !== "system");
      const systemPrompt =
        params.system ||
        params.messages
          .filter((m) => m.role === "system")
          .map((m) => m.content)
          .join("\n") ||
        undefined;

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: anthropicModel,
          max_tokens: maxTokens,
          ...(systemPrompt ? { system: systemPrompt } : {}),
          messages: nonSystem.length
            ? nonSystem.map((m) => ({ role: m.role, content: m.content }))
            : [{ role: "user", content: "Hello" }],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const text =
          data.content
            ?.filter((c: { type: string }) => c.type === "text")
            .map((c: { text: string }) => c.text)
            .join("") || "";
        return {
          text,
          inputTokens: data.usage?.input_tokens || 120,
          outputTokens: data.usage?.output_tokens || Math.ceil(text.length / 4),
          sellerAccountId: sellerAcc?.provider === "anthropic" ? sellerAcc.id : null,
          upstreamSource: sellerAcc?.provider === "anthropic" ? "seller_pool:anthropic" : "upstream:anthropic",
        };
      }
    } catch {
      // fall through to local responder
    }
  }

  // 3. Deterministic fallback when no live provider key is configured for that provider
  const lastUser = [...params.messages].reverse().find((m) => m.role === "user")?.content || "";
  const inputTokens = Math.max(12, Math.ceil(JSON.stringify(params.messages).length / 4));
  const reply = `[${BRAND.name} Gateway · ${modelInfo.id}] Received your request (${inputTokens} input tokens). Live upstream key for ${modelInfo.provider} is not configured in .env yet — add ${modelInfo.provider.toUpperCase()}_API_KEY or connect a seller capacity account in /seller to route live inference.\n\nEcho summary: "${lastUser.slice(0, 180)}"`;
  return {
    text: reply,
    inputTokens,
    outputTokens: Math.ceil(reply.length / 4),
    sellerAccountId: sellerAcc ? sellerAcc.id : null,
    upstreamSource: "gateway:sandbox",
  };
}

export function recordUsage(params: {
  apiKeyId: string;
  model: string;
  protocol: "responses" | "chat" | "messages";
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  sellerAccountId: string | null;
}) {
  const db = getDb();
  const costUsd = estimateCostUsd(params.model, params.inputTokens, params.outputTokens);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO usage_logs (id, api_key_id, model, protocol, input_tokens, output_tokens, cost_usd, seller_account_id, latency_ms, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 200, ?)`
    ).run(
      generateId("log"),
      params.apiKeyId,
      params.model,
      params.protocol,
      params.inputTokens,
      params.outputTokens,
      costUsd,
      params.sellerAccountId,
      params.latencyMs,
      Date.now()
    );

    db.prepare(`UPDATE api_keys SET consumed_usd = consumed_usd + ? WHERE id = ?`).run(
      costUsd,
      params.apiKeyId
    );

    if (params.sellerAccountId) {
      const sellerShare = Number((costUsd * (BRAND.sellerSharePct / 100)).toFixed(6));
      const acc = db
        .prepare(`SELECT user_id FROM seller_accounts WHERE id = ?`)
        .get(params.sellerAccountId) as { user_id: string } | undefined;

      db.prepare(
        `UPDATE seller_accounts SET requests_served = requests_served + 1, earned_usd = earned_usd + ? WHERE id = ?`
      ).run(sellerShare, params.sellerAccountId);

      if (acc) {
        db.prepare(
          `UPDATE users SET seller_balance_usd = seller_balance_usd + ? WHERE id = ?`
        ).run(sellerShare, acc.user_id);
      }
    }
  });

  tx();
  return costUsd;
}
