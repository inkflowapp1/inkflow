import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: Request) {
  const { code } = await req.json();
  const clean = String(code || "").trim().toUpperCase();
  if (!clean) {
    return NextResponse.json({ valid: false, error: "Enter a promo code" }, { status: 400 });
  }
  const db = getDb();
  const row = db
    .prepare(`SELECT code, discount_pct FROM promo_codes WHERE code = ? AND active = 1`)
    .get(clean) as { code: string; discount_pct: number } | undefined;

  if (!row) {
    return NextResponse.json({ valid: false, error: "Invalid or expired promo code" }, { status: 404 });
  }
  return NextResponse.json({ valid: true, code: row.code, discount_pct: row.discount_pct });
}
