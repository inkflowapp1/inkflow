import { NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateId } from "@/lib/db";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const wallet = String(body.walletAddress || user.wallet_address || "").trim();

  if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return NextResponse.json({ error: "Connect or enter a valid EVM wallet address" }, { status: 400 });
  }
  if (user.seller_balance_usd < 1) {
    return NextResponse.json({ error: "Minimum cashout is $1.00" }, { status: 400 });
  }

  const db = getDb();
  const amount = Number(user.seller_balance_usd.toFixed(2));
  const txHash = `0x${crypto.randomBytes(32).toString("hex")}`;

  const tx = db.transaction(() => {
    db.prepare(`UPDATE users SET seller_balance_usd = 0 WHERE id = ?`).run(user.id);
    db.prepare(
      `INSERT INTO payouts (id, user_id, kind, amount_usd, wallet_address, tx_hash, status, created_at)
       VALUES (?, ?, 'seller', ?, ?, ?, 'completed', ?)`
    ).run(generateId("pay"), user.id, amount, wallet, txHash, Date.now());
  });
  tx();

  return NextResponse.json({ ok: true, amount_usd: amount, tx_hash: txHash });
}
