import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateApiKeyValue, generateId } from "@/lib/db";
import { getKeyUsageSummary, type ApiKeyRow } from "@/lib/gateway";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`)
    .all(user.id) as ApiKeyRow[];

  const keys = rows.map((row) => ({
    id: row.id,
    key_value: row.key_value,
    ...getKeyUsageSummary(row),
  }));

  return NextResponse.json({ keys });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first to manage keys" }, { status: 401 });
  }
  const { action, keyId, name } = await req.json();
  const db = getDb();

  if (action === "revoke" && keyId) {
    db.prepare(`UPDATE api_keys SET status = 'revoked' WHERE id = ? AND user_id = ?`).run(
      keyId,
      user.id
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "create_trial") {
    const existing = db
      .prepare(`SELECT COUNT(*) as c FROM api_keys WHERE user_id = ? AND plan_id = 'starter-trial'`)
      .get(user.id) as { c: number };
    if (existing.c > 0) {
      return NextResponse.json({ error: "You already claimed a free starter trial key" }, { status: 400 });
    }
    const { full, prefix } = generateApiKeyValue();
    const id = generateId("key");
    db.prepare(
      `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'starter-trial', 'both', 5, 0, 2, 5, 'active', ?, ?)`
    ).run(id, user.id, full, prefix, name || "Starter Trial Key", Date.now() + 86400_000 * 14, Date.now());
    return NextResponse.json({ ok: true, id, key_value: full });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
