"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, CheckCircle2, Clock, ShieldCheck, ArrowRight, AlertCircle, ExternalLink, Mail, Wallet } from "lucide-react";
import { sendEvmPayment, type EvmChainKey } from "@/lib/evmPay";

interface OrderData {
  id: string;
  plan_id: string;
  months: number;
  amount_usd: number;
  currency: string;
  crypto_amount: number;
  deposit_address: string;
  email?: string | null;
  status: string;
  tx_hash: string | null;
  issued_api_key: string | null;
  expires_at: number;
}

const EVM_NETWORKS = [
  { id: "ink", label: "Ink Mainnet", explorer: "https://explorer.inkonchain.com/tx/" },
  { id: "base", label: "Base Mainnet", explorer: "https://basescan.org/tx/" },
  { id: "ethereum", label: "Ethereum", explorer: "https://etherscan.io/tx/" },
];

function CheckoutContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") || "";
  const [order, setOrder] = useState<OrderData | null>(null);
  const [planName, setPlanName] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [txHashInput, setTxHashInput] = useState("");
  const [chain, setChain] = useState<EvmChainKey>("ink");
  const [walletPaying, setWalletPaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadOrder = async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    const res = await fetch(`/api/checkout/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrder(data.order);
      setPlanName(data.plan?.name || data.order.plan_id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadOrder();
  }, [id]);

  const copy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1600);
  };

  const confirmPayment = async (overrideHash?: string) => {
    setErrorMsg(null);
    const trimmed = (overrideHash ?? txHashInput).trim();
    if (!trimmed) {
      setErrorMsg("Paste your transaction hash (0x...) after sending payment.");
      return;
    }
    setConfirming(true);
    try {
      const res = await fetch(`/api/checkout/${encodeURIComponent(id)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: trimmed, chain }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMsg(null);
        if (data.explorer_url) setExplorerUrl(data.explorer_url);
        if (data.email_sent) setEmailSent(true);
        await loadOrder();
      } else {
        setErrorMsg(data.error || "On-chain verification failed. Check tx hash & network.");
      }
    } catch {
      setErrorMsg("Network error while verifying transaction.");
    } finally {
      setConfirming(false);
    }
  };

  const payWithWallet = async () => {
    if (!order || !["ETH", "USDC", "USDT"].includes(order.currency)) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setWalletPaying(true);
    try {
      const { txHash } = await sendEvmPayment({
        chain,
        currency: order.currency as "ETH" | "USDC" | "USDT",
        to: order.deposit_address,
        amount: order.crypto_amount,
      });
      setTxHashInput(txHash);
      setStatusMsg("Transaction broadcast! Waiting 4s for block confirmation, then verifying on-chain...");
      await new Promise((r) => setTimeout(r, 4000));
      await confirmPayment(txHash);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Wallet transaction cancelled or failed.");
    } finally {
      setWalletPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center text-sm text-[var(--fg-muted)]">
        Loading invoice...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-semibold">Invoice not found</h1>
        <Link href="/pricing" className="text-sm underline">
          Back to pricing
        </Link>
      </div>
    );
  }

  const isEvm = ["ETH", "USDC", "USDT"].includes(order.currency);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 sm:p-9 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[var(--fg-muted)]">Invoice {order.id}</p>
            <h1 className="text-2xl font-semibold tracking-tight mt-0.5">{planName}</h1>
          </div>
          {order.status === "paid" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed On-Chain
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" /> Awaiting on-chain payment
            </span>
          )}
        </div>

        {order.status === "paid" && order.issued_api_key ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-3">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Payment verified on-chain — Your live API key is ready
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3.5 py-2.5 font-mono text-xs break-all">
                <span>{order.issued_api_key}</span>
                <button
                  onClick={() => copy(order.issued_api_key!, "key")}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {copiedField === "key" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copiedField === "key" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--fg-muted)]">
                <span>
                  Tx: <span className="font-mono">{order.tx_hash?.slice(0, 20)}...</span>
                </span>
                {explorerUrl && (
                  <a
                    href={explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--brand-violet)] hover:underline"
                  >
                    View on Explorer <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {emailSent && order.email && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Mail className="h-3 w-3" /> Sent to {order.email}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-950 text-zinc-200 p-4 font-mono text-xs overflow-x-auto">
              <pre>{`export ANTHROPIC_BASE_URL="${typeof window !== "undefined" ? window.location.origin : "https://inkflow.trade"}"
export ANTHROPIC_AUTH_TOKEN="${order.issued_api_key}"
claude`}</pre>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href={`/usage?key=${encodeURIComponent(order.issued_api_key)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-fg)]"
              >
                Inspect key usage <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-medium hover:bg-[var(--bg-subtle)]"
              >
                Go to Dashboard
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {isEvm && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--fg-muted)]">Select payment network</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live RPC Verifier
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {EVM_NETWORKS.map((net) => (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => setChain(net.id as EvmChainKey)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        chain === net.id
                          ? "border-[var(--brand-violet)] bg-[var(--brand-violet)]/10 text-[var(--brand-violet)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {net.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[var(--bg-subtle)] p-5 space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--fg-muted)]">Amount due</span>
                <span className="font-mono font-semibold text-lg">
                  {order.crypto_amount} {order.currency}{" "}
                  <span className="text-xs font-normal text-[var(--fg-muted)]">
                    (${order.amount_usd.toFixed(2)})
                  </span>
                </span>
              </div>

              <div>
                <div className="text-xs text-[var(--fg-muted)] mb-1.5">
                  Send exact {order.currency} to treasury address
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-xs break-all">
                  <span>{order.deposit_address}</span>
                  <button
                    onClick={() => copy(order.deposit_address, "addr")}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs cursor-pointer"
                  >
                    {copiedField === "addr" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedField === "addr" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            </div>

            {isEvm && (
              <button
                type="button"
                onClick={payWithWallet}
                disabled={walletPaying || confirming}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--brand-violet)] to-[var(--brand-blue)] py-3 text-sm font-medium text-white hover:opacity-95 disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Wallet className="h-4 w-4" />
                {walletPaying
                  ? "Waiting for wallet signature..."
                  : `Pay ${order.crypto_amount} ${order.currency} with Wallet (1-Click)`}
              </button>
            )}

            {statusMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                {statusMsg}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--fg-muted)]">
                Or paste transaction hash manually (verified via {isEvm ? EVM_NETWORKS.find((n) => n.id === chain)?.label : order.currency} RPC)
              </label>
              <input
                type="text"
                value={txHashInput}
                onChange={(e) => {
                  setTxHashInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="0x..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-[var(--brand-violet)]"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              onClick={() => confirmPayment()}
              disabled={confirming || walletPaying}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {confirming ? "Verifying on-chain..." : "Verify Payment On-Chain & Issue Key"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CheckoutQueryPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Loading invoice...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}
