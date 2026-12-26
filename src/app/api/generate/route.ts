import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { compileNfcRoutine } from "@/lib/compiler";
import { createRequestLogger } from "@/lib/logger";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { RoutineConfigSchema } from "@/lib/schema";

export async function POST(request: Request) {
  const requestId = request.headers.get("x-request-id") || randomUUID();
  const log = createRequestLogger(requestId, "/api/generate");
  const startedAt = Date.now();

  const clientKey = getClientKey(request.headers);
  const rate = await checkRateLimit(`generate:${clientKey}`, 60, 60_000);

  if (!rate.allowed) {
    log.warn({ clientKey, resetAt: rate.resetAt }, "rate limit exceeded");
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Wait a few seconds before compiling again.",
        requestId,
      },
      {
        status: 429,
        headers: {
          "X-Request-Id": requestId,
          "X-RateLimit-Remaining": "0",
          "Retry-After": String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    log.warn("malformed JSON payload");
    return NextResponse.json(
      {
        error: "Invalid JSON body. Send a valid NFC routine configuration.",
        requestId,
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const parsed = RoutineConfigSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => ({
      path: issue.path.join(".") || "root",
      message: issue.message,
    }));
    log.info({ issueCount: fieldErrors.length }, "routine validation failed");
    return NextResponse.json(
      {
        error: fieldErrors[0]?.message || "Invalid routine configuration.",
        details: fieldErrors,
        requestId,
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const artifact = compileNfcRoutine(parsed.data);
  const durationMs = Date.now() - startedAt;

  log.info(
    {
      tagId: artifact.tagId,
      chip: parsed.data.chip,
      platform: parsed.data.platform,
      actionCount: parsed.data.actions.length,
      ndefBytes: artifact.ndef.totalBytes,
      fitsChip: artifact.ndef.fitsChip,
      durationMs,
    },
    "compiled NFC routine"
  );

  return NextResponse.json(
    {
      requestId,
      artifact,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
        "X-RateLimit-Remaining": String(rate.remaining),
      },
    }
  );
}
