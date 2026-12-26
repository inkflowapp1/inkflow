"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, Wallet, ShieldCheck, AlertCircle, ExternalLink, Sparkles } from "lucide-react";
import { useApp } from "./AppProvider";
import { BRAND } from "@/lib/brand";

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  isMetaMask?: boolean;
  isRabby?: boolean;
  isCoinbaseWallet?: boolean;
  isOkxWallet?: boolean;
}

interface DiscoveredWallet {
  id: string;
  name: string;
  icon?: string;
  provider: Eip1193Provider;
}

interface Eip6963Detail {
  info: { uuid: string; name: string; icon?: string; rdns?: string };
  provider: Eip1193Provider;
}

export function WalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { refreshUser, getStoredReferral } = useApp();
  const router = useRouter();
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    setError(null);
    const found = new Map<string, DiscoveredWallet>();

    const onAnnounce = (ev: Event) => {
      const detail = (ev as CustomEvent<Eip6963Detail>).detail;
      if (!detail?.provider || !detail?.info?.name) return;
      const key = detail.info.rdns || detail.info.uuid || detail.info.name;
      if (!found.has(key)) {
        found.set(key, {
          id: key,
          name: detail.info.name,
          icon: detail.info.icon,
          provider: detail.provider,
        });
        setWallets(Array.from(found.values()));
      }
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    const timer = setTimeout(() => {
      const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
      if (eth && found.size === 0) {
        const name = eth.isRabby
          ? "Rabby Wallet"
          : eth.isOkxWallet
          ? "OKX Wallet"
          : eth.isCoinbaseWallet
          ? "Coinbase Wallet"
          : eth.isMetaMask
          ? "MetaMask"
          : "Browser Wallet";
        found.set("injected", { id: "injected", name, provider: eth });
        setWallets(Array.from(found.values()));
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
    };
  }, [open]);

  if (!open) return null;

  const connectWithProvider = async (w: DiscoveredWallet) => {
    setError(null);
    setBusyId(w.id);
    try {
      const accounts = (await w.provider.request({ method: "eth_requestAccounts" })) as string[];
      const address = accounts?.[0];
      if (!address) throw new Error("No wallet account selected.");

      const nr = await fetch(`/api/auth/wallet/nonce?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const nd = await nr.json();
      if (!nr.ok || !nd.message) throw new Error(nd.error || "Failed to get sign-in challenge.");

      const signature = (await w.provider.request({
        method: "personal_sign",
        params: [nd.message, address],
      })) as string;

      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          message: nd.message,
          signature,
          referralCode: getStoredReferral(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Wallet sign-in failed.");

      await refreshUser();
      onClose();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection cancelled.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[26px] border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--brand-violet)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              SIWE · Ink / EVM
            </div>
            <h2 className="text-xl font-semibold tracking-tight mt-0.5">Connect Wallet</h2>
            <p className="text-xs text-[var(--fg-muted)] mt-1">
              Sign a gas-free message to access your {BRAND.name} keys, mining &amp; payouts.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl p-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {wallets.length > 0 ? (
            wallets.map((w) => (
              <button
                key={w.id}
                onClick={() => connectWithProvider(w)}
                disabled={busyId !== null}
                className="w-full flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]/60 px-4 py-3 text-left hover:border-[var(--brand-violet)]/50 hover:bg-[var(--bg-subtle)] transition-all disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {w.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={w.icon} alt={w.name} className="h-7 w-7 rounded-lg" />
                  ) : (
                    <div className="h-7 w-7 rounded-lg bg-[var(--brand-violet)]/15 flex items-center justify-center text-[var(--brand-violet)]">
                      <Wallet className="h-4 w-4" />
                    </div>
                  )}
                  <span className="text-sm font-medium">{w.name}</span>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {busyId === w.id ? "Signing..." : "Detected"}
                </span>
              </button>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-subtle)]/50 p-4 text-center space-y-2.5">
              <p className="text-xs text-[var(--fg-muted)]">
                No browser EVM wallet detected. Open in MetaMask / Rabby browser or install an extension:
              </p>
              <div className="flex items-center justify-center gap-2">
                <a
                  href="https://metamask.io/download/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  MetaMask <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://rabby.io/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  Rabby <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end pt-3 border-t border-[var(--border)] text-xs">
          <Link
            href="/login"
            onClick={onClose}
            className="font-medium text-[var(--brand-violet)] hover:underline"
          >
            Sign in with Email →
          </Link>
        </div>
      </div>
    </div>
  );
}
