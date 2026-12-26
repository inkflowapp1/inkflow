const envVal = (key: string, fallback: string) =>
  typeof process !== "undefined" && process.env?.[key] ? process.env[key]! : fallback;

export const BRAND = {
  name: envVal("NEXT_PUBLIC_BRAND_NAME", "Inkflow"),
  tagline: "Unified inference for every frontier model",
  domain: envVal("NEXT_PUBLIC_APP_URL", "https://inkflow.trade"),
  apiBaseUrl: envVal("NEXT_PUBLIC_API_BASE_URL", "https://inkflow.trade"),
  xUrl: "https://x.com/inkflowtrade",
  xHandle: "@inkflowtrade",
  githubUrl: "https://github.com/inkflowapp1/inkflow",
  tokenSymbol: envVal("NEXT_PUBLIC_TOKEN_SYMBOL", "$INKF"),
  tokenChain: envVal("NEXT_PUBLIC_TOKEN_CHAIN", "Ink"),
  tokenStatus: "coming_soon" as const,
  tokenAddress: envVal(
    "NEXT_PUBLIC_TOKEN_ADDRESS",
    "0x75d658f8101fBE6DC217FBba7E20a0312af5Fa2E"
  ),
  sellerSharePct: 70,
  affiliateSharePct: 12,
  miningMaxUnclaimedUsd: 500,
  miningMinHoldUsd: 50,
  freeChatDailyLimit: 15,
};
