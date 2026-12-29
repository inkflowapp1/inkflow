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
  tokenStatus: "live" as "live" | "coming_soon",
  tokenAddress: envVal(
    "NEXT_PUBLIC_TOKEN_ADDRESS",
    "0xe25a54C9573fe158f4667e45c1c71737fF8f8738"
  ),
  tokenBuyUrl: "https://www.hookit.fun/token/0xe25a54C9573fe158f4667e45c1c71737fF8f8738",
  tokenChartUrl: "https://dexscreener.com/ink/0xe26174010e18eb9c214ba3fed42a3789df44ed2500e85364f9778c3bd3ea9988",
  sellerSharePct: 70,
  affiliateSharePct: 12,
  miningMaxUnclaimedUsd: 500,
  miningMinHoldUsd: 50,
  freeChatDailyLimit: 15,
};
