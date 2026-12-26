"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Wallet, Users, ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

interface AffiliateData {
  referral_code: string;
  wallet_address: string | null;
  balance_usd: number;
  referred_users: number;
  orders: Array<{
    id: string;
    plan_id: string;
    months: number;
    amount_usd: number;
    affiliate_commission_usd: number;
    status: string;
  }>;
}

export default function AffiliatesPage() {
  const { user, loadingUser } = useApp();
  const [data, setData] = useState<AffiliateData | null>(null);
  const [wallet, setWallet] = useState("");
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = async () => {
    const res = await fetch("/api/affiliates", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setData(json);
      if (json.wallet_address && !wallet) setWallet(json.wallet_address);
    }
  };

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  const refUrl =
    typeof window !== "undefined" && data
      ? `${window.location.origin}/?ref=${data.referral_code}`
      : "";

  const withdraw = async () => {
    setMsg("");
    const res = await fetch("/api/affiliates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: wallet }),
    });
    const json = await res.json();
    if (!res.ok) setMsg(json.error || "Withdrawal failed");
    else {
      setMsg(
        json.tx_hash
          ? `Sent $${json.amount_usd} to your wallet! Tx: ${json.tx_hash.slice(0, 18)}...`
          : `Payout queued ($${json.amount_usd} USDC) — settlement within 24h${json.email_sent ? " (confirmation email sent)" : ""}.`
      );
      await loadData();
    }
  };

  if (loadingUser) return <div className="p-16 text-center text-sm">Loading...</div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-5">
        <p className="text-xs font-mono text-[var(--fg-muted)]">( Affiliates )</p>
        <h1 className="text-4xl font-semibold tracking-tight">
          Earn {BRAND.affiliateSharePct}% of every sale.
        </h1>
        <p className="text-sm text-[var(--fg-muted)]">
          Share one link. Everyone who visits stays attributed to you for 30 days. When they buy a plan, {BRAND.affiliateSharePct}% goes straight to your wallet.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)]"
        >
          Get your referral link <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-mono text-[var(--fg-muted)]">( Affiliates · {BRAND.affiliateSharePct}% )</p>
        <h1 className="text-3xl font-semibold tracking-tight">Your Referral Dashboard</h1>
      </div>

      {data && (
        <>
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-3">
            <div className="text-xs font-medium text-[var(--fg-muted)]">Your 30-day referral link</div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 font-mono text-xs break-all">
              <span>{refUrl}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(refUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs text-[var(--accent-fg)] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <div className="text-xs text-[var(--fg-muted)] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" /> Referred Signups
              </div>
              <div className="text-3xl font-semibold mt-1">{data.referred_users}</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <div className="text-xs text-[var(--fg-muted)]">Referred Orders</div>
              <div className="text-3xl font-semibold mt-1">{data.orders.length}</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <div className="text-xs text-[var(--fg-muted)]">Unclaimed Commission</div>
              <div className="text-3xl font-semibold font-mono mt-1">${data.balance_usd.toFixed(2)}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 flex flex-col sm:flex-row gap-3 items-center">
            <input
              type="text"
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              placeholder="Payout wallet 0x..."
              className="flex-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-mono text-xs"
            />
            <button
              onClick={withdraw}
              disabled={data.balance_usd < 1}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" /> Withdraw ${data.balance_usd.toFixed(2)}
            </button>
          </div>

          {msg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {msg}
            </div>
          )}
        </>
      )}
    </div>
  );
}
