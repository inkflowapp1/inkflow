"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, Search, Download } from "lucide-react";

interface UsageResult {
  key_prefix: string;
  name: string;
  plan_id: string;
  tier: string;
  status: string;
  budget_usd: number;
  consumed_usd: number;
  remaining_usd: number;
  remaining_pct: number;
  window_5h: { used_usd: number; limit_usd: number; remaining_pct: number; requests: number };
  window_7d: { used_usd: number; limit_usd: number; remaining_pct: number; requests: number };
  total_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  recent_logs: Array<{
    id: string;
    model: string;
    protocol: string;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    latency_ms: number;
    created_at: number;
  }>;
}

function UsageContent() {
  const searchParams = useSearchParams();
  const [apiKey, setApiKey] = useState(searchParams.get("key") || "");
  const [data, setData] = useState<UsageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const checkUsage = async (keyToCheck?: string) => {
    const k = (keyToCheck ?? apiKey).trim();
    if (!k) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/v1/usage", {
        headers: { Authorization: `Bearer ${k}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setData(null);
        setError(json.error?.message || "Invalid key");
      } else {
        setData(json);
      }
    } catch {
      setError("Failed to reach /v1/usage");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const paramKey = searchParams.get("key");
    if (paramKey) {
      setApiKey(paramKey);
      checkUsage(paramKey);
    }
  }, [searchParams]);

  const exportCsv = () => {
    if (!data?.recent_logs?.length) return;
    const header = "id,model,protocol,input_tokens,output_tokens,cost_usd,latency_ms,created_at";
    const rows = data.recent_logs.map((l) =>
      [
        l.id,
        l.model,
        `/v1/${l.protocol}`,
        l.input_tokens,
        l.output_tokens,
        l.cost_usd.toFixed(6),
        l.latency_ms,
        new Date(l.created_at).toISOString(),
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inkflow-usage-${data.key_prefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const modelBreakdown = React.useMemo(() => {
    if (!data?.recent_logs?.length) return [];
    const map = new Map<string, { model: string; count: number; cost: number; tokens: number }>();
    for (const l of data.recent_logs) {
      const cur = map.get(l.model) || { model: l.model, count: 0, cost: 0, tokens: 0 };
      cur.count += 1;
      cur.cost += l.cost_usd;
      cur.tokens += l.input_tokens + l.output_tokens;
      map.set(l.model, cur);
    }
    const list = Array.from(map.values()).sort((a, b) => b.cost - a.cost);
    const maxCost = Math.max(...list.map((i) => i.cost), 0.0001);
    return list.map((i) => ({ ...i, pct: Math.max(8, Math.round((i.cost / maxCost) * 100)) }));
  }, [data]);

  const avgLatency = React.useMemo(() => {
    if (!data?.recent_logs?.length) return 0;
    const sum = data.recent_logs.reduce((acc, l) => acc + l.latency_ms, 0);
    return Math.round(sum / data.recent_logs.length);
  }, [data]);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-mono text-[var(--fg-muted)]">( /usage )</p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
          Track the remaining budget on a key.
        </h1>
        <p className="text-sm text-[var(--fg-muted)]">
          Calls <code className="text-[var(--fg)]">GET /v1/usage</code> directly with your bearer token. Keys are never stored by this page.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          checkUsage();
        }}
        className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-ink-..."
            className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-mono text-sm outline-none focus:border-[var(--fg)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Search className="h-4 w-4" />
            {loading ? "Checking..." : "View usage"}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span>Total Budget Remaining</span>
                <Activity className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              <div className="text-3xl font-semibold">{data.remaining_pct}%</div>
              <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${data.remaining_pct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--fg-muted)] font-mono">
                ${data.remaining_usd.toFixed(2)} left of ${data.budget_usd.toFixed(2)}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-2">
              <div className="text-xs text-[var(--fg-muted)]">5h Rolling Window</div>
              <div className="text-3xl font-semibold">{data.window_5h.remaining_pct}%</div>
              <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500"
                  style={{ width: `${data.window_5h.remaining_pct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--fg-muted)] font-mono">
                ${data.window_5h.used_usd.toFixed(3)} / ${data.window_5h.limit_usd} ({data.window_5h.requests} reqs)
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-2">
              <div className="text-xs text-[var(--fg-muted)]">7d Rolling Window</div>
              <div className="text-3xl font-semibold">{data.window_7d.remaining_pct}%</div>
              <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-violet-500"
                  style={{ width: `${data.window_7d.remaining_pct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--fg-muted)] font-mono">
                ${data.window_7d.used_usd.toFixed(3)} / ${data.window_7d.limit_usd} ({data.window_7d.requests} reqs)
              </p>
            </div>
          </div>

          {modelBreakdown.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold">Spend & Requests by Model</span>
                <span className="font-mono text-[var(--fg-muted)]">
                  Avg latency: {avgLatency}ms
                </span>
              </div>
              <div className="space-y-2.5">
                {modelBreakdown.map((m) => (
                  <div key={m.model} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span>{m.model}</span>
                      <span className="text-[var(--fg-muted)]">
                        {m.count} reqs · {m.tokens.toLocaleString()} tok · ${m.cost.toFixed(4)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--brand-violet)] to-[var(--brand-blue)]"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold">Recent Requests ({data.total_requests} total)</span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[var(--fg-muted)]">
                  {(data.total_input_tokens + data.total_output_tokens).toLocaleString()} tokens
                </span>
                {data.recent_logs.length > 0 && (
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> Export CSV
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--fg-muted)]">
                  <tr>
                    <th className="px-4 py-2.5">Model</th>
                    <th className="px-4 py-2.5">Protocol</th>
                    <th className="px-4 py-2.5">Tokens (in/out)</th>
                    <th className="px-4 py-2.5">Cost</th>
                    <th className="px-4 py-2.5">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {data.recent_logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-[var(--fg-muted)]">
                        No requests recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.recent_logs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5">{log.model}</td>
                        <td className="px-4 py-2.5">/v1/{log.protocol}</td>
                        <td className="px-4 py-2.5">
                          {log.input_tokens.toLocaleString()} / {log.output_tokens.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5">${log.cost_usd.toFixed(4)}</td>
                        <td className="px-4 py-2.5">{log.latency_ms}ms</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UsagePage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Loading...</div>}>
      <UsageContent />
    </Suspense>
  );
}
