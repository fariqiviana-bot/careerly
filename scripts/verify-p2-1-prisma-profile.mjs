import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveLocalFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return pathToFileURL(c).href;
    }
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/headers") {
      return { url: "farnavi-mock:next-headers", shortCircuit: true };
    }
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const target = resolveLocalFile(path.join(rootDir, specifier.slice(2)));
      if (target) return { url: target, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveLocalFile(path.resolve(parentDir, specifier));
      if (target) return { url: target, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "farnavi-mock:next-headers") {
      return {
        format: "module",
        source: `
          export async function cookies() {
            return {
              get(name) {
                const tok = globalThis.__p2_1_sessionToken;
                return name === "farnavi_session" && tok ? { name, value: tok } : undefined;
              },
            };
          }
          export async function headers() {
            return new Headers();
          }
        `,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { NextRequest } = await import("next/server");
const { buildDatasourceUrlWithPoolDefaults, prisma } = await import("@/lib/server/prisma");
const { createSessionForUser } = await import("@/lib/server/auth");
const { POST: masterProfilePost } = await import("@/app/api/master-profile/route");

// 1. SQLite serialization/timeout & PostgreSQL pool/statement_timeout defaults
assert.equal(
  buildDatasourceUrlWithPoolDefaults("file:./dev.db"),
  "file:./dev.db?connection_limit=1&socket_timeout=15"
);
assert.equal(
  buildDatasourceUrlWithPoolDefaults("file:./ci-test.db?connection_limit=2"),
  "file:./ci-test.db?connection_limit=2&socket_timeout=15"
);
const pgOut = new URL(buildDatasourceUrlWithPoolDefaults("postgresql://user:pass@db.example.com:5432/farnavi?sslmode=require"));
assert.equal(pgOut.searchParams.get("connection_limit"), "10");
assert.equal(pgOut.searchParams.get("pool_timeout"), "15");
assert.equal(pgOut.searchParams.get("statement_timeout"), "15000");
assert.equal(pgOut.searchParams.get("connect_timeout"), "10");
assert.equal(pgOut.searchParams.get("sslmode"), "require");

const pgCustom = new URL(
  buildDatasourceUrlWithPoolDefaults("postgresql://user:pass@db.example.com:5432/farnavi?connection_limit=25&statement_timeout=30000")
);
assert.equal(pgCustom.searchParams.get("connection_limit"), "25");
assert.equal(pgCustom.searchParams.get("statement_timeout"), "30000");
console.log("[PASS] 1. PostgreSQL pool & statement_timeout URL builder passed");

// 2. Atomic MasterProfile contact sync across multiple documents
const runId = `p2_1_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
let testUserId = null;

try {
  const user = await prisma.user.create({
    data: {
      email: `${runId}@verify.farnavi.local`,
      name: "Sync Tester",
      plan: "free",
    },
  });
  testUserId = user.id;
  const session = await createSessionForUser(user.id);
  globalThis.__p2_1_sessionToken = session.token;

  const doc1 = await prisma.document.create({
    data: {
      userId: user.id,
      id: `${runId}_doc1`,
      title: "Resume A",
      type: "resume",
      seriesId: "11",
      contentJson: JSON.stringify({ name: "Old Name", email: "old@example.com", skills: ["TypeScript"] }),
    },
  });
  const doc2 = await prisma.document.create({
    data: {
      userId: user.id,
      id: `${runId}_doc2`,
      title: "Resume B",
      type: "resume",
      seriesId: "12",
      contentJson: JSON.stringify({ name: "Old Name", phone: "000", skills: ["PostgreSQL"] }),
    },
  });

  const badRes = await masterProfilePost(
    new NextRequest("http://localhost:3000/api/master-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync-contact-to-all", contact: { name: "x".repeat(300) } }),
    })
  );
  assert.equal(badRes.status, 400);

  const okRes = await masterProfilePost(
    new NextRequest("http://localhost:3000/api/master-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "sync-contact-to-all",
        contact: { name: "New Atomic Name", email: "atomic@farnavi.com", phone: "555-0199" },
      }),
    })
  );
  assert.equal(okRes.status, 200);
  const okData = await okRes.json();
  assert.equal(okData.ok, true);
  assert.equal(okData.updatedCount, 2);

  const refreshed1 = await prisma.document.findUnique({ where: { id: doc1.id } });
  const refreshed2 = await prisma.document.findUnique({ where: { id: doc2.id } });
  assert.equal(JSON.parse(refreshed1.contentJson).email, "atomic@farnavi.com");
  assert.equal(JSON.parse(refreshed2.contentJson).phone, "555-0199");
  console.log("[PASS] 2. Atomic MasterProfile contact sync updated all active documents & rejected oversized input");
  console.log("ALL P2-1 PRISMA POOL & MASTER PROFILE SYNC CHECKS PASSED.");
} finally {
  delete globalThis.__p2_1_sessionToken;
  if (testUserId) {
    await prisma.document.deleteMany({ where: { userId: testUserId } }).catch(() => {});
    await prisma.masterProfile.deleteMany({ where: { userId: testUserId } }).catch(() => {});
    await prisma.session.deleteMany({ where: { userId: testUserId } }).catch(() => {});
    await prisma.user.delete({ where: { id: testUserId } }).catch(() => {});
  }
  await prisma.$disconnect().catch(() => {});
}
