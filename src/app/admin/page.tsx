"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Shield,
  RefreshCw,
  DollarSign,
  Users,
  KeyRound,
  Wallet,
  CheckCircle2,
  XCircle,
  Send,
  Loader2,
  Lock,
  ExternalLink,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { sendEvmPayment, type EvmChainKey } from "@/lib/evmPay";

interface AdminStats {
  revenue_usd: number;
  paid_orders: number;
  pending_orders: number;
  total_users: number;
  active_keys: number;
  total_keys: number;
  total_api_spend_usd: number;
  total_requests: number;
  queued_payouts_count: number;
  queued_payouts_usd: number;
  open_market_listings: number;
  active_sellers: number;
}

interface AdminOrder {
  id: string;
  email: string | null;
  plan_id: string;
  months: number;
  amount_usd: number;
  currency: string;
  crypto_amount: number;
  status: string;
  tx_hash: string | null;
  created_at: number;
  paid_at: number | null;
}

interface AdminPayout {
  id: string;
  user_id: string;
  kind: "seller" | "affiliate";
  amount_usd: number;
  wallet_address: string;
  tx_hash: string | null;
  status: string;
  created_at: number;
}

interface AdminKey {
  id: string;
  user_id: string | null;
  key_prefix: string;
  name: string;
  plan_id: string;
  tier: string;
  budget_usd: number;
  consumed_usd: number;
  status: string;
  created_at: number;
}

interface AdminUser {
  id: string;
  email: string | null;
  wallet_address: string | null;
  referral_code: string;
  referred_by: string | null;
  affiliate_balance_usd: number;
  seller_balance_usd: number;
  created_at: number;
}

interface OverviewData {
  treasury: string;
  stats: AdminStats;
  orders: AdminOrder[];
  payouts: AdminPayout[];
  api_keys: AdminKey[];
  users: AdminUser[];
}

export default function AdminPage() {
  const { user, openLogin } = useApp();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"payouts" | "orders" | "keys" | "users">("payouts");
  const [adminToken, setAdminToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [txInputs, setTxInputs] = useState<Record<string, string>>({});
  const [payChain, setPayChain] = useState<EvmChainKey>("ink");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("inkflow_admin_token");
      if (saved) setAdminToken(saved);
    } catch {
      // ignore
    }
  }, []);

  const loadOverview = useCallback(
    async (tokOverride?: string) => {
      setLoading(true);
      setError("");
      const tok = tokOverride !== undefined ? tokOverride : adminToken;
      try {
        const res = await fetch("/api/admin/overview", {
          headers: tok ? { "x-admin-token": tok } : undefined,
          cache: "no-store",
        });
        const j = await res.json();
        if (!res.ok) {
          setData(null);
          setError(j.error || "Admin access required.");
        } else {
          setData(j);
        }
      } catch {
        setError("Failed to load admin overview.");
      } finally {
        setLoading(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview, user?.wallet_address]);

  const handleTokenLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tokenInput.trim();
    if (!clean) return;
    try {
      sessionStorage.setItem("inkflow_admin_token", clean);
    } catch {
      // ignore
    }
    setAdminToken(clean);
    loadOverview(clean);
  };

  const resolvePayout = async (id: string, action: "paid" | "rejected", txOverride?: string) => {
    setBusyId(id);
    setNotice("");
    try {
      const txHash = txOverride !== undefined ? txOverride : (txInputs[id] || "").trim();
      const res = await fetch(`/api/admin/payouts/${id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-admin-token": adminToken } : {}),
        },
        body: JSON.stringify({ action, txHash: txHash || undefined }),
      });
      const j = await res.json();
      if (!res.ok) {
        setNotice(`Error: ${j.error || "Failed"}`);
      } else {
        setNotice(
          action === "paid"
            ? `Payout ${id} marked paid${j.email_sent ? " + email sent" : ""}.`
            : `Payout ${id} rejected & refunded.`
        );
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  const sendUsdcAndMarkPaid = async (p: AdminPayout) => {
    setBusyId(p.id);
    setNotice("");
    try {
      const { txHash } = await sendEvmPayment({
        chain: payChain,
        currency: "USDC",
        to: p.wallet_address,
        amount: p.amount_usd,
      });
      setTxInputs((prev) => ({ ...prev, [p.id]: txHash }));
      await resolvePayout(p.id, "paid", txHash);
    } catch (err) {
      setNotice(`Wallet error: ${err instanceof Error ? err.message : String(err)}`);
      setBusyId(null);
    }
  };

  const toggleKey = async (k: AdminKey) => {
    setBusyId(k.id);
    setNotice("");
    try {
      const next = k.status === "active" ? "suspended" : "active";
      const res = await fetch(`/api/admin/keys/${k.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-admin-token": adminToken } : {}),
        },
        body: JSON.stringify({ status: next }),
      });
      const j = await res.json();
      if (!res.ok) setNotice(`Error: ${j.error || "Failed"}`);
      else {
        setNotice(`Key ${k.key_prefix} is now ${next}.`);
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-[var(--fg-muted)]">
        <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
        Checking admin permissions...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-[24px] border border-[var(--border)] bg-[var(--bg-card)] p-7 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--fg)] text-[var(--bg)]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Inkflow Admin</h1>
              <p className="text-xs text-[var(--fg-muted)]">Treasury wallet or admin token required</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={openLogin}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--fg)] text-[var(--bg)] px-4 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <Wallet className="h-4 w-4" />
            {user?.wallet_address
              ? `Connected: ${user.wallet_address.slice(0, 6)}...${user.wallet_address.slice(-4)}`
              : "Connect Treasury Wallet"}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border)]" />
            <span className="mx-3 text-[11px] font-mono uppercase text-[var(--fg-muted)]">or</span>
            <div className="flex-grow border-t border-[var(--border)]" />
          </div>

          <form onSubmit={handleTokenLogin} className="space-y-3">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Admin secret token..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--fg)]"
            />
            <button
              type="submit"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--fg)] transition-colors"
            >
              Unlock with Token
            </button>
          </form>
        </div>
      </div>
    );
  }

  const s = data.stats;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      {/* Header */}
      <div className="rounded-[24px] border border-[var(--border)] bg-[var(--bg-card)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#00C2FF] text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Inkflow Admin Console</h1>
            <p className="text-xs font-mono text-[var(--fg-muted)]">
              Treasury: {data.treasury}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadOverview()}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold hover:border-[var(--fg)] transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-xs font-medium">
          {notice}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] mb-2">
            <span>Paid Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono">${s.revenue_usd.toFixed(2)}</div>
          <div className="text-[11px] text-[var(--fg-muted)] mt-1">
            {s.paid_orders} paid · {s.pending_orders} pending
          </div>
        </div>

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] mb-2">
            <span>Queued Payouts</span>
            <Send className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold font-mono">${s.queued_payouts_usd.toFixed(2)}</div>
          <div className="text-[11px] text-[var(--fg-muted)] mt-1">
            {s.queued_payouts_count} awaiting settlement
          </div>
        </div>

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] mb-2">
            <span>API Keys &amp; Spend</span>
            <KeyRound className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="text-2xl font-bold font-mono">
            {s.active_keys} <span className="text-sm font-normal text-[var(--fg-muted)]">/ {s.total_keys}</span>
          </div>
          <div className="text-[11px] text-[var(--fg-muted)] mt-1">
            ${s.total_api_spend_usd.toFixed(4)} across {s.total_requests} reqs
          </div>
        </div>

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] mb-2">
            <span>Users &amp; Pool</span>
            <Users className="h-4 w-4 text-violet-500" />
          </div>
          <div className="text-2xl font-bold font-mono">{s.total_users}</div>
          <div className="text-[11px] text-[var(--fg-muted)] mt-1">
            {s.active_sellers} sellers · {s.open_market_listings} market open
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="rounded-[24px] border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["payouts", `Payouts (${data.payouts.length})`],
                ["orders", `Orders (${data.orders.length})`],
                ["keys", `API Keys (${data.api_keys.length})`],
                ["users", `Users (${data.users.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  tab === id
                    ? "bg-[var(--fg)] text-[var(--bg)]"
                    : "bg-[var(--bg-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "payouts" && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--fg-muted)]">1-Click USDC Chain:</span>
              <select
                value={payChain}
                onChange={(e) => setPayChain(e.target.value as EvmChainKey)}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold"
              >
                <option value="ink">Ink</option>
                <option value="base">Base</option>
                <option value="ethereum">Ethereum</option>
              </select>
            </div>
          )}
        </div>

        {/* Payouts Tab */}
        {tab === "payouts" && (
          <div className="space-y-3">
            {data.payouts.length === 0 ? (
              <p className="text-center text-xs text-[var(--fg-muted)] py-10">No payout requests yet.</p>
            ) : (
              data.payouts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold">{p.id}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                        {p.kind}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p.status === "paid"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : p.status === "queued"
                              ? "bg-amber-500/15 text-amber-600"
                              : "bg-red-500/15 text-red-600"
                        }`}
                      >
                        {p.status}
                      </span>
                      <span className="font-mono text-sm font-bold">${p.amount_usd.toFixed(2)} USDC</span>
                    </div>
                    <div className="text-xs font-mono text-[var(--fg-muted)] break-all">
                      To: {p.wallet_address} · {new Date(p.created_at).toLocaleString()}
                    </div>
                    {p.tx_hash && (
                      <div className="text-[11px] font-mono text-emerald-600 break-all">
                        Tx: {p.tx_hash}
                      </div>
                    )}
                  </div>

                  {p.status === "queued" && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={txInputs[p.id] || ""}
                        onChange={(e) => setTxInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="0x tx hash (optional)"
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs font-mono w-full sm:w-52"
                      />
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => sendUsdcAndMarkPaid(p)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#00B4FF] text-white px-3 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Pay USDC
                      </button>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => resolvePayout(p.id, "paid")}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => resolvePayout(p.id, "rejected")}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-500/30 text-red-600 px-3 py-2 text-xs font-semibold hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Orders Tab */}
        {tab === "orders" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-[var(--fg-muted)] border-b border-[var(--border)]">
                <tr>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Email / Tx</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--fg-muted)]">
                      No orders yet.
                    </td>
                  </tr>
                ) : (
                  data.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{o.id}</td>
                      <td className="py-2.5 pr-3">
                        {o.plan_id} ({o.months}m)
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        ${o.amount_usd.toFixed(2)} ({o.crypto_amount} {o.currency})
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            o.status === "paid"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--fg-muted)]">
                        <div>{o.email || "—"}</div>
                        {o.tx_hash && (
                          <a
                            href={`https://explorer.inkonchain.com/tx/${o.tx_hash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-500 hover:underline"
                          >
                            {o.tx_hash.slice(0, 10)}... <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </td>
                      <td className="py-2.5 text-[var(--fg-muted)]">
                        {new Date(o.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* API Keys Tab */}
        {tab === "keys" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-[var(--fg-muted)] border-b border-[var(--border)]">
                <tr>
                  <th className="py-2 pr-3">Key</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Usage</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.api_keys.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[var(--fg-muted)]">
                      No API keys issued yet.
                    </td>
                  </tr>
                ) : (
                  data.api_keys.map((k) => (
                    <tr key={k.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{k.key_prefix}</td>
                      <td className="py-2.5 pr-3">{k.name}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        ${k.consumed_usd.toFixed(4)} / ${k.budget_usd.toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            k.status === "active"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-red-500/15 text-red-600"
                          }`}
                        >
                          {k.status}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          disabled={busyId === k.id}
                          onClick={() => toggleKey(k)}
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--fg)] disabled:opacity-50"
                        >
                          {k.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Users Tab */}
        {tab === "users" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-[var(--fg-muted)] border-b border-[var(--border)]">
                <tr>
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Wallet</th>
                  <th className="py-2 pr-3">Referral</th>
                  <th className="py-2 pr-3">Balances</th>
                  <th className="py-2">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[var(--fg-muted)]">
                      No users registered yet.
                    </td>
                  </tr>
                ) : (
                  data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{u.email || u.id}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">
                        {u.wallet_address ? `${u.wallet_address.slice(0, 8)}...${u.wallet_address.slice(-4)}` : "—"}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{u.referral_code}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        Aff: ${u.affiliate_balance_usd.toFixed(2)} · Sell: ${u.seller_balance_usd.toFixed(2)}
                      </td>
                      <td className="py-2.5 text-[var(--fg-muted)]">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
