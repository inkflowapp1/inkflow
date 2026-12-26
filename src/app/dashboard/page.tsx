"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Plus, Copy, Check, Trash2, Play, ArrowRight, Terminal, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

interface KeyItem {
  id: string;
  key_value: string;
  key_prefix: string;
  name: string;
  plan_id: string;
  tier: string;
  status: string;
  budget_usd: number;
  consumed_usd: number;
  remaining_usd: number;
  remaining_pct: number;
  total_requests: number;
}

export default function DashboardPage() {
  const { user, loadingUser, privyEnabled, openLogin } = useApp();
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [setupKeyId, setSetupKeyId] = useState<string | null>(null);
  const [setupTool, setSetupTool] = useState<"claude" | "codex" | "openai">("claude");
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [pingResult, setPingResult] = useState<string>("");
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  // Live /v1 Playground state
  const [pgKeyId, setPgKeyId] = useState<string>("");
  const [pgProtocol, setPgProtocol] = useState<"chat" | "messages" | "responses">("chat");
  const [pgModel, setPgModel] = useState("claude-sonnet-4-6");
  const [pgPrompt, setPgPrompt] = useState("Write a 2-line TypeScript function to validate an EVM 0x address.");
  const [pgStream, setPgStream] = useState(true);
  const [pgRunning, setPgRunning] = useState(false);
  const [pgOutput, setPgOutput] = useState("");
  const [pgMeta, setPgMeta] = useState("");

  const loadKeys = async () => {
    setLoading(true);
    const res = await fetch("/api/keys", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setKeys(data.keys || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (user) loadKeys();
    else setLoading(false);
  }, [user]);

  useEffect(() => {
    if (!pgKeyId && keys.length > 0) {
      const firstActive = keys.find((k) => k.status === "active");
      if (firstActive) setPgKeyId(firstActive.id);
    }
  }, [keys, pgKeyId]);

  const runPlayground = async () => {
    const selected = keys.find((k) => k.id === pgKeyId && k.status === "active");
    if (!selected || !pgPrompt.trim()) return;
    setPgRunning(true);
    setPgOutput("");
    setPgMeta("");
    const started = performance.now();
    try {
      const endpoint =
        pgProtocol === "chat"
          ? "/v1/chat/completions"
          : pgProtocol === "messages"
          ? "/v1/messages"
          : "/v1/responses";

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (pgProtocol === "messages") {
        headers["x-api-key"] = selected.key_value;
        headers["anthropic-version"] = "2023-06-01";
      } else {
        headers["Authorization"] = `Bearer ${selected.key_value}`;
      }

      const payload =
        pgProtocol === "responses"
          ? { model: pgModel, input: pgPrompt, stream: pgStream, max_output_tokens: 400 }
          : {
              model: pgModel,
              messages: [{ role: "user", content: pgPrompt }],
              stream: pgStream,
              max_tokens: 400,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let acc = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            const raw = t.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const j = JSON.parse(raw);
              const delta =
                j.choices?.[0]?.delta?.content ??
                j.delta?.text ??
                (j.type === "response.output_text.delta" ? j.delta : "");
              if (typeof delta === "string" && delta) {
                acc += delta;
                setPgOutput(acc);
              }
            } catch {
              // ignore non-json SSE line
            }
          }
        }
        setPgMeta(`200 OK · SSE · ${endpoint} · ${Math.round(performance.now() - started)}ms`);
        await loadKeys();
      } else {
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPgOutput(j.error?.message || JSON.stringify(j, null, 2));
          setPgMeta(`HTTP ${res.status} · ${endpoint} · ${Math.round(performance.now() - started)}ms`);
        } else {
          const text =
            j.choices?.[0]?.message?.content ||
            j.content?.[0]?.text ||
            j.output_text ||
            JSON.stringify(j, null, 2);
          setPgOutput(text);
          setPgMeta(`200 OK · JSON · ${endpoint} · ${Math.round(performance.now() - started)}ms`);
          await loadKeys();
        }
      }
    } catch (err) {
      setPgOutput(err instanceof Error ? err.message : "Request failed");
    } finally {
      setPgRunning(false);
    }
  };

  const createTrialKey = async () => {
    setMsg("");
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_trial" }),
    });
    const data = await res.json();
    if (!res.ok) setMsg(data.error || "Could not create trial key");
    else {
      setMsg("Created $5 starter trial key!");
      await loadKeys();
    }
  };

  const revokeKey = async (keyId: string) => {
    await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke", keyId }),
    });
    await loadKeys();
  };

  const testGateway = async (item: KeyItem) => {
    setPingingId(item.id);
    setPingResult("");
    try {
      const res = await fetch("/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${item.key_value}`,
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-5",
          messages: [{ role: "user", content: "Reply with just: Gateway operational!" }],
          max_tokens: 40,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPingResult(`Error ${res.status}: ${json.error?.message || "Failed"}`);
      } else {
        setPingResult(
          `200 OK · ${json.choices?.[0]?.message?.content} (tokens: ${json.usage?.total_tokens})`
        );
        await loadKeys();
      }
    } finally {
      setPingingId(null);
    }
  };

  if (loadingUser || loading) {
    return <div className="p-16 text-center text-sm text-[var(--fg-muted)]">Loading dashboard...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-semibold">Sign in to manage your API keys</h1>
        <p className="text-sm text-[var(--fg-muted)]">
          View balances, claim a $5 starter trial key, or connect your wallet to mine credits.
        </p>
        {privyEnabled ? (
          <button
            onClick={openLogin}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)] cursor-pointer"
          >
            Sign in with Privy <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)]"
          >
            Sign in <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[var(--fg-muted)]">( Dashboard )</p>
          <h1 className="text-3xl font-semibold tracking-tight">Your API Keys</h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Signed in as{" "}
            <span className="font-mono text-[var(--fg)]">
              {user.email || user.wallet_address}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={createTrialKey}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Claim $5 Trial Key
          </button>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)]"
          >
            Buy Plan
          </Link>
          <Link
            href="/credits"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
          >
            Mine Credits
          </Link>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {pingResult && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 font-mono text-xs">
          <strong>Live /v1/chat/completions test:</strong> {pingResult}
        </div>
      )}

      {keys.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] p-12 text-center space-y-3">
          <KeyRound className="h-8 w-8 mx-auto text-[var(--fg-muted)]" />
          <h2 className="text-lg font-semibold">No API keys yet</h2>
          <p className="text-sm text-[var(--fg-muted)] max-w-md mx-auto">
            Claim a free $5 trial key, mine credits on /credits, or buy a crypto plan to generate your first sk-... key.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {keys.map((k) => (
            <div
              key={k.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">{k.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        k.status === "active"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-red-500/15 text-red-600"
                      }`}
                    >
                      {k.status}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-[var(--fg-muted)] mt-0.5 break-all">
                    {k.key_value}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(k.key_value);
                      setCopiedId(k.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {copiedId === k.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === k.id ? "Copied" : "Copy"}
                  </button>

                  {k.status === "active" && (
                    <button
                      onClick={() => setSetupKeyId(setupKeyId === k.id ? null : k.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      Setup
                    </button>
                  )}

                  {k.status === "active" && (
                    <button
                      onClick={() => testGateway(k)}
                      disabled={pingingId === k.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs text-[var(--accent-fg)] cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                      {pingingId === k.id ? "Testing..." : "Test /v1"}
                    </button>
                  )}

                  {k.status === "active" && (
                    <button
                      onClick={() => revokeKey(k.id)}
                      className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-red-500 cursor-pointer"
                      title="Revoke key"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] font-mono">
                  <span>
                    ${k.remaining_usd.toFixed(2)} remaining / ${k.budget_usd.toFixed(2)} budget ({k.remaining_pct}%)
                  </span>
                  <span>{k.total_requests} requests</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${k.remaining_pct}%` }}
                  />
                </div>
              </div>

              {setupKeyId === k.id && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(["claude", "codex", "openai"] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setSetupTool(t)}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[11px] uppercase cursor-pointer ${
                            setupTool === t
                              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                              : "border border-[var(--border)] text-[var(--fg-muted)]"
                          }`}
                        >
                          {t === "claude" ? "Claude Code" : t === "codex" ? "Codex" : "OpenAI SDK"}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        const code =
                          setupTool === "claude"
                            ? `export ANTHROPIC_BASE_URL="${BRAND.apiBaseUrl}"\nexport ANTHROPIC_AUTH_TOKEN="${k.key_value}"\nclaude`
                            : setupTool === "codex"
                            ? `model = "gpt-5.4"\nmodel_provider = "inkflow"\n\n[model_providers.inkflow]\nbase_url = "${BRAND.apiBaseUrl}/v1"\nenv_key = "INKFLOW_API_KEY"\nwire_api = "responses"\n\n# export INKFLOW_API_KEY="${k.key_value}"`
                            : `import OpenAI from "openai";\nconst client = new OpenAI({\n  baseURL: "${BRAND.apiBaseUrl}/v1",\n  apiKey: "${k.key_value}",\n});`;
                        navigator.clipboard.writeText(code);
                        setCopiedSnippet(true);
                        setTimeout(() => setCopiedSnippet(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      {copiedSnippet ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copiedSnippet ? "Copied" : "Copy snippet"}
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 font-mono text-[11px] leading-relaxed">
                    {setupTool === "claude"
                      ? `export ANTHROPIC_BASE_URL="${BRAND.apiBaseUrl}"\nexport ANTHROPIC_AUTH_TOKEN="${k.key_value}"\nclaude`
                      : setupTool === "codex"
                      ? `model = "gpt-5.4"\nmodel_provider = "inkflow"\n\n[model_providers.inkflow]\nbase_url = "${BRAND.apiBaseUrl}/v1"\nenv_key = "INKFLOW_API_KEY"\nwire_api = "responses"\n\n# export INKFLOW_API_KEY="${k.key_value}"`
                      : `import OpenAI from "openai";\nconst client = new OpenAI({\n  baseURL: "${BRAND.apiBaseUrl}/v1",\n  apiKey: "${k.key_value}",\n});`}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {keys.some((k) => k.status === "active") && (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--brand-violet)]">
                Live Gateway Tester
              </p>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--brand-violet)]" />
                Interactive /v1 Playground
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--fg-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={pgStream}
                onChange={(e) => setPgStream(e.target.checked)}
                className="rounded"
              />
              Stream SSE
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={pgKeyId}
              onChange={(e) => setPgKeyId(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono outline-none"
            >
              {keys
                .filter((k) => k.status === "active")
                .map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.key_prefix}...)
                  </option>
                ))}
            </select>

            <select
              value={pgProtocol}
              onChange={(e) => setPgProtocol(e.target.value as "chat" | "messages" | "responses")}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono outline-none"
            >
              <option value="chat">POST /v1/chat/completions</option>
              <option value="messages">POST /v1/messages (Anthropic)</option>
              <option value="responses">POST /v1/responses (Codex)</option>
            </select>

            <select
              value={pgModel}
              onChange={(e) => setPgModel(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono outline-none"
            >
              <option value="claude-sonnet-4-6">claude-sonnet-4-6</option>
              <option value="claude-opus-4-6">claude-opus-4-6</option>
              <option value="gpt-5.4">gpt-5.4</option>
              <option value="gpt-4.1">gpt-4.1</option>
              <option value="ag/gemini-2.5-pro">ag/gemini-2.5-pro</option>
              <option value="ag/gemini-2.5-flash">ag/gemini-2.5-flash</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={pgPrompt}
              onChange={(e) => setPgPrompt(e.target.value)}
              placeholder="Enter prompt to test your /v1 API key..."
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--brand-violet)]"
            />
            <button
              type="button"
              onClick={runPlayground}
              disabled={pgRunning}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              {pgRunning ? "Streaming..." : "Run Request"}
            </button>
          </div>

          {(pgOutput || pgMeta) && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-2">
              {pgMeta && (
                <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {pgMeta}
                </div>
              )}
              <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                {pgOutput || "..."}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
