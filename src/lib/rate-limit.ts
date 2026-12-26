export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  backend: "upstash" | "memory";
}

interface BucketEntry {
  timestamps: number[];
}

const memoryBuckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 2000;

export function resetMemoryRateLimiter() {
  memoryBuckets.clear();
}

export function getClientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

async function checkUpstashLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult | null> {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!baseUrl || !token) return null;

  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const redisKey = `ratelimit:nfc:${key}`;

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, windowSec, "NX"],
        ["TTL", redisKey],
      ]),
      signal: AbortSignal.timeout(1500),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as Array<{ result?: number }>;
    const count = Number(data[0]?.result ?? 1);
    const ttl = Math.max(1, Number(data[2]?.result ?? windowSec));

    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + ttl * 1000,
      backend: "upstash",
    };
  } catch {
    return null;
  }
}

export async function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): Promise<RateLimitResult> {
  const upstash = await checkUpstashLimit(key, limit, windowMs);
  if (upstash) return upstash;

  const now = Date.now();
  const cutoff = now - windowMs;

  if (memoryBuckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of memoryBuckets.entries()) {
      const fresh = bucket.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        memoryBuckets.delete(bucketKey);
      } else {
        bucket.timestamps = fresh;
      }
    }
  }

  const entry = memoryBuckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    memoryBuckets.set(key, entry);
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt: oldest + windowMs,
      backend: "memory",
    };
  }

  entry.timestamps.push(now);
  memoryBuckets.set(key, entry);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - entry.timestamps.length),
    resetAt: now + windowMs,
    backend: "memory",
  };
}
