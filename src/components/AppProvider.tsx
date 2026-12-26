"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";

export type Lang = "en" | "zh";

export interface ClientUser {
  id: string;
  email: string | null;
  wallet_address: string | null;
  referral_code: string;
  referred_by: string | null;
  affiliate_balance_usd: number;
  seller_balance_usd: number;
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  user: ClientUser | null;
  loadingUser: boolean;
  privyEnabled: boolean;
  privyReady: boolean;
  openLogin: () => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  getStoredReferral: () => string | null;
}

const AppContext = createContext<AppContextValue | null>(null);

const PRIVY_APP_ID = (process.env.NEXT_PUBLIC_PRIVY_APP_ID || "").trim();

function getStoredReferralCode(): string | null {
  try {
    const raw = localStorage.getItem("af_ref");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.expiresAt > Date.now()) return parsed.code;
    return null;
  } catch {
    return null;
  }
}

function InnerAppProvider({
  children,
  theme,
  toggleTheme,
  privyEnabled,
  privyReady,
  privyAuthenticated,
  privyUser,
  onPrivyLogin,
  onPrivyLogout,
  getPrivyAccessToken,
}: {
  children: React.ReactNode;
  theme: "light" | "dark";
  toggleTheme: () => void;
  privyEnabled: boolean;
  privyReady: boolean;
  privyAuthenticated: boolean;
  privyUser: { id?: string; email?: { address?: string }; wallet?: { address?: string } } | null;
  onPrivyLogin: () => void;
  onPrivyLogout: () => Promise<void>;
  getPrivyAccessToken: () => Promise<string | null>;
}) {
  const [lang, setLangState] = useState<Lang>("en");
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const syncedPrivyIdRef = useRef<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      setUser(data.user || null);
    } catch {
      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    const savedLang = localStorage.getItem("af_lang") as Lang | null;
    if (savedLang === "en" || savedLang === "zh") setLangState(savedLang);

    // Capture 30-day referral attribution
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref && /^[A-Za-z0-9_-]{3,20}$/.test(ref)) {
      localStorage.setItem(
        "af_ref",
        JSON.stringify({ code: ref.toUpperCase(), expiresAt: Date.now() + 30 * 86400_000 })
      );
    }

    refreshUser();
  }, [refreshUser]);

  // Sync Privy authenticated session -> Inkflow HttpOnly cookie session
  useEffect(() => {
    if (!privyEnabled || !privyReady) return;
    if (!privyAuthenticated || !privyUser?.id) {
      syncedPrivyIdRef.current = null;
      return;
    }
    if (syncedPrivyIdRef.current === privyUser.id && user) return;

    let cancelled = false;
    (async () => {
      try {
        const accessToken = await getPrivyAccessToken();
        if (!accessToken || cancelled) return;
        const res = await fetch("/api/auth/privy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accessToken,
            email: privyUser.email?.address || null,
            walletAddress: privyUser.wallet?.address || null,
            referralCode: getStoredReferralCode(),
          }),
        });
        if (res.ok && !cancelled) {
          syncedPrivyIdRef.current = privyUser.id || null;
          await refreshUser();
        }
      } catch {
        // Keep existing session state if sync fails transiently
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [privyEnabled, privyReady, privyAuthenticated, privyUser, user, getPrivyAccessToken, refreshUser]);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem("af_lang", l);
  };

  const logout = async () => {
    syncedPrivyIdRef.current = null;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    if (privyEnabled && privyAuthenticated) {
      await onPrivyLogout().catch(() => {});
    }
    setUser(null);
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        toggleTheme,
        user,
        loadingUser,
        privyEnabled,
        privyReady,
        openLogin: onPrivyLogin,
        refreshUser,
        logout,
        getStoredReferral: getStoredReferralCode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

function PrivyBridge({
  children,
  theme,
  toggleTheme,
}: {
  children: React.ReactNode;
  theme: "light" | "dark";
  toggleTheme: () => void;
}) {
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy();
  return (
    <InnerAppProvider
      theme={theme}
      toggleTheme={toggleTheme}
      privyEnabled={true}
      privyReady={ready}
      privyAuthenticated={authenticated}
      privyUser={user}
      onPrivyLogin={() => login()}
      onPrivyLogout={logout}
      getPrivyAccessToken={getAccessToken}
    >
      {children}
    </InnerAppProvider>
  );
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const savedTheme = localStorage.getItem("af_theme") as "light" | "dark" | null;
    const initial = savedTheme || "light";
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("af_theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  if (PRIVY_APP_ID) {
    return (
      <PrivyProvider
        appId={PRIVY_APP_ID}
        config={{
          appearance: {
            theme,
            accentColor: "#5B4BFF",
            logo: "https://inkflow.trade/icon.svg",
          },
          loginMethods: ["wallet", "email", "google", "twitter"],
          embeddedWallets: {
            ethereum: {
              createOnLogin: "users-without-wallets",
            },
          },
        }}
      >
        <PrivyBridge theme={theme} toggleTheme={toggleTheme}>
          {children}
        </PrivyBridge>
      </PrivyProvider>
    );
  }

  return (
    <InnerAppProvider
      theme={theme}
      toggleTheme={toggleTheme}
      privyEnabled={false}
      privyReady={true}
      privyAuthenticated={false}
      privyUser={null}
      onPrivyLogin={() => {}}
      onPrivyLogout={async () => {}}
      getPrivyAccessToken={async () => null}
    >
      {children}
    </InnerAppProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
