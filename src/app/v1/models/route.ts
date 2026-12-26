import { NextResponse } from "next/server";
import { MODEL_CATALOG } from "@/lib/models";

export async function GET() {
  return NextResponse.json({
    object: "list",
    data: MODEL_CATALOG.map((m) => ({
      id: m.id,
      object: "model",
      created: 1735689600,
      owned_by: m.provider,
      name: m.name,
      context_window: m.contextWindow,
      pricing: {
        input_per_1m_usd: m.inputPer1M,
        output_per_1m_usd: m.outputPer1M,
      },
      protocols: m.protocols,
    })),
  });
}
