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
    input?: string | Array<{ role?: string; content?: string }>;
    instructions?: string;
    max_output_tokens?: number;
    stream?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: { message: "Invalid JSON body" } }, { status: 400 });
  }

  const model = body.model || "gpt-4.1";
  const messages: ChatMessage[] = Array.isArray(body.input)
    ? body.input.map((item) => ({
        role: (item.role === "assistant" || item.role === "system" ? item.role : "user") as ChatMessage["role"],
        content: String(item.content || ""),
      }))
    : [{ role: "user", content: String(body.input || "") }];

  const result = await runUpstreamInference({
    model,
    messages,
    system: body.instructions,
    maxTokens: body.max_output_tokens,
  });

  const latencyMs = Date.now() - start;
  recordUsage({
    apiKeyId: auth.key.id,
    model,
    protocol: "responses",
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    latencyMs,
    sellerAccountId: result.sellerAccountId,
  });

  const respId = generateId("resp");
  const msgId = generateId("msg");

  if (body.stream) {
    const encoder = new TextEncoder();
    const chunks = result.text.match(/.{1,36}/g) || [result.text];
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(
            encoder.encode(
              `event: response.output_text.delta\ndata: ${JSON.stringify({
                type: "response.output_text.delta",
                delta: chunk,
              })}\n\n`
            )
          );
        }
        controller.enqueue(
          encoder.encode(
            `event: response.completed\ndata: ${JSON.stringify({
              type: "response.completed",
              response: { id: respId, status: "completed", model, output_text: result.text },
            })}\n\n`
          )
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
    id: respId,
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    model,
    output_text: result.text,
    output: [
      {
        id: msgId,
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: result.text }],
      },
    ],
    usage: {
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      total_tokens: result.inputTokens + result.outputTokens,
    },
  });
}
