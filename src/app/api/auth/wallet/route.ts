import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import crypto from "crypto";
import { getDb, generateId } from "@/lib/db";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { address, message, signature, demoMode, referralCode } = await req.json();
    const cleanAddr = String(address || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddr)) {
      return NextResponse.json({ error: "Invalid EVM wallet address" }, { status: 400 });
    }

    if (!demoMode) {
      if (!message || !signature) {
        return NextResponse.json({ error: "Message and signature required" }, { status: 400 });
      }
      const valid = await verifyMessage({
        address: cleanAddr as `0x${string}`,
        message: String(message),
        signature: signature as `0x${string}`,
      });
      if (!valid) {
        return NextResponse.json({ error: "Invalid wallet signature" }, { status: 401 });
      }
    }

    const db = getDb();
    const currentUser = await getCurrentUser();

    // If user is already logged in by email, bind wallet to their account
    if (currentUser && !currentUser.wallet_address) {
      const taken = db
        .prepare(`SELECT id FROM users WHERE LOWER(wallet_address) = LOWER(?)`)
        .get(cleanAddr) as { id: string } | undefined;
      if (!taken) {
        db.prepare(`UPDATE users SET wallet_address = ? WHERE id = ?`).run(cleanAddr, currentUser.id);
        return NextResponse.json({ ok: true, userId: currentUser.id, wallet: cleanAddr });
      }
    }

    let user = db
      .prepare(`SELECT id FROM users WHERE LOWER(wallet_address) = LOWER(?)`)
      .get(cleanAddr) as { id: string } | undefined;

    if (!user) {
      const userId = generateId("usr");
      const myRef = crypto.randomBytes(4).toString("hex").toUpperCase();
      const cleanRef = referralCode ? String(referralCode).trim().toUpperCase() : null;
      db.prepare(
        `INSERT INTO users (id, wallet_address, referral_code, referred_by, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(userId, cleanAddr, myRef, cleanRef, Date.now());
      user = { id: userId };
    }

    await setSessionCookie(user.id);
    return NextResponse.json({ ok: true, userId: user.id, wallet: cleanAddr });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Wallet auth failed" },
      { status: 500 }
    );
  }
}
