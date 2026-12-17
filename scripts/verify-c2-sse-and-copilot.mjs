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
    `${basePath}.json`,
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
                const tok = globalThis.__c2_p1_1_sessionToken;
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
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const raw = fs.readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: `export default ${raw};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const origFetch = globalThis.fetch;
const origApiKey = process.env.AI_API_KEY;
const origBaseUrl = process.env.AI_BASE_URL;
process.env.AI_API_KEY = "sk-c2-p1-1-verify-mock-key-1234567890";
process.env.AI_BASE_URL = "https://mock-ai.farnavi.local/v1";

const { NextRequest } = await import("next/server");
const { prisma } = await import("@/lib/server/prisma");
const { createSessionForUser } = await import("@/lib/server/auth");
const { countWords } = await import("@/lib/server/ai-guard");
const { verifyAndSanitizeAiText } = await import("@/lib/server/ai-fact-guard");

const { POST: tailorPost } = await import("@/app/api/ai/tailor/route");
const { POST: coverLetterPost } = await import("@/app/api/ai/cover-letter/route");
const { POST: chatPost } = await import("@/app/api/ai/chat/route");

let mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
globalThis.fetch = async (input, init) => mockFetchHandler(input, init);

function okChatStreamJson(payloadObj) {
  const jsonText = JSON.stringify(payloadObj);
  const mid = Math.floor(jsonText.length / 2);
  const chunk1 = `data: ${JSON.stringify({ choices: [{ delta: { content: jsonText.slice(0, mid) } }] })}\n\n`;
  const chunk2 = `data: ${JSON.stringify({ choices: [{ delta: { content: jsonText.slice(mid) } }] })}\n\n`;
  const doneChunk = "data: [DONE]\n\n";
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(chunk1));
      controller.enqueue(encoder.encode(chunk2));
      controller.enqueue(encoder.encode(doneChunk));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function makeReq(url, body, ipSuffix) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `198.51.100.${ipSuffix}`,
    },
    body: JSON.stringify(body),
  });
}

function extractSseEvent(rawSse, eventName) {
  const blocks = rawSse.split(/\r?\n\r?\n/);
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    const ev = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
    const dataLine = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
    if (ev === eventName && dataLine) {
      return JSON.parse(dataLine);
    }
  }
  return null;
}

async function getAiWordsUsed(userId) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { aiWordsUsed: true },
  });
  return u.aiWordsUsed;
}

const createdUserIds = [];

try {
  const futureDate = new Date(Date.now() + 60 * 24 * 3600 * 1000);
  const proEmail = `c2-p1-1-pro-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@farnavi.test`;
  const proUser = await prisma.user.create({
    data: {
      email: proEmail,
      name: "C2-P1-1 Pro Verify",
      plan: "pass_90d",
      proUntil: futureDate,
      entitlementExpiresAt: futureDate,
      aiWordsUsed: 0,
      aiQuotaResetAt: futureDate,
    },
  });
  createdUserIds.push(proUser.id);

  const proSession = await createSessionForUser(proUser.id);
  globalThis.__c2_p1_1_sessionToken = proSession.token;

  const sampleResume = {
    name: "Jordan Lee",
    role: "Senior Backend Engineer",
    summary: "Built TypeScript and PostgreSQL services, reducing query latency by 40%.",
    skills: ["TypeScript", "PostgreSQL", "Docker", "Node.js"],
    experience: [
      {
        id: "exp-1",
        role: "Backend Engineer",
        company: "Acme Corp",
        bullets: ["Optimized PostgreSQL checkout queries, reducing p95 latency by 40%."],
      },
    ],
  };

  // 1. /api/ai/tailor on upstream 503 -> smart-local, wordsUsed === 0, defensibilitySheet present, DB aiWordsUsed === 0
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const resTailor = await tailorPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/tailor",
      {
        content: sampleResume,
        jobTitle: "Staff Backend Engineer",
        company: "Stripe",
        jobDescription: "Seeking Staff Backend Engineer with TypeScript, PostgreSQL, and Kubernetes expertise.",
        level: "balanced",
      },
      11
    )
  );
  assert.equal(resTailor.status, 200);
  const rawTailor = await resTailor.text();
  const tailorResult = extractSseEvent(rawTailor, "result");
  const tailorDone = extractSseEvent(rawTailor, "done");
  assert.ok(tailorResult, "Expected result SSE event from /api/ai/tailor");
  assert.equal(tailorResult.mode, "smart-local");
  assert.ok(tailorResult.defensibilitySheet, "Expected defensibilitySheet in /api/ai/tailor fallback");
  assert.ok(tailorResult.factCheck, "Expected factCheck in /api/ai/tailor fallback");
  assert.ok(tailorDone && tailorDone.ok === true && tailorDone.wordsUsed === 0, `Expected done.wordsUsed === 0, got ${JSON.stringify(tailorDone)}`);
  assert.equal(await getAiWordsUsed(proUser.id), 0);
  console.log("[PASS] 1. /api/ai/tailor 503 fallback: mode=smart-local, done.wordsUsed=0, defensibilitySheet present, DB aiWordsUsed=0");

  // 2. /api/ai/cover-letter on upstream 503 -> smart-local, wordsUsed === 0, DB aiWordsUsed === 0
  const resCover = await coverLetterPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/cover-letter",
      {
        content: sampleResume,
        jobTitle: "Staff Backend Engineer",
        company: "Stripe",
        jobDescription: "Seeking Staff Backend Engineer with TypeScript and PostgreSQL.",
      },
      12
    )
  );
  assert.equal(resCover.status, 200);
  const rawCover = await resCover.text();
  const coverResult = extractSseEvent(rawCover, "result");
  const coverDone = extractSseEvent(rawCover, "done");
  assert.ok(coverResult, "Expected result SSE event from /api/ai/cover-letter");
  assert.equal(coverResult.mode, "smart-local");
  assert.ok(coverResult.factCheck, "Expected factCheck in /api/ai/cover-letter fallback");
  assert.ok(coverDone && coverDone.ok === true && coverDone.wordsUsed === 0, `Expected done.wordsUsed === 0, got ${JSON.stringify(coverDone)}`);
  assert.equal(await getAiWordsUsed(proUser.id), 0);
  console.log("[PASS] 2. /api/ai/cover-letter 503 fallback: mode=smart-local, done.wordsUsed=0, factCheck present, DB aiWordsUsed=0");

  // 3. /api/ai/chat on upstream 503 -> smart-local, wordsUsed === 0, factCheck present, 0 banned cliches in patches, DB aiWordsUsed === 0
  const resChat503 = await chatPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/chat",
      {
        message: "Please rewrite my professional summary",
        content: sampleResume,
        seriesId: "11",
      },
      13
    )
  );
  assert.equal(resChat503.status, 200);
  const rawChat503 = await resChat503.text();
  const chat503Result = extractSseEvent(rawChat503, "result");
  const chat503Done = extractSseEvent(rawChat503, "done");
  assert.ok(chat503Result, "Expected result SSE event from /api/ai/chat fallback");
  assert.equal(chat503Result.mode, "smart-local");
  assert.ok(chat503Result.factCheck, "Expected factCheck in /api/ai/chat fallback");
  assert.deepEqual(chat503Result.factCheck.clichesCleaned, []);
  assert.ok(Array.isArray(chat503Result.patches) && chat503Result.patches.length > 0, "Expected summary patch in /api/ai/chat fallback");
  for (const patch of chat503Result.patches) {
    if (typeof patch.value === "string") {
      assert.deepEqual(
        verifyAndSanitizeAiText(patch.value, "").clichesReplaced,
        [],
        `Banned cliche leaked in local chat patch: ${patch.value}`
      );
      assert.ok(!/results-oriented|proven record/i.test(patch.value), `Unexpected cliche in local patch: ${patch.value}`);
    }
  }
  assert.ok(chat503Done && chat503Done.ok === true && chat503Done.wordsUsed === 0, `Expected done.wordsUsed === 0, got ${JSON.stringify(chat503Done)}`);
  assert.equal(await getAiWordsUsed(proUser.id), 0);
  console.log("[PASS] 3. /api/ai/chat 503 fallback: mode=smart-local, done.wordsUsed=0, factCheck present, 0 cliches in patches, DB aiWordsUsed=0");

  // 4. /api/ai/chat on upstream 200 -> sanitizes Spearheaded & hallucinated 77%, preserves verified 40%, exact Pro aiWordsUsed delta
  mockFetchHandler = async () =>
    okChatStreamJson({
      reply: "Spearheaded backend optimization that boosted throughput by 77% while preserving your 40% latency cut.",
      patches: [
        {
          id: "patch-1",
          label: "Update Summary",
          target: "summary",
          value: "Spearheaded PostgreSQL scaling, lifting conversion by 77% and cutting query latency by 40%.",
        },
        {
          id: "patch-2",
          label: "Upgrade Bullet",
          target: "replace-bullet",
          expId: "exp-1",
          bulletIndex: 0,
          value: "Spearheaded checkout query refactoring, achieving 77% faster builds and 40% lower p95 latency.",
        },
      ],
    });

  const beforeWords = await getAiWordsUsed(proUser.id);
  const resChat200 = await chatPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/chat",
      {
        message: "Tighten my summary and first bullet",
        content: sampleResume,
        seriesId: "11",
      },
      14
    )
  );
  assert.equal(resChat200.status, 200);
  const rawChat200 = await resChat200.text();
  const chat200Result = extractSseEvent(rawChat200, "result");
  const chat200Done = extractSseEvent(rawChat200, "done");
  assert.ok(chat200Result, "Expected result SSE event from /api/ai/chat 200");
  assert.equal(chat200Result.mode, "ai");

  // Check sanitized reply
  assert.ok(chat200Result.reply.includes("Led"), `Expected Spearheaded -> Led in reply: ${chat200Result.reply}`);
  assert.ok(!/spearheaded/i.test(chat200Result.reply));
  assert.ok(chat200Result.reply.includes("[X%]"), `Expected 77% -> [X%] in reply: ${chat200Result.reply}`);
  assert.ok(!chat200Result.reply.includes("77%"));
  assert.ok(chat200Result.reply.includes("40%"), `Expected verified 40% preserved in reply: ${chat200Result.reply}`);

  // Check sanitized summary + replace-bullet patches
  assert.equal(chat200Result.patches.length, 2);
  for (const patch of chat200Result.patches) {
    assert.ok(patch.value.includes("Led"), `Expected Spearheaded -> Led in patch: ${patch.value}`);
    assert.ok(!/spearheaded/i.test(patch.value));
    assert.ok(patch.value.includes("[X%]"), `Expected 77% -> [X%] in patch: ${patch.value}`);
    assert.ok(!patch.value.includes("77%"));
    assert.ok(patch.value.includes("40%"), `Expected verified 40% preserved in patch: ${patch.value}`);
  }

  // Check factCheck metadata & exact Pro word delta
  assert.ok(chat200Result.factCheck, "Expected factCheck in /api/ai/chat 200");
  assert.ok(
    chat200Result.factCheck.unverifiedMetricsQuarantined.includes("77%"),
    `Expected 77% in unverifiedMetricsQuarantined: ${JSON.stringify(chat200Result.factCheck)}`
  );
  assert.ok(chat200Result.factCheck.clichesCleaned.length >= 1);

  const expectedDelta = Math.max(1, countWords(chat200Result.reply));
  assert.ok(chat200Done && chat200Done.ok === true && chat200Done.wordsUsed === expectedDelta);
  const afterWords = await getAiWordsUsed(proUser.id);
  assert.equal(afterWords - beforeWords, expectedDelta, `Expected exact Pro delta=${expectedDelta}, got ${afterWords - beforeWords}`);
  console.log(`[PASS] 4. /api/ai/chat 200 AI: sanitized Spearheaded->Led & 77%->[X%], preserved 40%, exact Pro aiWordsUsed delta=${expectedDelta}`);

  console.log("ALL C2-P1-1 SSE ZERO-CHARGE & COPILOT FACT-GUARD CHECKS PASSED.");
} finally {
  globalThis.fetch = origFetch;
  globalThis.__c2_p1_1_sessionToken = undefined;
  if (origApiKey === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = origApiKey;
  if (origBaseUrl === undefined) delete process.env.AI_BASE_URL;
  else process.env.AI_BASE_URL = origBaseUrl;

  if (createdUserIds.length > 0) {
    await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();
}