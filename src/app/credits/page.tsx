"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Wallet, Check, Copy, Sparkles, ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

interface MiningPosition {
  wallet_address: string;
  token_balance_usd: number;
  accrued_usd: number;
  total_claimed_usd: number;
  rate_per_sec: number;
  weekly_rate_usd: number;
  max_unclaimed_usd: number;
}

export default function CreditsPage() {
  const { user } = useApp();
  const [wallet, setWallet] = useState(user?.wallet_address || "");
  const [holdUsd, setHoldUsd] = useState(200);
  const [position, setPosition] = useState<MiningPosition | null>(null);
  const [onchain, setOnchain] = useState<{ eth: number | null; inkf: number | null }>({ eth: null, inkf: null });
  const [liveAccrued, setLiveAccrued] = useState(0);
  const [loading, setLoading] = useState(false);
  const [claimedKey, setClaimedKey] = useState<{ key: string; amount: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.wallet_address) setWallet(user.wallet_address);
  }, [user]);

  const loadPosition = async (w: string) => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(w)) return;
    const res = await fetch(`/api/credits?wallet=${encodeURIComponent(w)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOnchain({
        eth: typeof data.onchain_ink_eth === "number" ? data.onchain_ink_eth : null,
        inkf: typeof data.onchain_inkf === "number" ? data.onchain_inkf : null,
      });
      if (data.position) {
        setPosition(data.position);
        setLiveAccrued(data.position.accrued_usd);
        setHoldUsd(data.position.token_balance_usd);
      }
    }
  };

  useEffect(() => {
    loadPosition(wallet);
  }, []);

  // Tick live accrued credits every second
  useEffect(() => {
    if (!position || position.rate_per_sec <= 0) return;
    const timer = setInterval(() => {
      setLiveAccrued((prev) =>
        Math.min(position.max_unclaimed_usd, prev + position.rate_per_sec)
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [position]);

  const syncHolding = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", wallet, holdUsd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setPosition(data.position);
      setLiveAccrued(data.position.accrued_usd);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  const claimCredits = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", wallet }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Claim failed");
      setClaimedKey({ key: data.api_key, amount: data.claimed_usd });
      await loadPosition(wallet);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-10">
      <div className="max-w-2xl space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-mono text-[var(--fg-muted)]">( Credits · {BRAND.tokenChain} )</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-violet)]/35 bg-[var(--brand-violet)]/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--brand-violet)]">
            {BRAND.tokenSymbol} Token · Coming Soon
          </span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Free API credits.</h1>
        <p className="text-sm sm:text-base text-[var(--fg-muted)]">
          Hold {BRAND.tokenSymbol} on {BRAND.tokenChain} and earn API credits every second — hold $50, earn $50/week. {BRAND.tokenSymbol} TGE is coming soon; preview your earning rate and claim sandbox mining credits below while Ink L2 RPC balance checks run live.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-7 space-y-5">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Connect & Verify {BRAND.tokenSymbol} Holding
          </h2>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
                EVM Wallet Address (read-only, no gas)
              </label>
              <input
                type="text"
                value={wallet}
                onChange={(e) => setWallet(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-sm outline-none"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[11px] text-[var(--fg-muted)]">
                <span>
                  Ink L2 RPC:{" "}
                  <strong className="text-[var(--fg)]">
                    {onchain.eth !== null ? `${onchain.eth} ETH` : "—"}
                  </strong>{" "}
                  ·{" "}
                  <strong className="text-[var(--fg)]">
                    {BRAND.tokenStatus === "coming_soon"
                      ? `${BRAND.tokenSymbol} Coming Soon`
                      : onchain.inkf !== null
                      ? `${onchain.inkf} ${BRAND.tokenSymbol}`
                      : "—"}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => loadPosition(wallet)}
                  className="underline hover:text-[var(--fg)] cursor-pointer"
                >
                  Refresh RPC
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
                {BRAND.tokenSymbol} Holding Value (USD · min ${BRAND.miningMinHoldUsd})
              </label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {[50, 100, 200, 350].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setHoldUsd(v)}
                    className={`rounded-xl border py-2 text-xs font-medium cursor-pointer ${
                      holdUsd === v
                        ? "border-[var(--fg)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    ${v}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                value={holdUsd}
                onChange={(e) => setHoldUsd(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            onClick={syncHolding}
            disabled={loading}
            className="w-full rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Syncing..." : "Start / Sync Mining Position"}
          </button>
        </div>

        <div className="lg:col-span-5 rounded-3xl border border-[var(--border)] bg-[var(--bg-subtle)]/70 p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--fg)]">
                <Coins className="h-4 w-4 text-emerald-500" /> Unclaimed Credits
              </span>
              <span className="font-mono">Cap ${BRAND.miningMaxUnclaimedUsd}</span>
            </div>

            <div className="text-4xl font-semibold font-mono tracking-tight">
              ${liveAccrued.toFixed(5)}
            </div>

            <div className="space-y-1.5 text-xs text-[var(--fg-muted)] font-mono">
              <div className="flex justify-between">
                <span>Weekly earn rate</span>
                <span className="text-[var(--fg)]">${position?.weekly_rate_usd.toFixed(2) || "0.00"} / wk</span>
              </div>
              <div className="flex justify-between">
                <span>Total claimed</span>
                <span className="text-[var(--fg)]">${position?.total_claimed_usd.toFixed(2) || "0.00"}</span>
              </div>
            </div>
          </div>

          <button
            onClick={claimCredits}
            disabled={BRAND.tokenStatus === "coming_soon" || loading || !position || liveAccrued < 0.01}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 text-white py-3 text-sm font-medium hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {BRAND.tokenStatus === "coming_soon"
              ? `Claim Activates at ${BRAND.tokenSymbol} Launch`
              : "Claim to API Key"}
          </button>
        </div>
      </div>

      {claimedKey && (
        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-3">
          <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            Claimed ${claimedKey.amount.toFixed(4)} directly to your API key!
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] px-4 py-2.5 font-mono text-xs break-all">
            <span>{claimedKey.key}</span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(claimedKey.key);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <Link
            href={`/usage?key=${encodeURIComponent(claimedKey.key)}`}
            className="inline-flex items-center gap-1 text-xs font-medium underline"
          >
            Inspect balance on /usage <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
