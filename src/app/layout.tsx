import type { Metadata } from "next";
import { Inter_Tight, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PageShell } from "@/components/PageShell";
import { BRAND } from "@/lib/brand";

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-grotesk",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.domain),
  title: `${BRAND.name} — API for Codex and Claude Code`,
  description:
    "One API key system for agent workflows on Ink: connect Codex, run Claude Code, send /v1 requests, mine $INKF credits, and see remaining spend in real time.",
  openGraph: {
    title: `${BRAND.name} — API for Codex and Claude Code`,
    description:
      "Unified inference for every frontier model on Ink. One sk-ink-... key for OpenAI, Claude, and Gemini.",
    url: BRAND.domain,
    siteName: BRAND.name,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    site: BRAND.xHandle,
    creator: BRAND.xHandle,
    title: `${BRAND.name} — API for Codex and Claude Code`,
    description:
      "Unified inference for every frontier model on Ink. One sk-ink-... key for OpenAI, Claude, and Gemini.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${interTight.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen flex flex-col antialiased">
        <AppProvider>
          <Header />
          <PageShell>{children}</PageShell>
          <Footer />
        </AppProvider>
      </body>
    </html>
  );
}
