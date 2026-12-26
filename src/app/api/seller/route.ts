import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateId } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const accounts = db
    .prepare(
      `SELECT id, provider, label, credential_hint, status, requests_served, earned_usd, last_health_check, created_at
       FROM seller_accounts WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(user.id);

  const payouts = db
    .prepare(
      `SELECT id, amount_usd, wallet_address, tx_hash, status, created_at
       FROM payouts WHERE user_id = ? AND kind = 'seller' ORDER BY created_at DESC LIMIT 20`
    )
    .all(user.id);

  return NextResponse.json({
    balance_usd: Number(user.seller_balance_usd.toFixed(4)),
    wallet_address: user.wallet_address,
    accounts,
    payouts,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to connect an AI account" }, { status: 401 });
  }
  const { provider, label, credential } = await req.json();
  const cleanProvider = String(provider || "").toLowerCase();
  if (!["anthropic", "openai", "gemini"].includes(cleanProvider)) {
    return NextResponse.json({ error: "Provider must be anthropic, openai, or gemini" }, { status: 400 });
  }
  const secret = String(credential || "").trim();
  if (secret.length < 8) {
    return NextResponse.json({ error: "Enter a valid API key or session token" }, { status: 400 });
  }
  const hint = `${secret.slice(0, 6)}...${secret.slice(-4)}`;
  const id = generateId("sel");
  const now = Date.now();

  const db = getDb();
  db.prepare(
    `INSERT INTO seller_accounts (id, user_id, provider, label, credential_hint, credential_secret, status, last_health_check, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'serving', ?, ?)`
  ).run(
    id,
    user.id,
    cleanProvider,
    String(label || `${cleanProvider.toUpperCase()} Account`).trim(),
    hint,
    secret,
    now,
    now
  );

  return NextResponse.json({ ok: true, id });
}
