"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Mail, ArrowRight, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

export default function LoginPage() {
  const router = useRouter();
  const { user, privyEnabled, privyReady, openLogin, refreshUser, getStoredReferral } = useApp();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          mode,
          referralCode: getStoredReferral(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Auth failed");
      await refreshUser();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  const handleWalletAuth = async () => {
    setError("");
    setLoading(true);
    try {
      if (!window.ethereum) {
        throw new Error("No browser wallet detected. Install MetaMask or Rabby to continue.");
      }
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const address = accounts[0];
      const nonceRes = await fetch(`/api/auth/wallet/nonce?address=${encodeURIComponent(address)}`, {
        cache: "no-store",
      });
      const nonceData = await nonceRes.json();
      if (!nonceRes.ok || !nonceData.message) {
        throw new Error(nonceData.error || "Failed to fetch sign-in challenge");
      }
      const message = nonceData.message;
      const signature = (await window.ethereum.request({
        method: "personal_sign",
        params: [message, address],
      })) as string;

      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          message,
          signature,
          referralCode: getStoredReferral(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Wallet sign in failed");
      await refreshUser();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet error");
    } finally {
      setLoading(false);
    }
  };

  if (privyEnabled) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-8 space-y-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--brand-violet)] mb-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              Powered by Privy
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Sign in to {BRAND.name}
            </h1>
            <p className="text-sm text-[var(--fg-muted)] mt-1">
              Connect any EVM wallet, email, Google, or X. Embedded Ink wallet is created automatically if you don&apos;t have one.
            </p>
          </div>

          <button
            type="button"
            disabled={!privyReady}
            onClick={openLogin}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Wallet className="h-4 w-4" />
            {privyReady ? "Continue with Privy" : "Loading Privy..."}
            <ArrowRight className="h-4 w-4" />
          </button>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-8 space-y-6">
        <div>
          <p className="text-xs font-mono text-[var(--fg-muted)] mb-1">( Account )</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "register" ? `Create your ${BRAND.name} account` : `Sign in to ${BRAND.name}`}
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Manage API keys, mine credits, sell spare capacity, and track affiliate earnings.
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-[var(--bg-subtle)] p-1 text-sm">
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-lg py-2 font-medium transition-colors cursor-pointer ${
              mode === "register" ? "bg-[var(--bg)] shadow-xs text-[var(--fg)]" : "text-[var(--fg-muted)]"
            }`}
          >
            Sign up
          </button>
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-lg py-2 font-medium transition-colors cursor-pointer ${
              mode === "login" ? "bg-[var(--bg)] shadow-xs text-[var(--fg)]" : "text-[var(--fg-muted)]"
            }`}
          >
            Sign in
          </button>
        </div>

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--fg)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--fg)]"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Mail className="h-4 w-4" />
            {loading ? "Working..." : mode === "register" ? "Continue with Email" : "Sign in with Email"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-[var(--border)]" />
          <span className="bg-[var(--bg-card)] px-3 text-xs text-[var(--fg-muted)] absolute">or</span>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleWalletAuth()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Wallet className="h-4 w-4" />
            Sign in with EVM Wallet (SIWE)
          </button>
        </div>
      </div>
    </div>
  );
}
