import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const { status, healthCheck } = await req.json();
  const db = getDb();

  if (status && ["serving", "paused"].includes(status)) {
    db.prepare(`UPDATE seller_accounts SET status = ? WHERE id = ? AND user_id = ?`).run(
      status,
      id,
      user.id
    );
  }
  if (healthCheck) {
    db.prepare(`UPDATE seller_accounts SET last_health_check = ? WHERE id = ? AND user_id = ?`).run(
      Date.now(),
      id,
      user.id
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const db = getDb();
  db.prepare(`DELETE FROM seller_accounts WHERE id = ? AND user_id = ?`).run(id, user.id);
  return NextResponse.json({ ok: true });
}
