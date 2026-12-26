import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";

const bootTimestamp = Date.now();

async function checkUpstashHealth(): Promise<"ok" | "degraded" | "unconfigured"> {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!baseUrl || !token) return "unconfigured";

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/ping`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? "ok" : "degraded";
  } catch {
    return "degraded";
  }
}

export async function GET() {
  const redisStatus = await checkUpstashHealth();
  const healthy = redisStatus !== "degraded";

  const payload = {
    status: healthy ? "ok" : "degraded",
    service: "claude-code-nfc",
    version: "1.0.0",
    uptimeMs: Date.now() - bootTimestamp,
    timestamp: new Date().toISOString(),
    checks: {
      compiler: "ok",
      rateLimitStore: redisStatus === "unconfigured" ? "memory-fallback" : redisStatus,
    },
  };

  if (!healthy) {
    logger.warn({ payload }, "health check degraded");
    return NextResponse.json(payload, { status: 503 });
  }

  return NextResponse.json(payload, { status: 200 });
}
