import { NextResponse } from "next/server";
import { authenticateApiKey, extractApiKey, getKeyUsageSummary } from "@/lib/gateway";

export async function GET(req: Request) {
  const keyVal = extractApiKey(req);
  const auth = authenticateApiKey(keyVal);
  if (!auth.ok) {
    return NextResponse.json({ error: { message: auth.error } }, { status: auth.status });
  }
  return NextResponse.json(getKeyUsageSummary(auth.key));
}
