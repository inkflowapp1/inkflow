# Inkflow

**One unified AI API key on Ink for every frontier model.**

Inkflow is a production AI inference gateway and crypto-native billing platform live at **[inkflow.trade](https://inkflow.trade)**. One `sk-ink-...` API key speaks **OpenAI Chat Completions**, **OpenAI Responses (Codex)**, and **Anthropic Messages (Claude Code)** natively with real-time SSE streaming — payable on-chain in **USDC, USDT, or ETH** across **Ink, Base, and Ethereum**.

[![Website](https://img.shields.io/badge/Live-inkflow.trade-4F46E5?style=flat-square)](https://inkflow.trade)
[![X](https://img.shields.io/badge/X-@inkflowtrade-000000?style=flat-square)](https://x.com/inkflowtrade)
[![License: MIT](https://img.shields.io/badge/License-MIT-00C2FF?style=flat-square)](./LICENSE)

---

## Features

- **Unified `/v1` AI Gateway** — Drop-in compatibility across three protocols with real-time SSE streaming:
  - `POST /v1/chat/completions` — Cursor, Windsurf, Cline, Roo Code, VS Code, OpenAI SDK
  - `POST /v1/messages` — Claude Code & Anthropic SDK
  - `POST /v1/responses` — OpenAI Codex
  - `GET /v1/models` & `GET /v1/usage`
- **Frontier Model Routing** — Claude Opus 4.6, Claude Sonnet 4.6, GPT-5.4, GPT-4.1, o4-mini, Gemini 2.5 Pro, and Gemini 2.5 Flash through one balance.
- **On-Chain Crypto Checkout** — Pay in **USDC, USDT, or ETH** on **Ink, Base, or Ethereum** with 1-click EVM wallet payment and automatic on-chain transaction verification.
- **Free Chat & Multi-Thread Web Chat** — Try frontier models with live streaming at `/free-chat` (no account required) or use your `sk-ink-...` key in `/chat`.
- **Dashboard, Setup Snippets & Live Playground** — Manage API keys, copy 1-click setup snippets for Claude Code / Codex / SDKs, and test `/v1` endpoints directly at `/dashboard`.
- **Usage Analytics & CSV Export** — Per-model spend breakdown, latency metrics, and CSV export at `/usage`.
- **P2P Credits Marketplace** — Buy and list escrowed API key credits with on-chain USDC verification and cancellation refunds at `/market`.
- **Seller Pool (70%) & Affiliates (12%)** — Live provider API key verification (OpenAI, Anthropic, OpenRouter, Gemini), revenue share, and queued USDC payouts with email alerts.
- **Wallet & Social Auth** — Privy authentication (Email, Google, X, EVM wallet) plus EIP-191 SIWE wallet verification.
- **ACID SQLite Persistence** — Powered by Cloudflare Workers + Durable Objects SQLite (`InkflowDB`).
- **Admin Console (`/admin`)** — Treasury-wallet-gated dashboard for revenue KPIs, orders, API key controls, and 1-click USDC payout settlement.
- **`$INKF` Credit Mining (Live on Ink)** — Real-time on-chain ERC-20 `$INKF` balance (`0x39FFeD9799c704E5327E8bD0Da3F15afe6454458`) × live DexScreener price verification and API credit claiming at `/credits`.

---

## Quickstart

### Claude Code

```bash
export ANTHROPIC_BASE_URL="https://inkflow.trade"
export ANTHROPIC_AUTH_TOKEN="sk-ink-your-api-key"
claude
```

### OpenAI Codex

```bash
export OPENAI_BASE_URL="https://inkflow.trade/v1"
export OPENAI_API_KEY="sk-ink-your-api-key"
codex
```

### OpenAI SDK (Node.js / TypeScript)

```ts
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://inkflow.trade/v1",
  apiKey: process.env.INKFLOW_API_KEY,
});

const response = await client.chat.completions.create({
  model: "claude-sonnet-4-6",
  messages: [{ role: "user", content: "Hello from Inkflow!" }],
  stream: true,
});

for await (const chunk of response) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? "");
}
```

### cURL

```bash
curl https://inkflow.trade/v1/chat/completions \
  -H "Authorization: Bearer sk-ink-your-api-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4.1",
    "messages": [{"role": "user", "content": "Say hello in one line."}]
  }'
```

---

## Architecture

```text
├── src/
│   ├── app/              # Next.js 15 App Router pages (landing, pricing, checkout,
│   │                     # free-chat, chat, dashboard, usage, credits, market,
│   │                     # seller, affiliates, docs, login, admin)
│   ├── components/       # UI shell, Privy/App provider, wallet modal, artwork
│   └── lib/              # Brand config, models, plans, EVM payment helpers
├── worker/
│   ├── index.ts          # Cloudflare Worker: /v1 gateway, /api routes, on-chain
│   │                     # EVM verifier, Privy JWKS + SIWE auth, Resend emails
│   └── db.ts             # Durable Object SQLite (InkflowDB) ACID persistence
├── wrangler.toml         # Cloudflare Workers + Assets + Durable Objects config
└── package.json
```

---

## Local Development

### Prerequisites

- Node.js 20+ (recommended Node 24)
- pnpm 10+

### Setup

```bash
git clone https://github.com/inkflowapp1/inkflow.git
cd inkflow
pnpm install
cp .env.example .env.local
pnpm dev
```

### Environment & Worker Secrets

| Variable | Required | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | Yes | Upstream provider key for `/v1/*` and `/api/free-chat` |
| `TREASURY_EVM_ADDRESS` | Yes | Public EVM treasury address for checkout & `/admin` access |
| `NEXT_PUBLIC_PRIVY_APP_ID` / `PRIVY_APP_ID` | Yes | Privy App ID for wallet & social authentication |
| `RESEND_API_KEY` | Optional | Resend API key for API key delivery & payout emails |
| `RESEND_FROM` | Optional | Verified sender address (e.g. `Inkflow <noreply@inkflow.trade>`) |
| `JWT_SECRET` | Optional | HMAC secret for session cookies |

---

## Deploying to Cloudflare Workers

```bash
# Typecheck
pnpm typecheck

# Build static frontend into ./out
BUILD_STATIC=1 pnpm build

# Configure secrets (once)
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put TREASURY_EVM_ADDRESS
npx wrangler secret put RESEND_API_KEY

# Deploy Worker + static assets + Durable Object SQLite
npx wrangler deploy
```

---

## Links

- **Website**: [https://inkflow.trade](https://inkflow.trade)
- **Docs**: [https://inkflow.trade/docs](https://inkflow.trade/docs)
- **Free Chat**: [https://inkflow.trade/free-chat](https://inkflow.trade/free-chat)
- **Buy `$INKF` (Hookit)**: [https://www.hookit.fun/token/0x39FFeD9799c704E5327E8bD0Da3F15afe6454458](https://www.hookit.fun/token/0x39FFeD9799c704E5327E8bD0Da3F15afe6454458)
- **Chart (DexScreener)**: [https://dexscreener.com/ink/0x4761a09c8d4e9b0ce6acdb3de6e95aa3b47490bb6f2d9ad9cde2dc6dbf165b67](https://dexscreener.com/ink/0x4761a09c8d4e9b0ce6acdb3de6e95aa3b47490bb6f2d9ad9cde2dc6dbf165b67)
- **X (Twitter)**: [@inkflowtrade](https://x.com/inkflowtrade)

---

## License

MIT © Inkflow
