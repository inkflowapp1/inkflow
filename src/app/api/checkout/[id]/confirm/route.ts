import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, generateApiKeyValue, generateId } from "@/lib/db";
import { getPlanById } from "@/lib/plans";
import { BRAND } from "@/lib/brand";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const db = getDb();

  const order = db.prepare(`SELECT * FROM crypto_orders WHERE id = ?`).get(id) as
    | {
        id: string;
        user_id: string | null;
        email: string | null;
        plan_id: string;
        months: number;
        promo_code: string | null;
        amount_usd: number;
        status: string;
        issued_api_key: string | null;
        referred_by: string | null;
      }
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (order.status === "paid") {
    return NextResponse.json({
      ok: true,
      status: "paid",
      issued_api_key: order.issued_api_key,
    });
  }

  const plan = getPlanById(order.plan_id);
  if (!plan) {
    return NextResponse.json({ error: "Plan not found" }, { status: 400 });
  }

  const txHash =
    String(body.txHash || "").trim() || `0x${crypto.randomBytes(32).toString("hex")}`;
  const { full, prefix } = generateApiKeyValue();
  const keyId = generateId("key");
  const now = Date.now();
  const expiresAt = now + order.months * 30 * 86400_000;
  const totalBudget = Number((plan.budgetUsd * order.months).toFixed(2));

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active', ?, ?)`
    ).run(
      keyId,
      order.user_id,
      full,
      prefix,
      `${plan.name} (${order.months}mo)`,
      plan.id,
      plan.tier,
      totalBudget,
      plan.window5hUsd,
      plan.window7dUsd,
      expiresAt,
      now
    );

    if (order.promo_code) {
      db.prepare(`UPDATE promo_codes SET uses = uses + 1 WHERE code = ?`).run(order.promo_code);
    }

    let commission = 0;
    if (order.referred_by) {
      const referrer = db
        .prepare(`SELECT id FROM users WHERE referral_code = ?`)
        .get(order.referred_by) as { id: string } | undefined;
      if (referrer && referrer.id !== order.user_id) {
        commission = Number(((order.amount_usd * BRAND.affiliateSharePct) / 100).toFixed(2));
        db.prepare(
          `UPDATE users SET affiliate_balance_usd = affiliate_balance_usd + ? WHERE id = ?`
        ).run(commission, referrer.id);
      }
    }

    db.prepare(
      `UPDATE crypto_orders SET status = 'paid', tx_hash = ?, issued_api_key = ?, affiliate_commission_usd = ?, paid_at = ? WHERE id = ?`
    ).run(txHash, full, commission, now, order.id);
  });

  tx();

  return NextResponse.json({
    ok: true,
    status: "paid",
    tx_hash: txHash,
    issued_api_key: full,
    budget_usd: totalBudget,
  });
}
