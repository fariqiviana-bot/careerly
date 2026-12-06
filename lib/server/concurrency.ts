const g = globalThis as unknown as {
  __farnaviKeyLocks?: Map<string, Promise<unknown>>;
};

function getLockMap(): Map<string, Promise<unknown>> {
  if (!g.__farnaviKeyLocks) {
    g.__farnaviKeyLocks = new Map();
  }
  return g.__farnaviKeyLocks;
}

/**
 * Serializes critical sections per logical key (e.g. `doc-cap:<userId>`) inside this Node process.
 * Always pair with DB-level atomic conditions / row locks so multi-replica PostgreSQL stays strictly safe too.
 */
export async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const locks = getLockMap();
  const prev = locks.get(key) ?? Promise.resolve();

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.catch(() => {}).then(() => gate);
  locks.set(key, chained);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chained) {
      locks.delete(key);
    }
  }
}