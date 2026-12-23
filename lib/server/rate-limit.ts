import { NextResponse } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function pruneExpired(now: number) {
  if (buckets.size < 2000) return;
  for (const [k, b] of buckets.entries()) {
    if (b.resetAt <= now) buckets.delete(k);
  }
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashPipeline(commands: Array<Array<string | number>>): Promise<any[] | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request): string {
  const trustProxy = process.env.TRUST_PROXY === "true";
  const trustCloudflare = process.env.TRUST_CLOUDFLARE === "true";
  const isVercel = process.env.VERCEL === "1";

  // Only trust proxy-injected IP headers when deployed behind that verified proxy
  if (trustCloudflare || trustProxy) {
    const cfIp = req.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }

  if (isVercel || trustProxy) {
    const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercelIp) return vercelIp;
  }

  if (trustProxy || isVercel) {
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) {
      const hops = fwd.split(",").map((s) => s.trim()).filter(Boolean);
      // Rightmost hop added by trusted reverse proxy (resistant to client-prepended XFF spoofing)
      if (hops.length > 0) return hops[hops.length - 1];
    }
  }
  return "local";
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  limit: number;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const redisKey = `farnavi:rl:${key}`;
  const remote = await upstashPipeline([["GET", redisKey], ["PTTL", redisKey]]);
  if (remote) {
    const count = Number(remote[0]?.result ?? 0);
    const pttl = Number(remote[1]?.result ?? windowMs);
    if (count >= limit && pttl > 0) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
        remaining: 0,
        limit,
      };
    }
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, limit - count),
      limit,
    };
  }

  const now = Date.now();
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0, remaining: limit, limit };
  }
  if (cur.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)),
      remaining: 0,
      limit,
    };
  }
  return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - cur.count), limit };
}

export async function recordRateLimitHit(key: string, windowMs: number): Promise<number> {
  const redisKey = `farnavi:rl:${key}`;
  const remote = await upstashPipeline([
    ["INCR", redisKey],
    ["PTTL", redisKey],
  ]);
  if (remote) {
    const count = Number(remote[0]?.result ?? 1);
    const pttl = Number(remote[1]?.result ?? -1);
    if (count === 1 || pttl < 0) {
      await upstashPipeline([["PEXPIRE", redisKey, windowMs]]);
    }
    return count;
  }

  const now = Date.now();
  pruneExpired(now);
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return 1;
  }
  cur.count += 1;
  return cur.count;
}

export async function resetRateLimit(key: string): Promise<void> {
  const redisKey = `farnavi:rl:${key}`;
  await upstashPipeline([["DEL", redisKey]]);
  buckets.delete(key);
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const redisKey = `farnavi:rl:${key}`;
  const remote = await upstashPipeline([
    ["INCR", redisKey],
    ["PTTL", redisKey],
  ]);
  if (remote) {
    const count = Number(remote[0]?.result ?? 1);
    let pttl = Number(remote[1]?.result ?? -1);
    if (count === 1 || pttl < 0) {
      await upstashPipeline([["PEXPIRE", redisKey, windowMs]]);
      pttl = windowMs;
    }
    if (count > limit) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
        remaining: 0,
        limit,
      };
    }
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, limit - count),
      limit,
    };
  }

  const now = Date.now();
  pruneExpired(now);
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - 1), limit };
  }
  cur.count += 1;
  if (cur.count > limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)),
      remaining: 0,
      limit,
    };
  }
  return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - cur.count), limit };
}

export async function enforceRateLimit(
  req: Request,
  opts: { scope: string; limit: number; windowMs: number; keySuffix?: string }
): Promise<{ ok: true; remaining: number } | { ok: false; response: NextResponse }> {
  const subject = opts.keySuffix || getClientIp(req);
  const key = `${opts.scope}:${subject}`;
  const res = await consumeRateLimit(key, opts.limit, opts.windowMs);
  if (!res.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Too many requests. Please try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(res.retryAfterSec),
            "X-RateLimit-Limit": String(res.limit),
            "X-RateLimit-Remaining": "0",
            "Cache-Control": "no-store",
          },
        }
      ),
    };
  }
  return { ok: true, remaining: res.remaining };
}
