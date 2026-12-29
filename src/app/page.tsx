"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Copy, Wallet, Code2 } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { useApp } from "@/components/AppProvider";
import {
  HeroHoloArches,
  OrbitalRings,
  UsageDonutRing,
  CtaInfinityRibbon,
  Reveal,
  ToolIcon,
} from "@/components/HolographicArtwork";

const TOOLS = [
  "Codex",
  "Claude Code",
  "Cursor",
  "Cline",
  "Roo Code",
  "Windsurf",
  "VS Code",
];

const COINS = ["USDT", "USDC", "BTC", "ETH", "SOL", "TON"];

const MINING_TIERS = [
  { hold: "$50", weekly: "$50.00", pct: 22 },
  { hold: "$100", weekly: "$100.00", pct: 40 },
  { hold: "$200", weekly: "$200.00", pct: 68 },
  { hold: "$350", weekly: "$350.00", pct: 95 },
];

type SnippetTab = "claude" | "codex" | "openai";

export default function HomePage() {
  const { lang, user, refreshUser, privyEnabled, openLogin } = useApp();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [copiedCa, setCopiedCa] = useState(false);
  const [tab, setTab] = useState<SnippetTab>("claude");
  const [walletBusy, setWalletBusy] = useState(false);
  const [liveMined, setLiveMined] = useState(14.2841);

  useEffect(() => {
    const iv = setInterval(() => {
      setLiveMined((v) => +(v + 0.0004).toFixed(4));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  const origin = typeof window !== "undefined" ? window.location.origin : BRAND.apiBaseUrl;

  const snippets: Record<SnippetTab, { title: string; code: string }> = {
    claude: {
      title: "~/PROJECT — ZSH",
      code: `export ANTHROPIC_BASE_URL="${origin}"
export ANTHROPIC_AUTH_TOKEN="sk-ink-your-api-key"
claude`,
    },
    codex: {
      title: "~/.CODEX/CONFIG.TOML",
      code: `model = "gpt-5.4"
model_provider = "inkflow"

[model_providers.inkflow]
base_url = "${origin}/v1"
env_key = "INKFLOW_API_KEY"
wire_api = "responses"`,
    },
    openai: {
      title: "INDEX.TS — OPENAI SDK",
      code: `const client = new OpenAI({
  baseURL: "${origin}/v1",
  apiKey: "sk-ink-your-api-key",
});`,
    },
  };

  const copySnippet = () => {
    navigator.clipboard.writeText(snippets[tab].code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const quickConnectWallet = async () => {
    if (privyEnabled) {
      openLogin();
      return;
    }
    setWalletBusy(true);
    try {
      const eth = (window as unknown as {
        ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };
      }).ethereum;
      if (!eth) {
        router.push("/login");
        return;
      }
      const accts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const address = accts?.[0];
      if (!address) return;
      const nr = await fetch(`/api/auth/wallet/nonce?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const nd = await nr.json();
      if (!nr.ok || !nd.message) return;
      const signature = (await eth.request({ method: "personal_sign", params: [nd.message, address] })) as string;
      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, message: nd.message, signature }),
      });
      if (res.ok) {
        await refreshUser();
        router.push("/credits");
      }
    } finally {
      setWalletBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 px-2 pt-2.5 pb-1 md:gap-3 md:px-3 md:pt-3">
      {/* 1. HERO BENTO PANEL */}
      <section className="bento-panel relative overflow-hidden px-6 py-8 sm:px-10 sm:py-12 md:px-14 md:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 h-[420px] w-[420px] rounded-full opacity-25 blur-3xl"
          style={{
            background: "radial-gradient(circle, #00C2FF 0%, #5B4BFF 55%, transparent 75%)",
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/credits"
            className="group inline-flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--bg-card)]/90 pl-1.5 pr-3.5 py-1.5 hover:border-[var(--brand-violet)]/50 transition-colors"
          >
            <span className="rounded-full bg-gradient-to-r from-[#5B4BFF] to-[#00B8FF] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-white">
              {BRAND.tokenChain} L2
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-muted)] group-hover:text-[var(--fg)] transition-colors">
              {lang === "zh"
                ? `新上线 · 在 ${BRAND.tokenChain} 上挖免费 API 额度`
                : `New · Mine free API credits on ${BRAND.tokenChain}`}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--brand-violet)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>

          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]/80 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span>10 Frontier Models · Unified /v1</span>
          </div>
        </div>

        <div className="mt-10 md:mt-14 grid grid-cols-1 lg:grid-cols-12 items-center gap-10">
          <div className="lg:col-span-7">
            <h1 className="display-hero font-bold uppercase text-[56px] sm:text-[78px] md:text-[98px] lg:text-[108px] text-[var(--fg)]">
              {lang === "zh" ? (
                <>
                  一把密钥。
                  <br />
                  全系模型。
                </>
              ) : (
                <>
                  ONE KEY.
                  <br />
                  EVERY
                  <br />
                  MODEL.
                </>
              )}
            </h1>
          </div>

          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <HeroHoloArches />
          </div>
        </div>

        <div className="mt-12 md:mt-16 border-t border-[var(--border)] pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7 grid grid-cols-3 gap-6">
            <div>
              <span className="font-mono text-[11px] text-[var(--brand-violet)]">01</span>
              <div className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight">3</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)] leading-snug">
                API
                <br />
                protocols
              </div>
            </div>
            <div>
              <span className="font-mono text-[11px] text-[var(--brand-violet)]">02</span>
              <div className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight">7</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)] leading-snug">
                Agent tools
                <br />
                supported
              </div>
            </div>
            <div>
              <span className="font-mono text-[11px] text-[var(--brand-violet)]">03</span>
              <div className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight">
                {BRAND.sellerSharePct}%
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)] leading-snug">
                Seller
                <br />
                revenue share
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col lg:items-end gap-5">
            <p className="text-sm sm:text-[15px] text-[var(--fg-muted)] leading-relaxed lg:text-right max-w-md">
              {lang === "zh"
                ? "一个 API 连接 Codex、Claude Code 及所有 /v1 客户端。配置极简，用量透明，持币即挖免费额度。"
                : "A single API for Codex, Claude Code, and anything that speaks /v1. Simple to set up, clear on spend, mine free tokens."}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/free-chat"
                className="group inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 transition-all"
              >
                <span>{lang === "zh" ? "立即试用" : "Try now"}</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-6 py-3 text-sm font-medium hover:bg-[var(--bg-subtle)] transition-colors"
              >
                {lang === "zh" ? "查看套餐" : "View plans"}
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {BRAND.tokenSymbol} Live
            </span>
            <span className="text-[var(--fg-muted)]">CA ({BRAND.tokenChain}):</span>
            <strong className="text-[var(--fg)] break-all">{BRAND.tokenAddress}</strong>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(BRAND.tokenAddress);
                setCopiedCa(true);
                setTimeout(() => setCopiedCa(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[11px] hover:border-[var(--fg)] cursor-pointer transition-colors"
            >
              {copiedCa ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {copiedCa ? "Copied" : "Copy CA"}
            </button>
            <a
              href={BRAND.tokenBuyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
            >
              Buy {BRAND.tokenSymbol} <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>
      <Reveal>
        <section className="bento-panel px-6 py-5 sm:px-10 flex flex-col md:flex-row md:items-center gap-4 md:gap-8 overflow-hidden">
          <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
            Works with the tools you already use
          </span>
          <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <div className="animate-marquee gap-10">
              {[...TOOLS, ...TOOLS, ...TOOLS].map((tool, i) => (
                <div
                  key={`${tool}-${i}`}
                  className="inline-flex items-center gap-2.5 pr-10 font-mono text-xs uppercase tracking-[0.08em] text-[var(--fg)]/80"
                >
                  <ToolIcon name={tool} />
                  <span>{tool}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </Reveal>

      {/* 3. DARK STATEMENT PANEL */}
      <Reveal>
        <section className="ink-dark-panel rounded-[24px] md:rounded-[28px] text-white px-6 py-12 sm:px-10 sm:py-16 md:px-14 md:py-20">
          <h2 className="display-hero font-bold uppercase text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] max-w-5xl">
            EVERY FRONTIER
            <br />
            MODEL. ONE
            <br />
            ENDPOINT.
          </h2>
          <div className="mt-16 md:mt-24 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <span className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--brand-violet)]">
              ( Why {BRAND.name} )
            </span>
            <p className="font-mono text-xs sm:text-[13px] uppercase tracking-[0.05em] leading-relaxed text-white/70 max-w-md sm:text-right">
              One OpenAI- and Anthropic-compatible API for GPT and Claude. Keep the tools you already use, switch models with a single string, and see exactly what every key spends.
            </p>
          </div>
        </section>
      </Reveal>

      {/* 4. EXPLORE THE PLATFORM — ORBITAL RINGS + 4 ROWS */}
      <Reveal>
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 md:gap-3">
          <div className="bento-panel lg:col-span-5 p-8 sm:p-10 md:p-12 flex flex-col justify-between gap-10">
            <div className="py-4">
              <OrbitalRings />
            </div>
            <h2 className="display-title font-bold uppercase text-4xl sm:text-5xl">
              EXPLORE THE
              <br />
              PLATFORM
            </h2>
          </div>

          <div className="bento-panel lg:col-span-7 divide-y divide-[var(--border)] overflow-hidden">
            {[
              {
                num: "01",
                title: "UNIFIED API",
                desc: "RESPONSES, CHAT COMPLETIONS AND ANTHROPIC MESSAGES ON ONE KEY",
                href: "/docs",
              },
              {
                num: "02",
                title: "MINE CREDITS",
                desc: `HOLD ${BRAND.tokenSymbol} ON ${BRAND.tokenChain.toUpperCase()} AND EARN API CREDITS EVERY SECOND`,
                href: "/credits",
              },
              {
                num: "03",
                title: "SELL SPARE CAPACITY",
                desc: "CONNECT AN AI ACCOUNT AND EARN FROM EVERY REQUEST IT SERVES",
                href: "/seller",
              },
              {
                num: "04",
                title: "FREE CHAT",
                desc: "TRY A FRONTIER MODEL IN YOUR BROWSER, NO ACCOUNT NEEDED",
                href: "/free-chat",
              },
            ].map((item) => (
              <Link
                key={item.num}
                href={item.href}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-7 sm:px-9 sm:py-8 hover:bg-[var(--bg-subtle)]/70 transition-colors"
              >
                <div className="flex items-center gap-6 sm:gap-8">
                  <span className="font-mono text-xs text-[var(--brand-violet)]">{item.num}</span>
                  <h3 className="display-title font-semibold text-xl sm:text-2xl uppercase">
                    {item.title}
                  </h3>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-5 sm:max-w-[260px]">
                  <p className="font-mono text-[10px] leading-relaxed tracking-[0.06em] text-[var(--fg-muted)]">
                    {item.desc}
                  </p>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-[var(--brand-violet)] transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </Reveal>

      {/* 5. TWO PROTOCOLS (DARK TERMINAL) + USAGE DONUT RING */}
      <Reveal>
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 md:gap-3">
          <div className="ink-dark-panel lg:col-span-8 rounded-[24px] md:rounded-[28px] text-white p-7 sm:p-10 md:p-12 flex flex-col justify-between gap-8">
            <div className="space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-blue)]">
                One API
              </span>
              <h2 className="display-title font-bold uppercase text-4xl sm:text-5xl md:text-[56px]">
                TWO PROTOCOLS.
                <br />
                ZERO GLUE CODE.
              </h2>
              <p className="text-sm sm:text-[15px] text-white/65 max-w-lg">
                Responses, Chat Completions and Anthropic Messages under one base URL and one key.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/35 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: "claude", label: "Claude Code" },
                      { id: "codex", label: "Codex" },
                      { id: "openai", label: "OpenAI SDK" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      className={`rounded-md px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer ${
                        tab === t.id
                          ? "bg-white/15 text-white"
                          : "text-white/50 hover:text-white/80"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--brand-mint)]">
                    <span className="size-1.5 rounded-full bg-[var(--brand-mint)] animate-pulse" />
                    LIVE
                  </span>
                  <button
                    onClick={copySnippet}
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 font-mono text-[10px] text-white/80 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="h-3 w-3 text-[var(--brand-mint)]" /> : <Copy className="h-3 w-3" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <pre className="p-5 font-mono text-xs sm:text-[13px] leading-relaxed text-white/90 overflow-x-auto">
                <code>{snippets[tab].code}</code>
              </pre>
            </div>
          </div>

          <Link
            href="/usage"
            className="bento-panel lg:col-span-4 p-7 sm:p-10 flex flex-col justify-between gap-10 hover:border-[var(--brand-violet)]/50 transition-colors group"
          >
            <div className="space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Usage
              </span>
              <h2 className="display-title font-bold uppercase text-3xl sm:text-4xl">
                ALWAYS KNOW
                <br />
                WHAT&apos;S LEFT.
              </h2>
              <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
                Every key reports its remaining budget and rolling limits.
              </p>
            </div>

            <div className="pt-2">
              <UsageDonutRing percent={72} />
            </div>
          </Link>
        </section>
      </Reveal>

      {/* 6. PAY IN CRYPTO + TRY IT BEFORE YOU BUY IT */}
      <Reveal>
        <section className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
          <div className="bento-panel p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Checkout
              </span>
              <h2 className="display-title font-bold uppercase text-3xl sm:text-4xl">
                PAY IN CRYPTO.
              </h2>
              <p className="text-sm text-[var(--fg-muted)] max-w-md">
                Pick a plan, pay the invoice, and your key appears the moment it confirms.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {COINS.map((c) => (
                <Link
                  key={c}
                  href="/pricing"
                  className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-1.5 font-mono text-xs font-medium tracking-wider hover:border-[var(--brand-violet)] hover:text-[var(--brand-violet)] transition-colors"
                >
                  {c}
                </Link>
              ))}
            </div>
          </div>

          <Link
            href="/free-chat"
            className="bento-panel p-7 sm:p-10 flex flex-col justify-between gap-8 group hover:border-[var(--brand-violet)]/50 transition-colors"
          >
            <div className="space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-violet)]">
                Try now
              </span>
              <h2 className="display-title font-bold uppercase text-3xl sm:text-4xl">
                TRY IT BEFORE
                <br />
                YOU BUY IT.
              </h2>
              <p className="text-sm text-[var(--fg-muted)] max-w-md">
                Chat with a frontier model right in your browser. No account.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] font-medium text-[var(--fg)] group-hover:text-[var(--brand-violet)] transition-colors">
              <span>Start chatting</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </Link>
        </section>
      </Reveal>

      {/* 7. HOLD TOKENS. MINE CREDITS. */}
      <Reveal>
        <section className="bento-panel p-7 sm:p-10 md:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-violet)]">
              Built on {BRAND.tokenChain}
            </span>
            <h2 className="display-title font-bold uppercase text-4xl sm:text-5xl md:text-[54px]">
              HOLD TOKENS.
              <br />
              MINE CREDITS.
            </h2>
            <p className="text-sm sm:text-[15px] text-[var(--fg-muted)] leading-relaxed">
              Hold the {BRAND.name} token on {BRAND.tokenChain} and it earns credits every second — claim them whenever you like. Your first claim creates your API key, and every claim after tops it up. Each wallet holds up to ${BRAND.miningMaxUnclaimedUsd} unclaimed, then pauses until you claim.
            </p>

            <ol className="space-y-2.5 text-sm">
              <li className="flex items-center gap-3">
                <span className="font-mono text-xs text-[var(--brand-violet)]">01</span>
                <span>Connect your wallet</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="font-mono text-xs text-[var(--brand-violet)]">02</span>
                <span>Watch credits add up</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="font-mono text-xs text-[var(--brand-violet)]">03</span>
                <span>Claim them to your API key</span>
              </li>
            </ol>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/credits"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
              >
                Start mining
              </Link>
              <a
                href={BRAND.tokenBuyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-violet)]/40 bg-[var(--brand-violet)]/10 px-5 py-3 text-sm font-medium text-[var(--brand-violet)] hover:bg-[var(--brand-violet)]/20 transition-colors"
              >
                Buy {BRAND.tokenSymbol}
              </a>
              <button
                onClick={quickConnectWallet}
                disabled={walletBusy}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-5 py-3 text-sm font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                {walletBusy ? "Connecting..." : user?.wallet_address ? "Wallet connected" : "Connect wallet"}
              </button>
            </div>

            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Read-only. You sign a free message — no transaction, no gas.
            </p>
          </div>

          <div className="lg:col-span-6 rounded-[22px] bg-[var(--bg-subtle)] border border-[var(--border)]/70 p-6 sm:p-7 space-y-3">
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
                What you could earn
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live: ${liveMined.toFixed(4)}
              </span>
            </div>

            {MINING_TIERS.map((t) => (
              <div
                key={t.hold}
                className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]/70 px-5 py-4 flex items-center gap-4 hover:border-[var(--brand-violet)]/50 transition-colors"
              >
                <div className="shrink-0 text-sm">
                  <span className="text-[var(--fg-muted)]">Hold </span>
                  <span className="font-semibold">{t.hold}</span>
                </div>
                <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--brand-violet)] to-[var(--brand-blue)] transition-all duration-700"
                    style={{ width: `${t.pct}%` }}
                  />
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-lg font-bold tracking-tight tabular-nums">{t.weekly}</div>
                  <div className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
                    PER WEEK
                  </div>
                </div>
              </div>
            ))}

            <p className="pt-2 font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--fg-muted)]">
              {BRAND.tokenSymbol} live on {BRAND.tokenChain} ({BRAND.tokenAddress.slice(0, 6)}...{BRAND.tokenAddress.slice(-4)}) · ${BRAND.miningMinHoldUsd} minimum · ${BRAND.miningMaxUnclaimedUsd} max unclaimed per wallet
            </p>
          </div>
        </section>
      </Reveal>

      {/* 8. SELL YOUR SPARE AI CAPACITY */}
      <Reveal>
        <section className="bento-panel p-7 sm:p-10 md:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 rounded-[22px] bg-[var(--bg-subtle)] border border-[var(--border)]/70 p-6 space-y-3">
            <span className="block font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-muted)] mb-2">
              Connected accounts
            </span>

            {[
              { name: "Claude Code", icon: "Claude Code" },
              { name: "ChatGPT", icon: "Codex" },
              { name: "Gemini", icon: "Cursor" },
            ].map((acct) => (
              <div
                key={acct.name}
                className="flex items-center justify-between rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]/70 px-5 py-4"
              >
                <div className="flex items-center gap-3 font-medium text-sm">
                  <ToolIcon name={acct.icon} />
                  <span>{acct.name}</span>
                </div>
                <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-emerald-600 dark:text-emerald-400">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                  </span>
                  SERVING
                </span>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-gradient-to-br from-[#5B4BFF] to-[#00B8FF] text-white p-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/80">
                  Your share
                </div>
                <div className="mt-2 text-3xl font-bold tracking-tight">
                  {BRAND.sellerSharePct}%
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]/70 p-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-muted)]">
                  Cash out
                </div>
                <div className="mt-2 text-sm font-semibold">Daily, to your wallet</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--brand-violet)]">
              Marketplace
            </span>
            <h2 className="display-title font-bold uppercase text-4xl sm:text-5xl md:text-[54px]">
              SELL YOUR
              <br />
              SPARE
              <br />
              AI CAPACITY.
            </h2>
            <p className="text-sm sm:text-[15px] text-[var(--fg-muted)] leading-relaxed max-w-md">
              Connect a Claude Code, ChatGPT or Gemini account. You earn {BRAND.sellerSharePct}% of what buyers pay for every request it serves.
            </p>
            <Link
              href="/seller"
              className="group inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
            >
              <span>Start selling</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </section>
      </Reveal>

      {/* 9. UP AND RUNNING IN THREE STEPS */}
      <Reveal>
        <section className="bento-panel p-7 sm:p-10 md:p-14 space-y-10">
          <h2 className="display-title font-bold uppercase text-4xl sm:text-5xl">
            UP AND RUNNING IN THREE STEPS.
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            {[
              {
                num: "01",
                title: "Choose a plan",
                desc: "OpenAI or Claude, 2x to 20x usage, for as many months as you like.",
              },
              {
                num: "02",
                title: "Pay with crypto",
                desc: `Or hold ${BRAND.tokenSymbol} on ${BRAND.tokenChain} and mine credits — your first claim creates your key.`,
              },
              {
                num: "03",
                title: "Point your agent",
                desc: "Set the base URL and key in Codex or Claude Code. Done.",
              },
            ].map((s) => (
              <div
                key={s.num}
                className="rounded-2xl border border-[var(--border)]/70 bg-[var(--bg-subtle)]/50 p-6 space-y-3"
              >
                <span className="font-mono text-xs text-[var(--brand-violet)]">{s.num}</span>
                <h3 className="text-lg font-semibold">{s.title}</h3>
                <p className="text-sm text-[var(--fg-muted)] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      {/* 10. VIBRANT INK INDIGO-CYAN CTA BANNER WITH ANIMATED FLOW WAVE */}
      <Reveal>
        <section className="relative overflow-hidden rounded-[24px] md:rounded-[28px] bg-gradient-to-br from-[#14132C] via-[#4638FF] to-[#00B8FF] text-white px-7 py-12 sm:px-10 sm:py-16 md:px-14 md:py-20">
          <div className="relative z-10 max-w-2xl space-y-6">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-white/80">
              Start free. Upgrade when you&apos;re ready.
            </p>
            <h2 className="display-hero font-bold uppercase text-4xl sm:text-6xl md:text-[72px]">
              SHIP WITH
              <br />
              EVERY MODEL.
            </h2>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/pricing"
                className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#111113] hover:bg-white/90 transition-colors"
              >
                <span>Get your key</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 backdrop-blur-sm px-6 py-3 text-sm font-medium text-white hover:bg-white/20 transition-colors"
              >
                <Code2 className="h-4 w-4" />
                <span>Read the docs</span>
              </Link>
            </div>
          </div>

          <div className="hidden md:block absolute -right-10 top-1/2 -translate-y-1/2">
            <CtaInfinityRibbon />
          </div>
        </section>
      </Reveal>
    </div>
  );
}
