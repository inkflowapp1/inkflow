"use client";

import React, { useState, useEffect } from "react";
import { Search, Copy, Check, BookOpen } from "lucide-react";
import { MODEL_CATALOG } from "@/lib/models";
import { BRAND } from "@/lib/brand";

interface DocSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  code: string;
  lang: string;
}

export default function DocsPage() {
  const [origin, setOrigin] = useState(BRAND.apiBaseUrl);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const sections: DocSection[] = [
    {
      id: "claude-code",
      category: "IDE Configuration",
      title: "Claude Code CLI",
      summary: "Configure Claude Code to route Anthropic Messages API requests through your unified key.",
      lang: "bash",
      code: `export ANTHROPIC_BASE_URL="${origin}"
export ANTHROPIC_AUTH_TOKEN="sk-ink-your-api-key"
claude`,
    },
    {
      id: "codex",
      category: "IDE Configuration",
      title: "Setup Codex (Responses API)",
      summary: "Point OpenAI Codex CLI to our /v1/responses endpoint with one provider block.",
      lang: "toml",
      code: `# ~/.codex/config.toml
model = "gpt-4.1"
model_provider = "inkflow"

[model_providers.inkflow]
name = "${BRAND.name}"
base_url = "${origin}/v1"
env_key = "INKFLOW_API_KEY"
wire_api = "responses"`,
    },
    {
      id: "cursor-cline",
      category: "IDE Configuration",
      title: "Cursor, Windsurf, Cline, Roo Code & VS Code",
      summary: "Select OpenAI Compatible provider in your IDE settings and paste the base URL and sk-... key.",
      lang: "json",
      code: `{
  "provider": "openai-compatible",
  "baseURL": "${origin}/v1",
  "apiKey": "sk-ink-your-api-key",
  "model": "claude-sonnet-4-5"
}`,
    },
    {
      id: "api-reference",
      category: "API Reference",
      title: "Chat Completions (/v1/chat/completions)",
      summary: "OpenAI-compatible chat endpoint supporting GPT, Claude, and ag/gemini-* models with SSE streaming.",
      lang: "bash",
      code: `curl ${origin}/v1/chat/completions \\
  -H "Authorization: Bearer sk-ink-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "claude-sonnet-4-5",
    "messages": [{"role": "user", "content": "Hello from unified /v1!"}]
  }'`,
    },
    {
      id: "responses-api",
      category: "API Reference",
      title: "Responses API (/v1/responses)",
      summary: "Native Responses API wire format for Codex and modern OpenAI SDKs.",
      lang: "bash",
      code: `curl ${origin}/v1/responses \\
  -H "Authorization: Bearer sk-ink-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "gpt-4.1",
    "input": "Summarize the benefits of a unified AI gateway."
  }'`,
    },
    {
      id: "anthropic-messages",
      category: "API Reference",
      title: "Anthropic Messages (/v1/messages)",
      summary: "Drop-in Anthropic Messages API compatible with Claude Code and @anthropic-ai/sdk.",
      lang: "bash",
      code: `curl ${origin}/v1/messages \\
  -H "x-api-key: sk-ink-your-api-key" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "claude-sonnet-4-5",
    "max_tokens": 512,
    "messages": [{"role": "user", "content": "Write a 3-line bash script"}]
  }'`,
    },
    {
      id: "usage-api",
      category: "API Reference",
      title: "Usage API (GET /v1/usage)",
      summary: "Read configured budget, consumed spend, remaining percentage, and 5h/7d rolling windows.",
      lang: "bash",
      code: `curl ${origin}/v1/usage \\
  -H "Authorization: Bearer sk-ink-your-api-key"`,
    },
  ];

  const filtered = query.trim()
    ? sections.filter(
        (s) =>
          s.title.toLowerCase().includes(query.toLowerCase()) ||
          s.summary.toLowerCase().includes(query.toLowerCase()) ||
          s.code.toLowerCase().includes(query.toLowerCase())
      )
    : sections;

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
      {/* Sidebar */}
      <aside className="lg:col-span-3 space-y-6">
        <div className="relative">
          <Search className="h-4 w-4 text-[var(--fg-muted)] absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search docs..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 py-2 text-xs outline-none focus:border-[var(--fg)]"
          />
        </div>

        <nav className="space-y-1 text-sm">
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="block rounded-lg px-3 py-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              {s.title}
            </a>
          ))}
          <a
            href="#models"
            className="block rounded-lg px-3 py-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
          >
            Models Catalog
          </a>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 space-y-10">
        <div className="space-y-2 border-b border-[var(--border)] pb-6">
          <p className="text-xs font-mono text-[var(--fg-muted)] flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5" /> Documentation
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
            {BRAND.name} Developer Docs
          </h1>
          <p className="text-sm text-[var(--fg-muted)]">
            Base URL: <code className="text-[var(--fg)] font-semibold">{origin}</code> · Supports Responses, Chat Completions, and Anthropic Messages.
          </p>
        </div>

        {filtered.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-24 space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--fg-muted)]">
              {s.category}
            </span>
            <h2 className="text-xl font-semibold">{s.title}</h2>
            <p className="text-sm text-[var(--fg-muted)]">{s.summary}</p>
            <div className="rounded-2xl bg-zinc-950 text-zinc-200 overflow-hidden border border-zinc-800">
              <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800 text-[11px] text-zinc-400 font-mono">
                <span>{s.lang}</span>
                <button
                  onClick={() => copy(s.code, s.id)}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  {copiedId === s.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedId === s.id ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="p-4 text-xs overflow-x-auto leading-relaxed">
                <code>{s.code}</code>
              </pre>
            </div>
          </section>
        ))}

        {/* Models Catalog */}
        <section id="models" className="scroll-mt-24 space-y-3 pt-4">
          <h2 className="text-xl font-semibold">Exposed Models Catalog (GET /v1/models)</h2>
          <div className="rounded-2xl border border-[var(--border)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-subtle)] text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Model ID</th>
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Context</th>
                  <th className="px-4 py-2.5">Input / Output (1M)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono">
                {MODEL_CATALOG.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-semibold">{m.id}</td>
                    <td className="px-4 py-2.5 uppercase">{m.provider}</td>
                    <td className="px-4 py-2.5">{(m.contextWindow / 1000).toLocaleString()}k</td>
                    <td className="px-4 py-2.5">
                      ${m.inputPer1M} / ${m.outputPer1M}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
