export interface ModelInfo {
  id: string;
  provider: "openai" | "anthropic" | "gemini";
  name: string;
  contextWindow: number;
  inputPer1M: number;
  outputPer1M: number;
  protocols: ("responses" | "chat" | "messages")[];
  tier: "openai" | "claude" | "both";
}

export const MODEL_CATALOG: ModelInfo[] = [
  {
    id: "claude-sonnet-4-5",
    provider: "anthropic",
    name: "Claude Sonnet 4.5",
    contextWindow: 200000,
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    protocols: ["messages", "chat", "responses"],
    tier: "claude",
  },
  {
    id: "claude-opus-4-1",
    provider: "anthropic",
    name: "Claude Opus 4.1",
    contextWindow: 200000,
    inputPer1M: 15.0,
    outputPer1M: 75.0,
    protocols: ["messages", "chat", "responses"],
    tier: "claude",
  },
  {
    id: "claude-3-7-sonnet-20250219",
    provider: "anthropic",
    name: "Claude 3.7 Sonnet",
    contextWindow: 200000,
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    protocols: ["messages", "chat", "responses"],
    tier: "claude",
  },
  {
    id: "claude-3-5-haiku-20241022",
    provider: "anthropic",
    name: "Claude 3.5 Haiku",
    contextWindow: 200000,
    inputPer1M: 0.8,
    outputPer1M: 4.0,
    protocols: ["messages", "chat", "responses"],
    tier: "claude",
  },
  {
    id: "gpt-4.1",
    provider: "openai",
    name: "GPT-4.1",
    contextWindow: 1000000,
    inputPer1M: 2.0,
    outputPer1M: 8.0,
    protocols: ["responses", "chat", "messages"],
    tier: "openai",
  },
  {
    id: "gpt-4o",
    provider: "openai",
    name: "GPT-4o",
    contextWindow: 128000,
    inputPer1M: 2.5,
    outputPer1M: 10.0,
    protocols: ["responses", "chat", "messages"],
    tier: "openai",
  },
  {
    id: "o3",
    provider: "openai",
    name: "OpenAI o3",
    contextWindow: 200000,
    inputPer1M: 10.0,
    outputPer1M: 40.0,
    protocols: ["responses", "chat"],
    tier: "openai",
  },
  {
    id: "o4-mini",
    provider: "openai",
    name: "OpenAI o4-mini",
    contextWindow: 200000,
    inputPer1M: 1.1,
    outputPer1M: 4.4,
    protocols: ["responses", "chat"],
    tier: "openai",
  },
  {
    id: "ag/gemini-2.5-pro",
    provider: "gemini",
    name: "Gemini 2.5 Pro",
    contextWindow: 1000000,
    inputPer1M: 1.25,
    outputPer1M: 10.0,
    protocols: ["chat", "responses"],
    tier: "both",
  },
  {
    id: "ag/gemini-2.5-flash",
    provider: "gemini",
    name: "Gemini 2.5 Flash",
    contextWindow: 1000000,
    inputPer1M: 0.15,
    outputPer1M: 0.6,
    protocols: ["chat", "responses"],
    tier: "both",
  },
];

export function findModel(modelId: string): ModelInfo {
  const exact = MODEL_CATALOG.find((m) => m.id === modelId);
  if (exact) return exact;
  if (modelId.toLowerCase().includes("claude")) return MODEL_CATALOG[0];
  if (modelId.toLowerCase().includes("gemini")) return MODEL_CATALOG[8];
  return MODEL_CATALOG[4];
}

export function estimateCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number
): number {
  const m = findModel(modelId);
  const cost =
    (inputTokens / 1_000_000) * m.inputPer1M +
    (outputTokens / 1_000_000) * m.outputPer1M;
  return Math.max(0.0001, Number(cost.toFixed(6)));
}
