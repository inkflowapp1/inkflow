export interface Plan {
  id: string;
  tier: "both" | "openai" | "claude";
  multiplier: "2x" | "5x" | "20x";
  name: string;
  badge: string;
  description: string;
  monthlyPriceUsd: number;
  regularPriceUsd: number;
  budgetUsd: number;
  window5hUsd: number;
  window7dUsd: number;
  popular?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "both-2x",
    tier: "both",
    multiplier: "2x",
    name: "2x Plan — OpenAI + Claude",
    badge: "Both",
    description:
      "Double the usage of a Plus or Pro seat, on both GPT and Claude models with one key.",
    monthlyPriceUsd: 27.5,
    regularPriceUsd: 44.0,
    budgetUsd: 80,
    window5hUsd: 8,
    window7dUsd: 30,
  },
  {
    id: "both-5x",
    tier: "both",
    multiplier: "5x",
    name: "5x Plan — OpenAI + Claude",
    badge: "Both",
    description:
      "Five times the usage of a single seat, across GPT and Claude models.",
    monthlyPriceUsd: 66.0,
    regularPriceUsd: 110.0,
    budgetUsd: 220,
    window5hUsd: 20,
    window7dUsd: 85,
    popular: true,
  },
  {
    id: "both-20x",
    tier: "both",
    multiplier: "20x",
    name: "20x Plan — OpenAI + Claude",
    badge: "Both",
    description:
      "Twenty times the usage of a single seat, across GPT and Claude models.",
    monthlyPriceUsd: 132.0,
    regularPriceUsd: 220.0,
    budgetUsd: 880,
    window5hUsd: 65,
    window7dUsd: 280,
  },
  {
    id: "openai-2x",
    tier: "openai",
    multiplier: "2x",
    name: "2x Plan — OpenAI",
    badge: "OpenAI",
    description:
      "Double the usage of a ChatGPT Plus seat for Codex, Cursor, and /v1/responses.",
    monthlyPriceUsd: 18.0,
    regularPriceUsd: 28.0,
    budgetUsd: 60,
    window5hUsd: 6,
    window7dUsd: 24,
  },
  {
    id: "openai-5x",
    tier: "openai",
    multiplier: "5x",
    name: "5x Plan — OpenAI",
    badge: "OpenAI",
    description:
      "Five times the usage for heavy GPT-4.1, o3, and Codex agent sessions.",
    monthlyPriceUsd: 42.0,
    regularPriceUsd: 70.0,
    budgetUsd: 165,
    window5hUsd: 15,
    window7dUsd: 65,
    popular: true,
  },
  {
    id: "openai-20x",
    tier: "openai",
    multiplier: "20x",
    name: "20x Plan — OpenAI",
    badge: "OpenAI",
    description:
      "Team-scale Codex & Responses API throughput with generous rolling windows.",
    monthlyPriceUsd: 89.0,
    regularPriceUsd: 150.0,
    budgetUsd: 660,
    window5hUsd: 50,
    window7dUsd: 220,
  },
  {
    id: "claude-2x",
    tier: "claude",
    multiplier: "2x",
    name: "2x Plan — Claude",
    badge: "Claude",
    description:
      "Double Claude Pro usage via Anthropic Messages API for Claude Code CLI.",
    monthlyPriceUsd: 19.5,
    regularPriceUsd: 32.0,
    budgetUsd: 65,
    window5hUsd: 7,
    window7dUsd: 26,
  },
  {
    id: "claude-5x",
    tier: "claude",
    multiplier: "5x",
    name: "5x Plan — Claude",
    badge: "Claude",
    description:
      "Five times Claude usage for long autonomous Claude Code and Cline sessions.",
    monthlyPriceUsd: 48.0,
    regularPriceUsd: 80.0,
    budgetUsd: 185,
    window5hUsd: 18,
    window7dUsd: 72,
    popular: true,
  },
  {
    id: "claude-20x",
    tier: "claude",
    multiplier: "20x",
    name: "20x Plan — Claude",
    badge: "Claude",
    description:
      "Maximum Claude Sonnet & Opus capacity with priority upstream pool routing.",
    monthlyPriceUsd: 98.0,
    regularPriceUsd: 165.0,
    budgetUsd: 740,
    window5hUsd: 55,
    window7dUsd: 245,
  },
];

export const CRYPTO_CURRENCIES = [
  { code: "USDT", name: "Tether (Ink / ERC20 / TRC20)", rateUsd: 1.0, network: "Ink / ERC20" },
  { code: "USDC", name: "USD Coin (Ink / Base)", rateUsd: 1.0, network: "Ink / Base" },
  { code: "ETH", name: "Ethereum (Ink L2 / Mainnet)", rateUsd: 3200, network: "Ink / Ethereum" },
  { code: "BTC", name: "Bitcoin", rateUsd: 96000, network: "Bitcoin" },
  { code: "SOL", name: "Solana", rateUsd: 185, network: "Solana" },
  { code: "TON", name: "Toncoin", rateUsd: 5.4, network: "TON" },
] as const;

export function getPlanById(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
