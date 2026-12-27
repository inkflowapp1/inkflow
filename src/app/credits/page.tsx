"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Wallet, Check, Copy, Sparkles, ArrowRight, ExternalLink, RefreshCw } from "lucide-react";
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
  const { user, openLogin } = useApp();
  const [wallet, setWallet] = useState(user?.wallet_address || "");
  const [position, setPosition] = useState<MiningPosition | null>(null);
  const [onchain, setOnchain] = useState<{
    eth: number | null;
    inkf: number | null;
    priceUsd: number | null;
    usdValue: number | null;
  }>({ eth: null, inkf: null, priceUsd: null, usdValue: null });
  const [liveAccrued, setLiveAccrued] = useState(0);
  const [loading, setLoading] = useState(false);
  const [claimedKey, setClaimedKey] = useState<{ key: string; amount: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedCa, setCopiedCa] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.wallet_address) setWallet(user.wallet_address);
  }, [user]);

  const loadPosition = async (w: string) => {
    const query = /^0x[a-fA-F0-9]{40}$/.test(w) ? `?wallet=${encodeURIComponent(w)}` : "";
    const res = await fetch(`/api/credits${query}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOnchain({
        eth: typeof data.onchain_ink_eth === "number" ? data.onchain_ink_eth : null,
        inkf: typeof data.onchain_inkf === "number" ? data.onchain_inkf : null,
        priceUsd: typeof data.inkf_price_usd === "number" ? data.inkf_price_usd : null,
        usdValue: typeof data.onchain_inkf_usd === "number" ? data.onchain_inkf_usd : null,
      });
      if (data.position) {
        setPosition(data.position);
        setLiveAccrued(data.position.accrued_usd);
      } else {
        setPosition(null);
        setLiveAccrued(0);
      }
    }
  };

  useEffect(() => {
    loadPosition(wallet);
  }, [wallet]);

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
        body: JSON.stringify({ action: "sync", wallet }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setPosition(data.position);
      setLiveAccrued(data.position.accrued_usd);
      setOnchain((prev) => ({
        ...prev,
        inkf: typeof data.onchain_inkf === "number" ? data.onchain_inkf : prev.inkf,
        priceUsd: typeof data.inkf_price_usd === "number" ? data.inkf_price_usd : prev.priceUsd,
        usdValue: typeof data.onchain_inkf_usd === "number" ? data.onchain_inkf_usd : prev.usdValue,
      }));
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
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-mono text-[var(--fg-muted)]">( Credits · {BRAND.tokenChain} )</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {BRAND.tokenSymbol} Live on {BRAND.tokenChain}
              {onchain.priceUsd !== null ? ` · $${onchain.priceUsd.toFixed(7)}` : ""}
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight">Mine free API credits.</h1>
          <p className="text-sm sm:text-base text-[var(--fg-muted)]">
            Hold at least ${BRAND.miningMinHoldUsd} of {BRAND.tokenSymbol} on {BRAND.tokenChain} and earn live API credits every second — hold $50, earn $50/week. Balances and prices are verified directly on-chain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={BRAND.tokenBuyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-90"
          >
            Buy {BRAND.tokenSymbol} <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={BRAND.tokenChartUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5 text-xs font-medium hover:border-[var(--fg)]"
          >
            DexScreener <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Contract Bar */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span className="text-[var(--fg-muted)]">
          {BRAND.tokenSymbol} Contract ({BRAND.tokenChain}):{" "}
          <strong className="text-[var(--fg)] break-all">{BRAND.tokenAddress}</strong>
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(BRAND.tokenAddress);
            setCopiedCa(true);
            setTimeout(() => setCopiedCa(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] cursor-pointer"
        >
          {copiedCa ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          {copiedCa ? "Copied CA" : "Copy CA"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-7 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Wallet className="h-4 w-4" /> Verify On-Chain {BRAND.tokenSymbol} Holding
            </h2>
            {!user?.wallet_address && (
              <button
                type="button"
                onClick={openLogin}
                className="text-xs font-medium underline cursor-pointer"
              >
                Connect Wallet
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
                EVM Wallet Address on {BRAND.tokenChain} (read-only, no gas)
              </label>
              <input
                type="text"
                value={wallet}
                onChange={(e) => setWallet(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 font-mono">
              <div className="min-w-0 flex items-center justify-between sm:block">
                <div className="text-[10px] uppercase text-[var(--fg-muted)]">ETH (Ink)</div>
                <div className="text-sm font-semibold sm:mt-0.5 tabular-nums">
                  {onchain.eth !== null ? onchain.eth : "—"}
                </div>
              </div>
              <div className="min-w-0 flex items-center justify-between sm:block border-t border-[var(--border)]/60 pt-2.5 sm:border-t-0 sm:pt-0">
                <div className="text-[10px] uppercase text-[var(--fg-muted)]">{BRAND.tokenSymbol} Balance</div>
                <div className="text-sm font-semibold sm:mt-0.5 tabular-nums truncate">
                  {onchain.inkf !== null ? onchain.inkf.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}
                </div>
              </div>
              <div className="min-w-0 flex items-center justify-between sm:block border-t border-[var(--border)]/60 pt-2.5 sm:border-t-0 sm:pt-0">
                <div className="text-[10px] uppercase text-[var(--fg-muted)]">Holding Value</div>
                <div className="text-sm font-semibold sm:mt-0.5 tabular-nums text-emerald-600 dark:text-emerald-400">
                  {onchain.usdValue !== null ? `$${onchain.usdValue.toFixed(2)}` : "—"}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            onClick={syncHolding}
            disabled={loading || !/^0x[a-fA-F0-9]{40}$/.test(wallet)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Verifying On-Chain..." : `Sync On-Chain ${BRAND.tokenSymbol} Holding`}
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
                <span>Verified holding</span>
                <span className="text-[var(--fg)]">${position?.token_balance_usd.toFixed(2) || "0.00"}</span>
              </div>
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
            disabled={loading || !position || liveAccrued < 0.01}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 text-white py-3 text-sm font-medium hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            Claim to API Key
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
