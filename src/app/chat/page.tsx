"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MessageSquarePlus,
  Send,
  Trash2,
  Copy,
  Check,
  KeyRound,
  Settings2,
  Sparkles,
  PanelLeft,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND } from "@/lib/brand";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: string;
  ms?: number;
}

interface ChatThread {
  id: string;
  title: string;
  model: string;
  systemPrompt: string;
  messages: ChatMessage[];
  updatedAt: number;
}

const ALL_MODELS = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
  { id: "claude-opus-4-6", label: "Claude Opus 4.6" },
  { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
  { id: "gpt-5.4", label: "GPT-5.4" },
  { id: "gpt-4.1", label: "GPT-4.1" },
  { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
  { id: "o4-mini", label: "o4-mini" },
  { id: "ag/gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "ag/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
];

const STORAGE_KEY = "inkflow_chats_v1";

function newThread(model = "claude-sonnet-4-6"): ChatThread {
  return {
    id: `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: "New chat",
    model,
    systemPrompt: `You are ${BRAND.name}, a concise frontier coding & research assistant.`,
    messages: [],
    updatedAt: Date.now(),
  };
}

export default function WebChatPage() {
  const { user, privyEnabled, openLogin } = useApp();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [apiKey, setApiKey] = useState<string>("");
  const [userKeys, setUserKeys] = useState<Array<{ id: string; name: string; key_value: string; remaining_usd: number }>>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load saved threads
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveId(parsed[0].id);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    const initial = newThread();
    setThreads([initial]);
    setActiveId(initial.id);
  }, []);

  useEffect(() => {
    if (threads.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
      } catch {
        // ignore quota
      }
    }
  }, [threads]);

  // Load user's active API keys if signed in
  useEffect(() => {
    if (!user) return;
    fetch("/api/keys", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const active = (d?.keys || []).filter((k: { status: string }) => k.status === "active");
        setUserKeys(active);
        if (active.length > 0 && !apiKey) {
          setApiKey(active[0].key_value);
        }
      })
      .catch(() => {});
  }, [user]);

  const activeThread = threads.find((t) => t.id === activeId) || threads[0];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length, streaming]);

  const updateActive = (updater: (t: ChatThread) => ChatThread) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread?.id ? updater(t) : t))
    );
  };

  const createNewThread = () => {
    const t = newThread(activeThread?.model || "claude-sonnet-4-6");
    setThreads((prev) => [t, ...prev]);
    setActiveId(t.id);
    setError("");
    setShowSidebarMobile(false);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        const fresh = newThread();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  };

  const sendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeThread || streaming) return;
    const text = input.trim();
    if (!text) return;

    const keyToUse = apiKey.trim();
    if (!keyToUse) {
      setError("Sign in to auto-load your key, or paste an Inkflow API key (sk-ink-...) above.");
      return;
    }

    setError("");
    setInput("");
    setStreaming(true);

    const userMsg: ChatMessage = { role: "user", content: text };
    const nextHistory = [...activeThread.messages, userMsg];
    const title =
      activeThread.messages.length === 0
        ? text.slice(0, 42) + (text.length > 42 ? "..." : "")
        : activeThread.title;

    updateActive((t) => ({
      ...t,
      title,
      messages: [...nextHistory, { role: "assistant", content: "", model: t.model }],
      updatedAt: Date.now(),
    }));

    const started = performance.now();
    try {
      const payloadMessages = [
        ...(activeThread.systemPrompt.trim()
          ? [{ role: "system", content: activeThread.systemPrompt.trim() }]
          : []),
        ...nextHistory.map(({ role, content }) => ({ role, content })),
      ];

      const res = await fetch("/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${keyToUse}`,
        },
        body: JSON.stringify({
          model: activeThread.model,
          messages: payloadMessages,
          stream: true,
          max_tokens: 1600,
        }),
      });

      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let acc = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const raw = trimmed.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const j = JSON.parse(raw);
              const delta = j.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta) {
                acc += delta;
                updateActive((t) => {
                  const msgs = [...t.messages];
                  msgs[msgs.length - 1] = {
                    role: "assistant",
                    content: acc,
                    model: t.model,
                    ms: Math.round(performance.now() - started),
                  };
                  return { ...t, messages: msgs, updatedAt: Date.now() };
                });
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } else {
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(j.error?.message || `Gateway returned HTTP ${res.status}`);
        }
        const reply = j.choices?.[0]?.message?.content || "";
        updateActive((t) => {
          const msgs = [...t.messages];
          msgs[msgs.length - 1] = {
            role: "assistant",
            content: reply,
            model: t.model,
            ms: Math.round(performance.now() - started),
          };
          return { ...t, messages: msgs, updatedAt: Date.now() };
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach /v1/chat/completions");
      updateActive((t) => ({
        ...t,
        messages: t.messages.slice(0, -1),
      }));
    } finally {
      setStreaming(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-8">
      <div className="rounded-[28px] border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[76vh]">
        {/* Sidebar */}
        <aside
          className={`${
            showSidebarMobile ? "block" : "hidden"
          } md:flex md:col-span-3 flex-col border-b md:border-b-0 md:border-r border-[var(--border)] bg-[var(--bg-subtle)]/50 p-4 gap-4`}
        >
          <button
            type="button"
            onClick={createNewThread}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-2.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> New Chat
          </button>

          <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[52vh]">
            {threads.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  setActiveId(t.id);
                  setShowSidebarMobile(false);
                }}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs cursor-pointer transition-colors ${
                  t.id === activeThread?.id
                    ? "bg-[var(--bg-card)] border border-[var(--border)] font-medium text-[var(--fg)]"
                    : "text-[var(--fg-muted)] hover:bg-[var(--bg-card)]/60"
                }`}
              >
                <span className="truncate">{t.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteThread(t.id);
                  }}
                  className="opacity-60 hover:opacity-100 hover:text-red-500 cursor-pointer"
                  title="Delete chat"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="border-t border-[var(--border)] pt-3 space-y-2 text-[11px] text-[var(--fg-muted)]">
            {!user && (
              <button
                type="button"
                onClick={() => (privyEnabled ? openLogin() : (window.location.href = "/login"))}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Sign in to auto-load keys
              </button>
            )}
            <Link href="/free-chat" className="block text-center underline hover:text-[var(--fg)]">
              No key yet? Try Free Chat →
            </Link>
          </div>
        </aside>

        {/* Main Chat Area */}
        <div className="md:col-span-9 flex flex-col">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 sm:px-6 py-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSidebarMobile(!showSidebarMobile)}
                className="md:hidden rounded-lg border border-[var(--border)] p-1.5 cursor-pointer"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <select
                value={activeThread?.model || "claude-sonnet-4-6"}
                onChange={(e) => updateActive((t) => ({ ...t, model: e.target.value }))}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs outline-none"
              >
                {ALL_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {userKeys.length > 0 ? (
                <select
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[11px] max-w-[190px] outline-none"
                >
                  {userKeys.map((k) => (
                    <option key={k.id} value={k.key_value}>
                      {k.name} (${k.remaining_usd.toFixed(2)})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="relative flex items-center">
                  <KeyRound className="h-3 w-3 absolute left-2.5 text-[var(--fg-muted)]" />
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-ink-..."
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-7 pr-2.5 py-1.5 font-mono text-[11px] w-40 sm:w-48 outline-none"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                title="System prompt"
              >
                <Settings2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showSettings && activeThread && (
            <div className="border-b border-[var(--border)] bg-[var(--bg-subtle)]/50 px-5 py-3 space-y-1.5">
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                System Prompt
              </label>
              <textarea
                rows={2}
                value={activeThread.systemPrompt}
                onChange={(e) => updateActive((t) => ({ ...t, systemPrompt: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none"
              />
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-5">
            {!activeThread || activeThread.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-16">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-violet)]/30 bg-[var(--brand-violet)]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--brand-violet)]">
                  <Sparkles className="h-3 w-3" /> Authenticated /v1 Web Chat
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  One workspace. Every frontier model.
                </h1>
                <p className="text-xs sm:text-sm text-[var(--fg-muted)] max-w-md">
                  Stream directly through your <code className="font-mono">sk-ink-...</code> key across Claude, GPT, and Gemini with saved multi-thread history.
                </p>
              </div>
            ) : (
              activeThread.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                      m.role === "user"
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border border-[var(--border)] bg-[var(--bg-subtle)]/60"
                    }`}
                  >
                    <div className="whitespace-pre-wrap break-words">{m.content || (streaming ? "..." : "")}</div>
                    {m.role === "assistant" && m.content && (
                      <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--border)]/60 font-mono text-[10px] text-[var(--fg-muted)]">
                        <span>
                          {m.model} {m.ms ? `· ${m.ms}ms` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(m.content);
                            setCopiedIdx(idx);
                            setTimeout(() => setCopiedIdx(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 hover:text-[var(--fg)] cursor-pointer"
                        >
                          {copiedIdx === idx ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          {copiedIdx === idx ? "Copied" : "Copy"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-5 mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={sendMessage}
            className="border-t border-[var(--border)] p-3.5 sm:p-4 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Claude, GPT, or Gemini anything..."
              className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-violet)]"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{streaming ? "Streaming" : "Send"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
