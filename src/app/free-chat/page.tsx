"use client";

import React, { useState, useRef, useEffect } from "react";
import { Send, Sparkles, RotateCcw, Copy, Check } from "lucide-react";
import { BRAND } from "@/lib/brand";

interface Msg {
  role: "user" | "assistant";
  content: string;
  ms?: number;
  model?: string;
}

const SUGGESTIONS = [
  "Explain the difference between REST and GraphQL",
  "Write a haiku about shipping on Friday",
  "How do I set up Claude Code with a custom base URL?",
  "Give me a clean TypeScript fetch retry helper",
];

const MODELS = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
  { id: "claude-opus-4-6", label: "Claude Opus 4.6" },
  { id: "gpt-5.4", label: "GPT-5.4" },
  { id: "gpt-4.1", label: "GPT-4.1" },
  { id: "ag/gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "ag/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
];

export default function FreeChatPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const [loading, setLoading] = useState(false);
  const [remaining, setRemaining] = useState<number>(BRAND.freeChatDailyLimit);
  const [error, setError] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    setError("");
    const nextMessages: Msg[] = [...messages, { role: "user", content }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    const t0 = performance.now();

    try {
      const res = await fetch("/api/free-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, content: c }) => ({ role, content: c })),
          model,
          stream: true,
        }),
      });

      const ct = res.headers.get("content-type") || "";
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to send message");
        if (typeof data.remaining === "number") setRemaining(data.remaining);
        return;
      }

      if (ct.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let acc = "";
        setMessages([...nextMessages, { role: "assistant", content: "", model }]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            const payload = t.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const j = JSON.parse(payload);
              if (j.meta && typeof j.remaining === "number") {
                setRemaining(j.remaining);
              }
              if (typeof j.delta === "string") {
                acc += j.delta;
                const elapsed = Math.round(performance.now() - t0);
                setMessages([
                  ...nextMessages,
                  { role: "assistant", content: acc, model, ms: elapsed },
                ]);
              }
            } catch {
              // ignore chunk parse error
            }
          }
        }
        return;
      }

      const data = await res.json();
      setMessages([
        ...nextMessages,
        { role: "assistant", content: data.reply, model, ms: Math.round(performance.now() - t0) },
      ]);
      if (typeof data.remaining === "number") setRemaining(data.remaining);
    } catch {
      setError("Network error while contacting gateway");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 flex flex-col min-h-[calc(100vh-14rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--brand-violet)]" />
          <h1 className="font-semibold text-base">Try {BRAND.name}</h1>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Stream
          </span>
          <span className="hidden sm:inline text-xs text-[var(--fg-muted)]">· Free, no account needed</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium outline-none"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-mono text-[var(--fg-muted)]">
            {remaining}/{BRAND.freeChatDailyLimit} left today
          </span>
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              title="Reset chat"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 py-6 space-y-4 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="py-12 text-center space-y-6">
            <h2 className="text-3xl font-semibold tracking-tight">What can I help with?</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="text-left rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-sm text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--fg)] transition-colors cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                }`}
              >
                <div>{m.content || (loading && m.role === "assistant" ? "..." : "")}</div>
                {m.role === "assistant" && m.content && (
                  <div className="mt-2 pt-2 border-t border-[var(--border)]/60 flex items-center justify-between gap-3 font-mono text-[10px] text-[var(--fg-muted)]">
                    <span>
                      {m.model || model}
                      {m.ms ? ` · ${m.ms}ms` : ""}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(m.content);
                        setCopiedIdx(i);
                        setTimeout(() => setCopiedIdx(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 hover:text-[var(--fg)] cursor-pointer"
                    >
                      {copiedIdx === i ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copiedIdx === i ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {loading && messages[messages.length - 1]?.role === "user" && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--fg-muted)] animate-pulse">
              Streaming...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message Inkflow..."
          className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
