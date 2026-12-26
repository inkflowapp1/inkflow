import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import { hashPassword, setSessionCookie, verifyPassword } from "@/lib/auth";
import crypto from "crypto";

export async function POST(req: Request) {
  try {
    const { email, password, mode, referralCode } = await req.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    }
    if (!password || String(password).length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM users WHERE email = ?`)
      .get(cleanEmail) as { id: string; password_hash: string | null } | undefined;

    if (mode === "login") {
      if (!existing) {
        return NextResponse.json({ error: "Account not found. Switch to Sign up." }, { status: 404 });
      }
      if (existing.password_hash) {
        const valid = await verifyPassword(String(password), existing.password_hash);
        if (!valid) {
          return NextResponse.json({ error: "Invalid password" }, { status: 401 });
        }
      }
      await setSessionCookie(existing.id);
      return NextResponse.json({ ok: true, userId: existing.id });
    }

    // Register (or login if already exists with same password)
    if (existing) {
      if (existing.password_hash && (await verifyPassword(String(password), existing.password_hash))) {
        await setSessionCookie(existing.id);
        return NextResponse.json({ ok: true, userId: existing.id });
      }
      return NextResponse.json({ error: "Email already registered. Please sign in." }, { status: 409 });
    }

    const userId = generateId("usr");
    const hash = await hashPassword(String(password));
    const myRef = crypto.randomBytes(4).toString("hex").toUpperCase();
    const cleanRef = referralCode ? String(referralCode).trim().toUpperCase() : null;

    db.prepare(
      `INSERT INTO users (id, email, password_hash, referral_code, referred_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(userId, cleanEmail, hash, myRef, cleanRef, Date.now());

    await setSessionCookie(userId);
    return NextResponse.json({ ok: true, userId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Auth failed" },
      { status: 500 }
    );
  }
}
