"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Cpu, Plus, Power, Trash2, Wallet, RefreshCw, ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

interface SellerAccount {
  id: string;
  provider: string;
  label: string;
  credential_hint: string;
  status: string;
  requests_served: number;
  earned_usd: number;
  last_health_check: number | null;
}

interface PayoutRow {
  id: string;
  amount_usd: number;
  wallet_address: string;
  status?: string;
  tx_hash: string | null;
  created_at: number;
}

export default function SellerPage() {
  const { user, loadingUser } = useApp();
  const [balance, setBalance] = useState(0);
  const [accounts, setAccounts] = useState<SellerAccount[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [provider, setProvider] = useState("anthropic");
  const [label, setLabel] = useState("");
  const [credential, setCredential] = useState("");
  const [payoutWallet, setPayoutWallet] = useState("");
  const [msg, setMsg] = useState("");

  const loadData = async () => {
    const res = await fetch("/api/seller", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setBalance(data.balance_usd || 0);
      setAccounts(data.accounts || []);
      setPayouts(data.payouts || []);
      if (data.wallet_address && !payoutWallet) setPayoutWallet(data.wallet_address);
    }
  };

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  const addAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/seller", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, label, credential }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || "Failed to connect account");
      return;
    }
    setLabel("");
    setCredential("");
    setMsg("Account connected and serving live gateway traffic!");
    await loadData();
  };

  const toggleStatus = async (acc: SellerAccount) => {
    const next = acc.status === "serving" ? "paused" : "serving";
    await fetch(`/api/seller/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next, healthCheck: true }),
    });
    await loadData();
  };

  const removeAccount = async (id: string) => {
    await fetch(`/api/seller/${id}`, { method: "DELETE" });
    await loadData();
  };

  const cashOut = async () => {
    setMsg("");
    const res = await fetch("/api/seller/payout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: payoutWallet }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || "Cashout failed");
      return;
    }
    setMsg(
      data.tx_hash
        ? `Cashed out $${data.amount_usd} to wallet! Tx: ${data.tx_hash.slice(0, 18)}...`
        : `Payout queued ($${data.amount_usd} USDC) — settlement within 24h${data.email_sent ? " (confirmation email sent)" : ""}.`
    );
    await loadData();
  };

  if (loadingUser) return <div className="p-16 text-center text-sm">Loading...</div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-5">
        <p className="text-xs font-mono text-[var(--fg-muted)]">( Seller Pool · {BRAND.sellerSharePct}% rev-share )</p>
        <h1 className="text-4xl font-semibold tracking-tight">Sell your spare AI capacity.</h1>
        <p className="text-sm text-[var(--fg-muted)]">
          Connect a Claude Code, ChatGPT, or Gemini account. You earn {BRAND.sellerSharePct}% of what buyers pay for every request it serves, cashed out daily to your wallet.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)]"
        >
          Sign in to start selling <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[var(--fg-muted)]">( Seller Dashboard · {BRAND.sellerSharePct}% share )</p>
          <h1 className="text-3xl font-semibold tracking-tight">Sell spare AI capacity.</h1>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3 flex items-center gap-4">
          <div>
            <div className="text-xs text-[var(--fg-muted)]">Available Balance</div>
            <div className="text-xl font-semibold font-mono">${balance.toFixed(2)}</div>
          </div>
          <button
            onClick={cashOut}
            disabled={balance < 1}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
          >
            <Wallet className="h-3.5 w-3.5" /> Cash out
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {/* Connect new account */}
      <form
        onSubmit={addAccount}
        className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-3">
          <label className="block text-xs text-[var(--fg-muted)] mb-1">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm"
          >
            <option value="anthropic">Claude Code / Anthropic</option>
            <option value="openai">ChatGPT / OpenAI</option>
            <option value="openrouter">OpenRouter</option>
            <option value="gemini">Gemini</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="block text-xs text-[var(--fg-muted)] mb-1">Account Label</label>
          <input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Claude Max Seat #1"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-xs text-[var(--fg-muted)] mb-1">API Key / Session Token</label>
          <input
            type="password"
            required
            value={credential}
            onChange={(e) => setCredential(e.target.value)}
            placeholder="sk-ant-... or sk-..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--accent)] py-2.5 text-sm font-medium text-[var(--accent-fg)] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Connect
          </button>
        </div>
      </form>

      {/* Payout Wallet */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <span className="text-xs font-medium text-[var(--fg-muted)] shrink-0">Payout Wallet:</span>
        <input
          type="text"
          value={payoutWallet}
          onChange={(e) => setPayoutWallet(e.target.value)}
          placeholder="0x..."
          className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs"
        />
      </div>

      {/* Connected Accounts */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Cpu className="h-4 w-4" /> Connected Accounts ({accounts.length})
        </h2>
        {accounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--fg-muted)]">
            No accounts connected yet. Add an upstream account above to start earning {BRAND.sellerSharePct}% on served traffic.
          </div>
        ) : (
          accounts.map((acc) => (
            <div
              key={acc.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{acc.label}</span>
                  <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] uppercase font-mono">
                    {acc.provider}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      acc.status === "serving" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${acc.status === "serving" ? "bg-emerald-500" : "bg-amber-500"}`} />
                    {acc.status}
                  </span>
                </div>
                <p className="text-xs font-mono text-[var(--fg-muted)] mt-0.5">
                  {acc.credential_hint} · {acc.requests_served} reqs served · ${acc.earned_usd.toFixed(4)} earned
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleStatus(acc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {acc.status === "serving" ? <Power className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  {acc.status === "serving" ? "Pause" : "Resume"}
                </button>
                <button
                  onClick={() => removeAccount(acc.id)}
                  className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {payouts.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Recent Payouts</h3>
          <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[var(--bg-subtle)] text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2">Amount</th>
                  <th className="px-4 py-2">Wallet</th>
                  <th className="px-4 py-2">Tx Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2">${p.amount_usd.toFixed(2)}</td>
                    <td className="px-4 py-2">{p.wallet_address.slice(0, 12)}...</td>
                    <td className="px-4 py-2">
                      {p.tx_hash ? `${p.tx_hash.slice(0, 18)}...` : (p.status || "queued").toUpperCase()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
