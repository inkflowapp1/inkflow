import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, generateApiKeyValue, generateId } from "@/lib/db";
import { BRAND } from "@/lib/brand";

interface MiningRow {
  wallet_address: string;
  user_id: string | null;
  token_balance_usd: number;
  accrued_usd: number;
  total_claimed_usd: number;
  last_updated_at: number;
  created_at: number;
}

function computeAccrued(row: MiningRow): number {
  if (row.token_balance_usd < BRAND.miningMinHoldUsd) return row.accrued_usd;
  const elapsedSec = Math.max(0, (Date.now() - row.last_updated_at) / 1000);
  // Rate: Hold $X -> earn $X per week (604,800 seconds)
  const perSec = row.token_balance_usd / 604_800;
  const total = Math.min(BRAND.miningMaxUnclaimedUsd, row.accrued_usd + elapsedSec * perSec);
  return Number(total.toFixed(6));
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  const url = new URL(req.url);
  const wallet = url.searchParams.get("wallet") || user?.wallet_address || null;
  if (!wallet) {
    return NextResponse.json({ position: null });
  }
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM mining_positions WHERE LOWER(wallet_address) = LOWER(?)`)
    .get(wallet) as MiningRow | undefined;

  if (!row) {
    return NextResponse.json({ position: null });
  }

  const liveAccrued = computeAccrued(row);
  return NextResponse.json({
    position: {
      ...row,
      accrued_usd: liveAccrued,
      rate_per_sec: row.token_balance_usd >= BRAND.miningMinHoldUsd ? row.token_balance_usd / 604_800 : 0,
      weekly_rate_usd: row.token_balance_usd >= BRAND.miningMinHoldUsd ? row.token_balance_usd : 0,
      max_unclaimed_usd: BRAND.miningMaxUnclaimedUsd,
    },
  });
}

export async function POST(req: Request) {
  const { action, wallet, holdUsd } = await req.json();
  const user = await getCurrentUser();
  const targetWallet = String(wallet || user?.wallet_address || "").trim();

  if (!/^0x[a-fA-F0-9]{40}$/.test(targetWallet)) {
    return NextResponse.json({ error: "Connect a valid EVM wallet first" }, { status: 400 });
  }

  const db = getDb();
  const now = Date.now();
  const existing = db
    .prepare(`SELECT * FROM mining_positions WHERE LOWER(wallet_address) = LOWER(?)`)
    .get(targetWallet) as MiningRow | undefined;

  if (action === "sync") {
    const balanceUsd = Math.max(0, Number(holdUsd) || 100);
    if (!existing) {
      // Seed initial realistic accrued balance (e.g. ~6 hours of mining) so user can immediately test Claim
      const initialAccrued =
        balanceUsd >= BRAND.miningMinHoldUsd
          ? Number(Math.min(BRAND.miningMaxUnclaimedUsd, (balanceUsd / 7) * 0.25).toFixed(4))
          : 0;
      db.prepare(
        `INSERT INTO mining_positions (wallet_address, user_id, token_balance_usd, accrued_usd, total_claimed_usd, last_updated_at, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      ).run(targetWallet, user?.id || null, balanceUsd, initialAccrued, now, now);
    } else {
      const accrued = computeAccrued(existing);
      db.prepare(
        `UPDATE mining_positions SET token_balance_usd = ?, accrued_usd = ?, user_id = COALESCE(user_id, ?), last_updated_at = ? WHERE wallet_address = ?`
      ).run(balanceUsd, accrued, user?.id || null, now, existing.wallet_address);
    }
    const updated = db
      .prepare(`SELECT * FROM mining_positions WHERE LOWER(wallet_address) = LOWER(?)`)
      .get(targetWallet) as MiningRow;
    return NextResponse.json({
      ok: true,
      position: {
        ...updated,
        accrued_usd: computeAccrued(updated),
        rate_per_sec: updated.token_balance_usd >= BRAND.miningMinHoldUsd ? updated.token_balance_usd / 604_800 : 0,
        weekly_rate_usd: updated.token_balance_usd >= BRAND.miningMinHoldUsd ? updated.token_balance_usd : 0,
        max_unclaimed_usd: BRAND.miningMaxUnclaimedUsd,
      },
    });
  }

  if (action === "claim") {
    if (!existing) {
      return NextResponse.json({ error: "No active mining position for this wallet" }, { status: 404 });
    }
    const accrued = computeAccrued(existing);
    if (accrued < 0.01) {
      return NextResponse.json({ error: "Nothing to claim yet (minimum $0.01)" }, { status: 400 });
    }

    let apiKeyValue = "";
    let createdNewKey = false;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE mining_positions SET accrued_usd = 0, total_claimed_usd = total_claimed_usd + ?, last_updated_at = ? WHERE wallet_address = ?`
      ).run(accrued, now, existing.wallet_address);

      // Find user's existing active mined key or create one
      const existingKey = user
        ? (db
            .prepare(
              `SELECT * FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`
            )
            .get(user.id) as { id: string; key_value: string } | undefined)
        : undefined;

      if (existingKey) {
        db.prepare(`UPDATE api_keys SET budget_usd = budget_usd + ? WHERE id = ?`).run(
          accrued,
          existingKey.id
        );
        apiKeyValue = existingKey.key_value;
      } else {
        const { full, prefix } = generateApiKeyValue();
        apiKeyValue = full;
        createdNewKey = true;
        db.prepare(
          `INSERT INTO api_keys (id, user_id, key_value, key_prefix, name, plan_id, tier, budget_usd, consumed_usd, window_5h_limit_usd, window_7d_limit_usd, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, 'mined-credits', 'both', ?, 0, 25, 100, 'active', NULL, ?)`
        ).run(
          generateId("key"),
          user?.id || existing.user_id || null,
          full,
          prefix,
          `Mined Credits (${targetWallet.slice(0, 6)}...${targetWallet.slice(-4)})`,
          accrued,
          now
        );
      }
    });

    tx();

    return NextResponse.json({
      ok: true,
      claimed_usd: Number(accrued.toFixed(4)),
      api_key: apiKeyValue,
      created_new_key: createdNewKey,
    });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
