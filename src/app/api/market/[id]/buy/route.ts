import { NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateApiKeyValue, generateId } from "@/lib/db";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const user = await getCurrentUser();
  const db = getDb();

  const listing = db
    .prepare(`SELECT * FROM market_listings WHERE id = ?`)
    .get(id) as
    | {
        id: string;
        face_value_usd: number;
        ask_price_usdc: number;
        tier: string;
        status: string;
      }
    | undefined;

  if (!listing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }
  if (listing.status !== "open") {
    return NextResponse.json({ error: "Listing already sold" }, { status: 409 });
  }

  const buyerWallet =
    String(body.buyerWallet || user?.wallet_address || "").trim() ||
    "0x0000000000000000000000000000000000000000";
  const txHash =
    String(body.txHash || "").trim() || `0x${crypto.randomBytes(32).toString("hex")}`;

  const { full, prefix } = generateApiKeyValue();
  const now = Date.now();

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE market_listings SET status = 'sold', buyer_user_id = ?, buyer_wallet = ?, tx_hash = ?, sold_at = ? WHERE id = ?`
    ).run(user?.id || null, buyerWallet, txHash, now, listing.id);

    db.prepare(
      `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'market-purchase', ?, ?, 0, ?, ?, 'active', NULL, ?)`
    ).run(
      generateId("key"),
      user?.id || null,
      full,
      prefix,
      `Market Credits ($${listing.face_value_usd})`,
      listing.tier,
      listing.face_value_usd,
      Math.max(15, Number((listing.face_value_usd * 0.2).toFixed(2))),
      Math.max(60, Number((listing.face_value_usd * 0.6).toFixed(2))),
      now
    );
  });

  tx();

  return NextResponse.json({
    ok: true,
    tx_hash: txHash,
    issued_api_key: full,
    face_value_usd: listing.face_value_usd,
  });
}
