"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { InkflowMark } from "./HolographicArtwork";

export function Footer() {
  const [health, setHealth] = useState<{ ok: boolean; ms: number } | null>(null);

  useEffect(() => {
    const t0 = performance.now();
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok) setHealth({ ok: true, ms: Math.max(1, Math.round(performance.now() - t0)) });
        else setHealth({ ok: false, ms: 0 });
      })
      .catch(() => setHealth({ ok: false, ms: 0 }));
  }, []);

  return (
    <div className="px-2 pb-2 pt-2 md:px-3 md:pb-3 md:pt-3">
      <footer className="bento-panel overflow-hidden pt-12 pb-10 md:pt-16 md:pb-12">
        <div className="px-6 sm:px-10 md:px-14">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5 space-y-4">
              <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-base">
                <InkflowMark size={28} />
                <span>{BRAND.name}</span>
              </Link>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)] leading-relaxed max-w-xs">
                One key for every frontier model. Built for Codex, Claude Code, and everything that speaks /v1.
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Product
              </h4>
              <ul className="space-y-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                <li><Link href="/free-chat" className="hover:text-[var(--fg)] transition-colors">Try now</Link></li>
                <li><Link href="/pricing" className="hover:text-[var(--fg)] transition-colors">Pricing</Link></li>
                <li><Link href="/credits" className="hover:text-[var(--fg)] transition-colors">Earn credits</Link></li>
                <li><Link href="/market" className="hover:text-[var(--fg)] transition-colors">Marketplace</Link></li>
                <li><Link href="/seller" className="hover:text-[var(--fg)] transition-colors">Sell</Link></li>
                <li><Link href="/chat" className="hover:text-[var(--fg)] transition-colors">Chats</Link></li>
                <li><Link href="/dashboard" className="hover:text-[var(--fg)] transition-colors">Dashboard</Link></li>
                <li><Link href="/usage" className="hover:text-[var(--fg)] transition-colors">Usage</Link></li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Developers
              </h4>
              <ul className="space-y-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                <li><Link href="/docs" className="hover:text-[var(--fg)] transition-colors">Docs</Link></li>
                <li><Link href="/docs#codex" className="hover:text-[var(--fg)] transition-colors">Codex</Link></li>
                <li><Link href="/docs#claude-code" className="hover:text-[var(--fg)] transition-colors">Claude Code</Link></li>
                <li className="inline-flex items-center gap-2">
                  <a href="/api/health" target="_blank" rel="noreferrer" className="hover:text-[var(--fg)] transition-colors">
                    Status
                  </a>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] ${
                      health === null
                        ? "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
                        : health.ok
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-red-500/15 text-red-600 dark:text-red-400"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        health === null ? "bg-zinc-400" : health.ok ? "bg-emerald-500" : "bg-red-500"
                      }`}
                    />
                    {health === null ? "CHECK" : health.ok ? `LIVE · ${health.ms}ms` : "DEGRADED"}
                  </span>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Community
              </h4>
              <ul className="space-y-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                <li className="flex items-center gap-2">
                  <a
                    href={BRAND.xUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="X"
                    title={BRAND.xHandle}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg-muted)] hover:border-[var(--fg)] hover:text-[var(--fg)] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  </a>
                  <a
                    href={BRAND.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GitHub"
                    title="GitHub"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg-muted)] hover:border-[var(--fg)] hover:text-[var(--fg)] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
                    </svg>
                  </a>
                </li>
                <li><Link href="/affiliates" className="hover:text-[var(--fg)] transition-colors">Affiliates</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--border)] pt-6 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)]">
            <p>© {new Date().getFullYear()} {BRAND.name}</p>
            <p>Inference for every model</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
