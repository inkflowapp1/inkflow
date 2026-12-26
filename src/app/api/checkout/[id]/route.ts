import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getPlanById } from "@/lib/plans";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const order = db.prepare(`SELECT * FROM crypto_orders WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  const plan = getPlanById(String(order.plan_id));
  return NextResponse.json({ order, plan });
}
