import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateDepositAddress, generateId } from "@/lib/db";
import { CRYPTO_CURRENCIES, getPlanById } from "@/lib/plans";

export async function POST(req: Request) {
  try {
    const { planId, months, currency, email, promoCode, referralCode } = await req.json();
    const plan = getPlanById(String(planId || ""));
    if (!plan) {
      return NextResponse.json({ error: "Invalid plan selected" }, { status: 400 });
    }
    const cleanMonths = Math.max(1, Math.min(12, Number(months) || 1));
    const curr = CRYPTO_CURRENCIES.find((c) => c.code === currency) || CRYPTO_CURRENCIES[0];

    const db = getDb();
    let discountPct = 0;
    let validPromo: string | null = null;
    if (promoCode) {
      const promo = db
        .prepare(`SELECT code, discount_pct FROM promo_codes WHERE code = ? AND active = 1`)
        .get(String(promoCode).trim().toUpperCase()) as { code: string; discount_pct: number } | undefined;
      if (promo) {
        discountPct = promo.discount_pct;
        validPromo = promo.code;
      }
    }

    const subtotal = plan.monthlyPriceUsd * cleanMonths;
    const amountUsd = Number((subtotal * (1 - discountPct / 100)).toFixed(2));
    const cryptoAmount = Number((amountUsd / curr.rateUsd).toFixed(curr.rateUsd >= 100 ? 6 : 2));

    const user = await getCurrentUser();
    const orderId = generateId("ord");
    const depositAddress = generateDepositAddress(curr.code);
    const now = Date.now();
    const expiresAt = now + 30 * 60_000;

    const cleanRef = (referralCode || user?.referred_by || null)
      ? String(referralCode || user?.referred_by).trim().toUpperCase()
      : null;

    db.prepare(
      `INSERT INTO crypto_orders (id, user_id, email, plan_id, months, promo_code, discount_pct, amount_usd, currency, crypto_amount, deposit_address, status, referred_by, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    ).run(
      orderId,
      user?.id || null,
      email ? String(email).trim().toLowerCase() : user?.email || null,
      plan.id,
      cleanMonths,
      validPromo,
      discountPct,
      amountUsd,
      curr.code,
      cryptoAmount,
      depositAddress,
      cleanRef,
      expiresAt,
      now
    );

    return NextResponse.json({
      id: orderId,
      amount_usd: amountUsd,
      currency: curr.code,
      crypto_amount: cryptoAmount,
      deposit_address: depositAddress,
      expires_at: expiresAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create invoice" },
      { status: 500 }
    );
  }
}
