"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, Sun, Moon, LogOut, ArrowUpRight, Wallet } from "lucide-react";
import { useApp } from "./AppProvider";
import { BRAND } from "@/lib/brand";
import { InkflowMark } from "./HolographicArtwork";
import { WalletModal } from "./WalletModal";

export function Header() {
  const { lang, setLang, theme, toggleTheme, user, logout, privyEnabled, openLogin } = useApp();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  const handleConnect = () => {
    if (privyEnabled) {
      openLogin();
    } else {
      setWalletOpen(true);
    }
  };

  const navItems = [
    { href: "/pricing", label: lang === "zh" ? "定价" : "PRICING" },
    { href: "/credits", label: lang === "zh" ? "赚取额度" : "EARN CREDITS" },
    { href: "/market", label: lang === "zh" ? "交易市场" : "MARKETPLACE" },
    { href: "/docs", label: lang === "zh" ? "文档" : "DOCS" },
  ];

  const mobileExtras = [
    { href: "/seller", label: lang === "zh" ? "出售算力" : "SELL CAPACITY" },
    { href: "/usage", label: lang === "zh" ? "用量查询" : "USAGE" },
    { href: "/affiliates", label: lang === "zh" ? "联盟计划" : "AFFILIATES" },
  ];

  const shortIdentity = user?.wallet_address
    ? `${user.wallet_address.slice(0, 6)}...${user.wallet_address.slice(-4)}`
    : user?.email?.split("@")[0] || "";

  return (
    <>
      <header className="sticky top-0 z-40 bg-[var(--bg)]/85 backdrop-blur-md px-2 py-2 md:px-3 md:py-2.5">
        <div className="mx-auto flex h-14 md:h-16 items-center justify-between rounded-[20px] md:rounded-[24px] bg-[var(--bg-card)]/90 backdrop-blur-xl border border-[var(--border)]/70 px-4 sm:px-6 shadow-[0_1px_12px_rgba(0,0,0,0.03)]">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-base">
            <InkflowMark size={28} />
            <span>{BRAND.name}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7" aria-label="Main">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`font-mono text-[11px] tracking-[0.08em] transition-colors ${
                    active
                      ? "font-semibold text-[var(--brand-violet)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <button
              onClick={() => setLang(lang === "en" ? "zh" : "en")}
              className="rounded-lg px-2 py-1 font-mono text-[11px] text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title="Switch Language"
            >
              {lang === "en" ? "中文" : "EN"}
            </button>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] transition-colors cursor-pointer"
            >
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]/70 px-3 py-1.5 font-mono text-[11px] tracking-wider hover:border-[var(--brand-violet)]/40 transition-colors"
                >
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span>{shortIdentity}</span>
                </Link>
                <button
                  onClick={logout}
                  aria-label="Sign out"
                  className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                onClick={handleConnect}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]/70 px-3.5 py-2 font-mono text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--fg)] hover:border-[var(--brand-violet)]/50 hover:text-[var(--brand-violet)] transition-all cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 text-[var(--brand-violet)]" />
                <span>{lang === "zh" ? "连接钱包" : "CONNECT WALLET"}</span>
              </button>
            )}

            <Link
              href="/free-chat"
              className="group inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 font-mono text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--accent-fg)] hover:opacity-90 transition-all"
            >
              <span>{lang === "zh" ? "立即试用" : "TRY NOW"}</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          <div className="flex md:hidden items-center gap-1.5">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[10px]"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <span>{shortIdentity}</span>
              </Link>
            ) : (
              <button
                onClick={handleConnect}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--fg)] cursor-pointer"
              >
                <Wallet className="h-3 w-3 text-[var(--brand-violet)]" />
                <span>CONNECT</span>
              </button>
            )}
            <button
              onClick={() => setOpen(!open)}
              aria-label="Menu"
              className="rounded-lg p-2 text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <div className="md:hidden mt-2 rounded-[22px] border border-[var(--border)] bg-[var(--bg-card)]/95 backdrop-blur-xl px-4 py-4 space-y-1.5 shadow-lg">
            {[...navItems, ...mobileExtras].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 font-mono text-xs tracking-wider hover:bg-[var(--bg-subtle)]"
              >
                {item.label}
              </Link>
            ))}
            <div className="flex items-center justify-between pt-3 mt-2 border-t border-[var(--border)]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setLang(lang === "en" ? "zh" : "en")}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-mono text-xs"
                >
                  {lang === "en" ? "中文" : "EN"}
                </button>
                <button
                  onClick={toggleTheme}
                  className="rounded-lg border border-[var(--border)] p-1.5"
                >
                  {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex items-center gap-2">
                {user ? (
                  <button
                    onClick={() => {
                      logout();
                      setOpen(false);
                    }}
                    className="rounded-full border border-[var(--border)] px-3.5 py-1.5 font-mono text-xs"
                  >
                    SIGN OUT
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setOpen(false);
                      handleConnect();
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3.5 py-1.5 font-mono text-xs"
                  >
                    <Wallet className="h-3.5 w-3.5 text-[var(--brand-violet)]" />
                    CONNECT
                  </button>
                )}
                <Link
                  href="/free-chat"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-1.5 font-mono text-xs text-[var(--accent-fg)]"
                >
                  TRY NOW <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <WalletModal open={walletOpen} onClose={() => setWalletOpen(false)} />
    </>
  );
}
