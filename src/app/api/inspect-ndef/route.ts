import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createRequestLogger } from "@/lib/logger";
import { decodeAndInspectNdef } from "@/lib/ndef";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { InspectNdefSchema } from "@/lib/schema";

export async function POST(request: Request) {
  const requestId = request.headers.get("x-request-id") || randomUUID();
  const log = createRequestLogger(requestId, "/api/inspect-ndef");

  const clientKey = getClientKey(request.headers);
  const rate = await checkRateLimit(`inspect:${clientKey}`, 90, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly.", requestId },
      { status: 429, headers: { "X-Request-Id": requestId } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body.", requestId },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const parsed = InspectNdefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid NDEF inspection input.",
        requestId,
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const result = decodeAndInspectNdef(parsed.data.input, parsed.data.chip);
  log.info(
    { mode: result.mode, valid: result.valid, chip: parsed.data.chip },
    "inspected NDEF payload"
  );

  return NextResponse.json(
    { requestId, result },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
      },
    }
  );
}
