"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Tag, ArrowRight, Sparkles } from "lucide-react";
import { CRYPTO_CURRENCIES, PLANS } from "@/lib/plans";
import { BRAND } from "@/lib/brand";
import { useApp } from "@/components/AppProvider";

export default function PricingPage() {
  const router = useRouter();
  const { user, getStoredReferral } = useApp();
  const [tier, setTier] = useState<"both" | "openai" | "claude">("both");
  const [months, setMonths] = useState(1);
  const [currency, setCurrency] = useState<string>("USDT");
  const [email, setEmail] = useState(user?.email || "");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount_pct: number } | null>(null);
  const [promoMsg, setPromoMsg] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const visiblePlans = PLANS.filter((p) => p.tier === tier);

  const applyPromo = async () => {
    setPromoMsg("");
    const res = await fetch("/api/promo/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: promoInput }),
    });
    const data = await res.json();
    if (res.ok && data.valid) {
      setAppliedPromo({ code: data.code, discount_pct: data.discount_pct });
      setPromoMsg(`Applied ${data.code}: ${data.discount_pct}% off`);
    } else {
      setAppliedPromo(null);
      setPromoMsg(data.error || "Invalid promo code");
    }
  };

  const startCheckout = async (planId: string) => {
    setSubmittingId(planId);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          months,
          currency,
          email: email || undefined,
          promoCode: appliedPromo?.code,
          referralCode: getStoredReferral(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");
      router.push(`/checkout?id=${encodeURIComponent(data.id)}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create invoice");
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-10">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-mono text-[var(--fg-muted)]">( Pricing )</p>
        <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight">Pick your plan.</h1>
        <p className="text-sm sm:text-base text-[var(--fg-muted)]">
          Choose a plan and how many months you want, then pay in crypto. Your API key is issued the moment the payment confirms.
        </p>
      </div>

      {/* Controls Bar */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-subtle)]/60 p-6 grid grid-cols-1 gap-5 md:grid-cols-12 items-end">
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">Duration</label>
          <select
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m} {m === 1 ? "month" : "months"}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">Pay with</label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none"
          >
            {CRYPTO_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.network}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
            Email for key (optional)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
            Promo code (try LAUNCH20)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="LAUNCH20"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm uppercase outline-none"
            />
            <button
              type="button"
              onClick={applyPromo}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Apply
            </button>
          </div>
          {promoMsg && (
            <p className="text-[11px] mt-1 text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Tag className="h-3 w-3" /> {promoMsg}
            </p>
          )}
        </div>
      </div>

      {/* Tier Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] p-1 text-sm">
          {[
            { id: "both", label: "OpenAI + Claude" },
            { id: "openai", label: "OpenAI" },
            { id: "claude", label: "Claude" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTier(t.id as "both" | "openai" | "claude")}
              className={`rounded-full px-5 py-2 font-medium transition-colors cursor-pointer ${
                tier === t.id
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Link
          href="/credits"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
          Hold {BRAND.tokenSymbol}? Mine free credits instead <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {visiblePlans.map((plan) => {
          const discount = appliedPromo?.discount_pct || 0;
          const unitPrice = Number((plan.monthlyPriceUsd * (1 - discount / 100)).toFixed(2));
          const totalPrice = Number((unitPrice * months).toFixed(2));

          return (
            <div
              key={plan.id}
              className={`rounded-3xl border p-7 flex flex-col justify-between gap-8 ${
                plan.popular
                  ? "border-[var(--fg)] bg-[var(--bg-card)] shadow-sm"
                  : "border-[var(--border)] bg-[var(--bg-card)]"
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs font-medium">
                    {plan.badge}
                  </span>
                  {plan.popular && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Most popular
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-xl font-semibold">{plan.name}</h2>
                  <p className="text-sm text-[var(--fg-muted)] mt-1.5 leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                <div className="pt-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-semibold tracking-tight">${unitPrice.toFixed(2)}</span>
                    <span className="text-sm text-[var(--fg-muted)] line-through">
                      ${plan.regularPriceUsd.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--fg-muted)] mt-1">
                    / month · {months} {months === 1 ? "month" : "months"} total{" "}
                    <strong className="text-[var(--fg)]">${totalPrice.toFixed(2)}</strong>
                  </p>
                </div>

                <ul className="space-y-2 pt-3 border-t border-[var(--border)] text-xs text-[var(--fg-muted)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ${(plan.budgetUsd * months).toLocaleString()} total API budget
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ${plan.window5hUsd} / 5h & ${plan.window7dUsd} / 7d rolling windows
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Responses, Chat Completions & Anthropic Messages
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Instant sk-... key issued upon confirmation
                  </li>
                </ul>
              </div>

              <button
                onClick={() => startCheckout(plan.id)}
                disabled={submittingId === plan.id}
                className="w-full rounded-full bg-[var(--accent)] py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {submittingId === plan.id
                  ? "Creating invoice..."
                  : `Pay $${totalPrice.toFixed(2)} with ${currency}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
