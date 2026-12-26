import { NextResponse } from "next/server";
import {
  authenticateApiKey,
  extractApiKey,
  recordUsage,
  runUpstreamInference,
  type ChatMessage,
} from "@/lib/gateway";
import { generateId } from "@/lib/db";

export async function POST(req: Request) {
  const start = Date.now();
  const auth = authenticateApiKey(extractApiKey(req));
  if (!auth.ok) {
    return NextResponse.json({ error: { message: auth.error } }, { status: auth.status });
  }

  let body: {
    model?: string;
    messages?: Array<{ role: string; content: string | Array<{ type: string; text?: string }> }>;
    max_tokens?: number;
    temperature?: number;
    stream?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: { message: "Invalid JSON body" } }, { status: 400 });
  }

  const model = body.model || "gpt-4.1";
  const messages: ChatMessage[] = (body.messages || []).map((m) => ({
    role: (m.role === "system" || m.role === "assistant" ? m.role : "user") as ChatMessage["role"],
    content: Array.isArray(m.content)
      ? m.content.map((c) => c.text || "").join("\n")
      : String(m.content || ""),
  }));

  const result = await runUpstreamInference({
    model,
    messages,
    maxTokens: body.max_tokens,
    temperature: body.temperature,
  });

  const latencyMs = Date.now() - start;
  recordUsage({
    apiKeyId: auth.key.id,
    model,
    protocol: "chat",
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    latencyMs,
    sellerAccountId: result.sellerAccountId,
  });

  const completionId = generateId("chatcmpl");
  const created = Math.floor(Date.now() / 1000);

  if (body.stream) {
    const encoder = new TextEncoder();
    const chunks = result.text.match(/.{1,32}/g) || [result.text];
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          const payload = {
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model,
            choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }],
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        }
        const done = {
          id: completionId,
          object: "chat.completion.chunk",
          created,
          model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(done)}\n\n`));
        controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  return NextResponse.json({
    id: completionId,
    object: "chat.completion",
    created,
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: result.text },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: result.inputTokens,
      completion_tokens: result.outputTokens,
      total_tokens: result.inputTokens + result.outputTokens,
    },
  });
}
