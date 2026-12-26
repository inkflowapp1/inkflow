import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { runUpstreamInference, type ChatMessage } from "@/lib/gateway";
import { BRAND } from "@/lib/brand";

export async function POST(req: Request) {
  try {
    const { messages, model } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "Messages required" }, { status: 400 });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "local-client";
    const dayKey = new Date().toISOString().slice(0, 10);

    const db = getDb();
    const row = db
      .prepare(`SELECT count FROM free_chat_usage WHERE client_id = ? AND day_key = ?`)
      .get(ip, dayKey) as { count: number } | undefined;

    const currentCount = row?.count || 0;
    if (currentCount >= BRAND.freeChatDailyLimit) {
      return NextResponse.json(
        {
          error: `Daily free chat limit reached (${BRAND.freeChatDailyLimit}/${BRAND.freeChatDailyLimit}). Claim free mined credits or pick a plan to continue.`,
          remaining: 0,
        },
        { status: 429 }
      );
    }

    db.prepare(
      `INSERT INTO free_chat_usage (client_id, day_key, count) VALUES (?, ?, 1)
       ON CONFLICT(client_id, day_key) DO UPDATE SET count = count + 1`
    ).run(ip, dayKey);

    const cleanMessages: ChatMessage[] = messages.slice(-12).map((m: { role?: string; content?: string }) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as ChatMessage["role"],
      content: String(m.content || ""),
    }));

    const result = await runUpstreamInference({
      model: model || "claude-sonnet-4-5",
      messages: cleanMessages,
      system: `You are ${BRAND.name}'s helpful frontier coding & AI assistant. Be concise, accurate, and practical.`,
      maxTokens: 1024,
    });

    return NextResponse.json({
      reply: result.text,
      model: model || "claude-sonnet-4-5",
      source: result.upstreamSource,
      remaining: Math.max(0, BRAND.freeChatDailyLimit - (currentCount + 1)),
      limit: BRAND.freeChatDailyLimit,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chat failed" },
      { status: 500 }
    );
  }
}
