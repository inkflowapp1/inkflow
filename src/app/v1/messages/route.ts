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
    return NextResponse.json(
      { type: "error", error: { type: "authentication_error", message: auth.error } },
      { status: auth.status }
    );
  }

  let body: {
    model?: string;
    system?: string;
    messages?: Array<{ role: string; content: string | Array<{ type: string; text?: string }> }>;
    max_tokens?: number;
    temperature?: number;
    stream?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { type: "error", error: { type: "invalid_request_error", message: "Invalid JSON body" } },
      { status: 400 }
    );
  }

  const model = body.model || "claude-sonnet-4-5";
  const messages: ChatMessage[] = (body.messages || []).map((m) => ({
    role: (m.role === "assistant" ? "assistant" : "user") as ChatMessage["role"],
    content: Array.isArray(m.content)
      ? m.content.map((c) => c.text || "").join("\n")
      : String(m.content || ""),
  }));

  const result = await runUpstreamInference({
    model,
    messages,
    system: body.system,
    maxTokens: body.max_tokens || 1024,
    temperature: body.temperature,
  });

  const latencyMs = Date.now() - start;
  recordUsage({
    apiKeyId: auth.key.id,
    model,
    protocol: "messages",
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    latencyMs,
    sellerAccountId: result.sellerAccountId,
  });

  const msgId = generateId("msg");

  if (body.stream) {
    const encoder = new TextEncoder();
    const chunks = result.text.match(/.{1,36}/g) || [result.text];
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `event: message_start\ndata: ${JSON.stringify({
              type: "message_start",
              message: { id: msgId, type: "message", role: "assistant", model, content: [] },
            })}\n\n`
          )
        );
        for (const chunk of chunks) {
          controller.enqueue(
            encoder.encode(
              `event: content_block_delta\ndata: ${JSON.stringify({
                type: "content_block_delta",
                index: 0,
                delta: { type: "text_delta", text: chunk },
              })}\n\n`
            )
          );
        }
        controller.enqueue(
          encoder.encode(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`)
        );
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
    });
  }

  return NextResponse.json({
    id: msgId,
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text: result.text }],
    stop_reason: "end_turn",
    usage: {
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
    },
  });
}
