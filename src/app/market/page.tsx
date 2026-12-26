"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Plus, Check, Copy, ArrowRight, ShieldCheck, ExternalLink, X, Wallet } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";
import { sendEvmPayment } from "@/lib/evmPay";

interface Listing {
  id: string;
  seller_user_id?: string | null;
  seller_wallet: string;
  face_value_usd: number;
  ask_price_usdc: number;
  discount_pct: number;
  tier: string;
  status: string;
  tx_hash: string | null;
  created_at: number;
}

interface UserKeyOption {
  id: string;
  key_prefix: string;
  name: string;
  remaining_usd: number;
  status: string;
}

export default function MarketPage() {
  const { user } = useApp();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeBuy, setActiveBuy] = useState<Listing | null>(null);
  const [buyChain, setBuyChain] = useState<"ink" | "base" | "ethereum">("ink");
  const [buyTxHash, setBuyTxHash] = useState("");
  const [buyError, setBuyError] = useState("");
  const [buyStatus, setBuyStatus] = useState("");
  const [walletPaying, setWalletPaying] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [purchased, setPurchased] = useState<{ key: string; value: number; explorerUrl?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Create listing state
  const [showSell, setShowSell] = useState(false);
  const [userKeys, setUserKeys] = useState<UserKeyOption[]>([]);
  const [sourceKeyId, setSourceKeyId] = useState("");
  const [faceValue, setFaceValue] = useState("100");
  const [askPrice, setAskPrice] = useState("75");
  const [sellerWallet, setSellerWallet] = useState(user?.wallet_address || "");
  const [sellMsg, setSellMsg] = useState("");

  useEffect(() => {
    if (user?.wallet_address) setSellerWallet(user.wallet_address);
  }, [user?.wallet_address]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/keys", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const active = (d?.keys || []).filter((k: UserKeyOption) => k.status === "active" && k.remaining_usd >= 5);
        setUserKeys(active);
        if (active[0] && !sourceKeyId) setSourceKeyId(active[0].id);
      })
      .catch(() => {});
  }, [user, sourceKeyId]);

  const loadListings = async () => {
    setLoading(true);
    const res = await fetch("/api/market", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setListings(data.listings || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadListings();
  }, []);

  const submitVerification = async (hashOverride?: string) => {
    if (!activeBuy) return;
    setBuyError("");
    setBuyingId(activeBuy.id);
    try {
      const res = await fetch(`/api/market/${activeBuy.id}/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          txHash: (hashOverride ?? buyTxHash).trim(),
          chain: buyChain,
          buyerWallet: user?.wallet_address || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuyError(data.error || "On-chain verification failed");
        return;
      }
      setPurchased({
        key: data.issued_api_key,
        value: data.face_value_usd,
        explorerUrl: data.explorer_url,
      });
      setActiveBuy(null);
      setBuyTxHash("");
      setBuyStatus("");
      await loadListings();
    } finally {
      setBuyingId(null);
    }
  };

  const verifyAndBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVerification();
  };

  const payMarketWithWallet = async () => {
    if (!activeBuy) return;
    setBuyError("");
    setBuyStatus("");
    setWalletPaying(true);
    try {
      const { txHash } = await sendEvmPayment({
        chain: buyChain,
        currency: "USDC",
        to: activeBuy.seller_wallet,
        amount: activeBuy.ask_price_usdc,
      });
      setBuyTxHash(txHash);
      setBuyStatus("USDC transfer broadcast! Waiting 4s for confirmation, then verifying on-chain...");
      await new Promise((r) => setTimeout(r, 4000));
      await submitVerification(txHash);
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : "Wallet transaction cancelled or failed.");
    } finally {
      setWalletPaying(false);
    }
  };

  const createListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSellMsg("");
    const res = await fetch("/api/market", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        faceValueUsd: Number(faceValue),
        askPriceUsdc: Number(askPrice),
        sellerWallet,
        sourceApiKeyId: sourceKeyId || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSellMsg(data.error || "Failed to list credits (sign in first)");
      return;
    }
    setSellMsg("Credits escrowed & listing published to marketplace!");
    setShowSell(false);
    await loadListings();
  };

  const cancelListing = async (id: string) => {
    const res = await fetch(`/api/market/${id}`, { method: "DELETE" });
    if (res.ok) await loadListings();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-mono text-[var(--fg-muted)]">( Marketplace )</p>
          <h1 className="text-4xl font-semibold tracking-tight">Credits market.</h1>
          <p className="text-sm text-[var(--fg-muted)]">
            Buy API credits below face value, or sell the ones you don&apos;t need. Payments settle wallet-to-wallet in USDC on {BRAND.tokenChain}, Base, or Ethereum with live on-chain verification.
          </p>
        </div>

        <button
          onClick={() => setShowSell(!showSell)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Sell Credits
        </button>
      </div>

      {purchased && (
        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              Verified on-chain! Purchased ${purchased.value} in API credits. Your live key:
            </div>
            {purchased.explorerUrl && (
              <a
                href={purchased.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono text-emerald-700 dark:text-emerald-300 underline"
              >
                View Tx <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] px-4 py-2.5 font-mono text-xs break-all">
            <span>{purchased.key}</span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(purchased.key);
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
            href={`/usage?key=${encodeURIComponent(purchased.key)}`}
            className="inline-flex items-center gap-1 text-xs underline"
          >
            Check key on /usage <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      {showSell && (
        <form
          onSubmit={createListing}
          className="rounded-3xl border border-[var(--border)] bg-[var(--bg-subtle)] p-6 grid grid-cols-1 sm:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Source API Key (Escrow)</label>
            <select
              value={sourceKeyId}
              onChange={(e) => setSourceKeyId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono"
            >
              {userKeys.length === 0 ? (
                <option value="">No active key with ≥$5 balance</option>
              ) : (
                userKeys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.key_prefix} (${k.remaining_usd.toFixed(2)})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Face Value ($ USD)</label>
            <input
              type="number"
              min={5}
              value={faceValue}
              onChange={(e) => setFaceValue(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Ask Price (USDC)</label>
            <input
              type="number"
              min={1}
              value={askPrice}
              onChange={(e) => setAskPrice(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Receive USDC Wallet</label>
            <input
              type="text"
              value={sellerWallet}
              onChange={(e) => setSellerWallet(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[var(--accent)] py-2.5 text-sm font-medium text-[var(--accent-fg)] cursor-pointer"
          >
            Publish Listing
          </button>
          {sellMsg && (
            <div className="sm:col-span-5 text-xs text-amber-600 dark:text-amber-400">{sellMsg}</div>
          )}
        </form>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-[var(--fg-muted)]">Loading marketplace...</div>
      ) : listings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--bg-card)] p-12 text-center space-y-3">
          <ShoppingBag className="h-7 w-7 mx-auto text-[var(--fg-muted)]" />
          <h2 className="text-lg font-semibold">No open listings yet</h2>
          <p className="text-xs sm:text-sm text-[var(--fg-muted)] max-w-md mx-auto">
            Have spare API credits? Click <strong>Sell Credits</strong> above to publish the first P2P USDC listing on {BRAND.tokenChain}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <div
              key={item.id}
              className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs uppercase font-mono">
                    {item.tier}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    -{item.discount_pct}% off
                  </span>
                </div>

                <div>
                  <div className="text-xs text-[var(--fg-muted)]">Credit Face Value</div>
                  <div className="text-3xl font-semibold tracking-tight">${item.face_value_usd}</div>
                </div>

                <div className="text-xs text-[var(--fg-muted)] font-mono flex justify-between border-t border-[var(--border)] pt-3">
                  <span>Seller</span>
                  <span>
                    {item.seller_wallet.slice(0, 6)}...{item.seller_wallet.slice(-4)}
                  </span>
                </div>
              </div>

              {item.status === "open" ? (
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setActiveBuy(item);
                      setBuyTxHash("");
                      setBuyError("");
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Buy for {item.ask_price_usdc} USDC
                  </button>
                  {user && item.seller_user_id === user.id && (
                    <button
                      type="button"
                      onClick={() => cancelListing(item.id)}
                      className="w-full rounded-full border border-[var(--border)] py-2 text-xs text-[var(--fg-muted)] hover:border-red-500/40 hover:text-red-500 cursor-pointer"
                    >
                      Cancel &amp; Refund Escrow
                    </button>
                  )}
                </div>
              ) : (
                <div className="w-full text-center rounded-full border border-[var(--border)] py-2.5 text-xs text-[var(--fg-muted)]">
                  Sold
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {activeBuy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setActiveBuy(null)}
        >
          <form
            onSubmit={verifyAndBuy}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> On-Chain USDC Settlement
                </p>
                <h2 className="text-xl font-semibold mt-1">
                  Buy ${activeBuy.face_value_usd} Credits for {activeBuy.ask_price_usdc} USDC
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveBuy(null)}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-[var(--fg-muted)] mb-1.5">1. Select network</div>
                <div className="grid grid-cols-3 gap-2">
                  {(["ink", "base", "ethereum"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBuyChain(c)}
                      className={`rounded-xl border py-2 font-mono uppercase cursor-pointer transition-colors ${
                        buyChain === c
                          ? "border-[var(--brand-violet)] bg-[var(--brand-violet)]/10 text-[var(--brand-violet)] font-semibold"
                          : "border-[var(--border)] text-[var(--fg-muted)]"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[var(--fg-muted)] mb-1">
                  2. Send exactly <strong>{activeBuy.ask_price_usdc} USDC</strong> to seller wallet:
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[11px] break-all">
                  <span>{activeBuy.seller_wallet}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(activeBuy.seller_wallet);
                      setCopiedAddr(true);
                      setTimeout(() => setCopiedAddr(false), 1500);
                    }}
                    className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[10px] cursor-pointer"
                  >
                    {copiedAddr ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={payMarketWithWallet}
                disabled={walletPaying || buyingId === activeBuy.id}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--brand-violet)] to-[var(--brand-blue)] py-2.5 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                {walletPaying
                  ? "Waiting for wallet signature..."
                  : `Send ${activeBuy.ask_price_usdc} USDC with Wallet (1-Click)`}
              </button>

              {buyStatus && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                  {buyStatus}
                </div>
              )}

              <div>
                <label className="block text-[var(--fg-muted)] mb-1">
                  3. Or paste transaction hash (`0x...`)
                </label>
                <input
                  type="text"
                  required
                  value={buyTxHash}
                  onChange={(e) => setBuyTxHash(e.target.value)}
                  placeholder="0x..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-xs outline-none focus:border-[var(--brand-violet)]"
                />
              </div>
            </div>

            {buyError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
                {buyError}
              </div>
            )}

            <button
              type="submit"
              disabled={buyingId === activeBuy.id}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {buyingId === activeBuy.id ? "Verifying on-chain..." : "Verify On-Chain & Claim Key"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
