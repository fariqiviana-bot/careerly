import crypto from "crypto";

const g = globalThis as unknown as {
  __farnaviKeyLocks?: Map<string, Promise<unknown>>;
};

function getLockMap(): Map<string, Promise<unknown>> {
  if (!g.__farnaviKeyLocks) {
    g.__farnaviKeyLocks = new Map();
  }
  return g.__farnaviKeyLocks;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashCommand(command: Array<string | number>): Promise<any> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function acquireDistributedLock(
  key: string,
  ttlMs = 15_000,
  waitTimeoutMs = 8_000
): Promise<{ redisKey: string; ownerToken: string } | null> {
  if (!getUpstashConfig()) return null;
  const redisKey = `farnavi:lock:${key}`;
  const ownerToken = crypto.randomBytes(16).toString("hex");
  const deadline = Date.now() + waitTimeoutMs;

  while (Date.now() < deadline) {
    const res = await upstashCommand(["SET", redisKey, ownerToken, "NX", "PX", ttlMs]);
    if (res === "OK") return { redisKey, ownerToken };
    if (res === null) {
      // Redis unreachable — degrade cleanly to in-process + DB row lock
      return null;
    }
    await new Promise((r) => setTimeout(r, 40 + Math.floor(Math.random() * 40)));
  }
  throw new Error(`Distributed lock timeout for key: ${key}`);
}

async function releaseDistributedLock(lock: { redisKey: string; ownerToken: string } | null): Promise<void> {
  if (!lock) return;
  const lua = 'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end';
  await upstashCommand(["EVAL", lua, 1, lock.redisKey, lock.ownerToken]).catch(() => {});
}

/**
 * Serializes critical sections per logical key (e.g. `doc-cap:<userId>`):
 * - Uses in-process promise chaining on single-node deployments.
 * - Automatically layers a distributed Upstash Redis SET-NX-PX lock across multi-replica deployments.
 * - Always paired with DB-level atomic conditions / row locks in PostgreSQL.
 */
export async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const locks = getLockMap();
  const prev = locks.get(key) ?? Promise.resolve();

  let releaseLocal!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseLocal = resolve;
  });
  const chained = prev.catch(() => {}).then(() => gate);
  locks.set(key, chained);

  await prev.catch(() => {});
  let distLock: { redisKey: string; ownerToken: string } | null = null;
  try {
    distLock = await acquireDistributedLock(key);
    return await fn();
  } finally {
    await releaseDistributedLock(distLock).catch(() => {});
    releaseLocal();
    if (locks.get(key) === chained) {
      locks.delete(key);
    }
  }
}
