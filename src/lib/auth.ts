import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { getDb } from "./db";

const SESSION_COOKIE = "inkflow_session";
const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "inkflow-dev-secret-change-in-production-32bytes"
);

export interface SessionUser {
  id: string;
  email: string | null;
  wallet_address: string | null;
  referral_code: string;
  referred_by: string | null;
  affiliate_balance_usd: number;
  seller_balance_usd: number;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(SECRET);
}

export async function setSessionCookie(userId: string) {
  const token = await createSessionToken(userId);
  const store = await cookies();
  const isHttps =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NEXT_PUBLIC_APP_URL || "").startsWith("https://");
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, SECRET);
    const userId = payload.sub;
    if (!userId) return null;

    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, email, wallet_address, referral_code, referred_by, affiliate_balance_usd, seller_balance_usd
         FROM users WHERE id = ?`
      )
      .get(userId) as SessionUser | undefined;

    return row || null;
  } catch {
    return null;
  }
}
