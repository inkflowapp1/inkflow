import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateId } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const listings = db
    .prepare(
      `SELECT id, seller_wallet, face_value_usd, ask_price_usdc, discount_pct, tier, status, tx_hash, created_at, sold_at
       FROM market_listings ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, created_at DESC LIMIT 50`
    )
    .all();

  return NextResponse.json({ listings });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to list credits for sale" }, { status: 401 });
  }
  const { apiKeyId, faceValueUsd, askPriceUsdc, sellerWallet } = await req.json();
  const face = Number(faceValueUsd);
  const ask = Number(askPriceUsdc);
  const wallet = String(sellerWallet || user.wallet_address || "").trim();

  if (!face || face < 5) {
    return NextResponse.json({ error: "Minimum face value is $5" }, { status: 400 });
  }
  if (!ask || ask <= 0 || ask >= face) {
    return NextResponse.json({ error: "Ask price must be lower than face value" }, { status: 400 });
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return NextResponse.json({ error: "Valid EVM wallet address required to receive USDC" }, { status: 400 });
  }

  const db = getDb();
  let tier = "both";
  let sourceKeyId: string | null = null;

  if (apiKeyId) {
    const key = db
      .prepare(`SELECT * FROM api_keys WHERE id = ? AND user_id = ? AND status = 'active'`)
      .get(apiKeyId, user.id) as
      | { id: string; budget_usd: number; consumed_usd: number; tier: string }
      | undefined;

    if (!key) {
      return NextResponse.json({ error: "Selected API key not found" }, { status: 404 });
    }
    const available = key.budget_usd - key.consumed_usd;
    if (available < face) {
      return NextResponse.json(
        { error: `Key only has $${available.toFixed(2)} remaining available` },
        { status: 400 }
      );
    }
    tier = key.tier;
    sourceKeyId = key.id;
    db.prepare(`UPDATE api_keys SET budget_usd = budget_usd - ? WHERE id = ?`).run(face, key.id);
  }

  const discountPct = Math.round(((face - ask) / face) * 100);
  const id = generateId("mkt");

  db.prepare(
    `INSERT INTO market_listings (id, seller_user_id, seller_wallet, source_api_key_id, face_value_usd, ask_price_usdc, discount_pct, tier, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(id, user.id, wallet, sourceKeyId, face, ask, discountPct, tier, Date.now());

  return NextResponse.json({ ok: true, id });
}
