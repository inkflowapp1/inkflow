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
    "0x39FFeD9799c704E5327E8bD0Da3F15afe6454458"
  ),
  tokenBuyUrl: "https://www.hookit.fun/token/0x39FFeD9799c704E5327E8bD0Da3F15afe6454458",
  tokenChartUrl: "https://dexscreener.com/ink/0x4761a09c8d4e9b0ce6acdb3de6e95aa3b47490bb6f2d9ad9cde2dc6dbf165b67",
  sellerSharePct: 70,
  affiliateSharePct: 12,
  miningMaxUnclaimedUsd: 500,
  miningMinHoldUsd: 50,
  freeChatDailyLimit: 15,
};
