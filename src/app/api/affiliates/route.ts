import { NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateId } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();

  const referredUsers = (
    db
      .prepare(`SELECT COUNT(*) as c FROM users WHERE referred_by = ?`)
      .get(user.referral_code) as { c: number }
  ).c;

  const orders = db
    .prepare(
      `SELECT id, plan_id, months, amount_usd, affiliate_commission_usd, status, created_at, paid_at
       FROM crypto_orders WHERE referred_by = ? ORDER BY created_at DESC LIMIT 30`
    )
    .all(user.referral_code);

  const payouts = db
    .prepare(
      `SELECT id, amount_usd, wallet_address, tx_hash, status, created_at
       FROM payouts WHERE user_id = ? AND kind = 'affiliate' ORDER BY created_at DESC LIMIT 20`
    )
    .all(user.id);

  return NextResponse.json({
    referral_code: user.referral_code,
    wallet_address: user.wallet_address,
    balance_usd: Number(user.affiliate_balance_usd.toFixed(2)),
    referred_users: referredUsers,
    orders,
    payouts,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const wallet = String(body.walletAddress || user.wallet_address || "").trim();

  if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return NextResponse.json({ error: "Connect or enter a valid EVM wallet address" }, { status: 400 });
  }
  if (user.affiliate_balance_usd < 1) {
    return NextResponse.json({ error: "Minimum payout is $1.00" }, { status: 400 });
  }

  const db = getDb();
  const amount = Number(user.affiliate_balance_usd.toFixed(2));
  const txHash = `0x${crypto.randomBytes(32).toString("hex")}`;

  const tx = db.transaction(() => {
    db.prepare(`UPDATE users SET affiliate_balance_usd = 0 WHERE id = ?`).run(user.id);
    db.prepare(
      `INSERT INTO payouts (id, user_id, kind, amount_usd, wallet_address, tx_hash, status, created_at)
       VALUES (?, ?, 'affiliate', ?, ?, ?, 'completed', ?)`
    ).run(generateId("pay"), user.id, amount, wallet, txHash, Date.now());
  });
  tx();

  return NextResponse.json({ ok: true, amount_usd: amount, tx_hash: txHash });
}
