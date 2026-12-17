import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function buildDatasourceUrlWithPoolDefaults(rawUrl: string | undefined): string | undefined {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("file:")) {
    const qIndex = trimmed.indexOf("?");
    const base = qIndex >= 0 ? trimmed.slice(0, qIndex) : trimmed;
    const rawQuery = qIndex >= 0 ? trimmed.slice(qIndex + 1) : "";
    const params = new URLSearchParams(rawQuery);

    if (!params.has("connection_limit")) {
      params.set("connection_limit", "1");
    }
    if (!params.has("socket_timeout")) {
      params.set("socket_timeout", "15");
    }

    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }

  if (!trimmed.startsWith("postgresql://") && !trimmed.startsWith("postgres://")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const params = parsed.searchParams;

    if (!params.has("connection_limit")) {
      const limit = Number(process.env.PRISMA_CONNECTION_LIMIT || 10);
      params.set("connection_limit", String(Number.isFinite(limit) && limit >= 2 && limit <= 50 ? Math.floor(limit) : 10));
    }
    if (!params.has("pool_timeout")) {
      const poolTimeout = Number(process.env.PRISMA_POOL_TIMEOUT || 15);
      params.set("pool_timeout", String(Number.isFinite(poolTimeout) && poolTimeout >= 5 && poolTimeout <= 60 ? Math.floor(poolTimeout) : 15));
    }
    if (!params.has("statement_timeout")) {
      const stmtTimeout = Number(process.env.PRISMA_STATEMENT_TIMEOUT_MS || 15000);
      params.set(
        "statement_timeout",
        String(Number.isFinite(stmtTimeout) && stmtTimeout >= 1000 && stmtTimeout <= 60000 ? Math.floor(stmtTimeout) : 15000)
      );
    }
    if (!params.has("connect_timeout")) {
      params.set("connect_timeout", "10");
    }

    return parsed.toString();
  } catch {
    return trimmed;
  }
}

const effectiveDatabaseUrl = buildDatasourceUrlWithPoolDefaults(process.env.DATABASE_URL);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(effectiveDatabaseUrl ? { datasources: { db: { url: effectiveDatabaseUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}