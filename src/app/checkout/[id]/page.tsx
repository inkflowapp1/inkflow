"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { Check, Copy, CheckCircle2, Clock, ShieldCheck, ArrowRight } from "lucide-react";

interface OrderData {
  id: string;
  plan_id: string;
  months: number;
  amount_usd: number;
  currency: string;
  crypto_amount: number;
  deposit_address: string;
  status: string;
  tx_hash: string | null;
  issued_api_key: string | null;
  expires_at: number;
}

export default function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [planName, setPlanName] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [txHashInput, setTxHashInput] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadOrder = async () => {
    const res = await fetch(`/api/checkout/${id}`, { cache: "no-store" });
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

  const confirmPayment = async () => {
    setConfirming(true);
    try {
      const res = await fetch(`/api/checkout/${id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: txHashInput || undefined }),
      });
      if (res.ok) {
        await loadOrder();
      }
    } finally {
      setConfirming(false);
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

  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-7 sm:p-9 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[var(--fg-muted)]">Invoice {order.id}</p>
            <h1 className="text-2xl font-semibold tracking-tight mt-0.5">{planName}</h1>
          </div>
          {order.status === "paid" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" /> Awaiting payment
            </span>
          )}
        </div>

        {order.status === "paid" && order.issued_api_key ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-3">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Payment confirmed — Your live API key is ready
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
              <p className="text-xs text-[var(--fg-muted)]">
                Tx: <span className="font-mono">{order.tx_hash?.slice(0, 22)}...</span>
              </p>
            </div>

            <div className="rounded-2xl bg-zinc-950 text-zinc-200 p-4 font-mono text-xs overflow-x-auto">
              <pre>{`export ANTHROPIC_BASE_URL="${typeof window !== "undefined" ? window.location.origin : ""}"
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
                  Send exact {order.currency} to deposit address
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

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--fg-muted)]">
                Optional transaction hash (or leave blank to confirm in sandbox mode)
              </label>
              <input
                type="text"
                value={txHashInput}
                onChange={(e) => setTxHashInput(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono outline-none"
              />
            </div>

            <button
              onClick={confirmPayment}
              disabled={confirming}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {confirming ? "Verifying on-chain..." : "Confirm Payment & Issue API Key"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
