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
                const tok = globalThis.__p0_4_sessionToken;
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
process.env.AI_API_KEY = "sk-p0-4-verify-mock-key-1234567890";
process.env.AI_BASE_URL = "https://mock-ai.farnavi.local/v1";

const { NextRequest } = await import("next/server");
const { prisma } = await import("@/lib/server/prisma");
const { createSessionForUser } = await import("@/lib/server/auth");
const { countWords } = await import("@/lib/server/ai-guard");
const { collectValidSourceItemIds } = await import("@/lib/server/semantic-matcher");

const { POST: translatePost } = await import("@/app/api/ai/translate/route");
const { POST: bulletPost } = await import("@/app/api/ai/bullet/route");
const { POST: summaryPost } = await import("@/app/api/ai/summary/route");
const { POST: semanticPost } = await import("@/app/api/ai/semantic-match/route");

const runTag = `p0_4_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
const freeEmail = `${runTag}_free@verify.farnavi.local`;
const proEmail = `${runTag}_pro@verify.farnavi.local`;

let mockFetchHandler = async () => new Response("Mock not configured", { status: 503 });
globalThis.fetch = async (input, init) => mockFetchHandler(input, init);

function okChatJson(payloadObj) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(payloadObj) } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

function makeReq(url, body, ipSuffix, signal) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `198.51.100.${ipSuffix}`,
    },
    body: JSON.stringify(body),
    signal,
  });
}

async function getUserCounters(userId) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      aiWordsUsed: true,
      freeAiRewritesUsed: true,
      freeSemanticAuditsUsed: true,
    },
  });
}

const createdUserIds = [];

try {
  const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const freeUser = await prisma.user.create({
    data: {
      email: freeEmail,
      name: "P0-4 Free Verify",
      plan: "free",
      aiWordsUsed: 0,
      freeAiRewritesUsed: 0,
      freeSemanticAuditsUsed: 0,
    },
  });
  createdUserIds.push(freeUser.id);

  const proUser = await prisma.user.create({
    data: {
      email: proEmail,
      name: "P0-4 Pro Verify",
      plan: "pass_90d",
      proUntil: futureDate,
      entitlementExpiresAt: futureDate,
      aiWordsUsed: 0,
      aiQuotaResetAt: futureDate,
    },
  });
  createdUserIds.push(proUser.id);

  const freeSession = await createSessionForUser(freeUser.id);
  const proSession = await createSessionForUser(proUser.id);

  const sampleResume = {
    role: "Senior Backend Engineer",
    summary: "Built scalable Node APIs for high-traffic products.",
    skills: ["TypeScript", "PostgreSQL"],
    technicalSkills: ["Prisma", "Docker"],
    experience: [
      {
        id: "exp-1",
        role: "Backend Engineer",
        company: "Acme Corp",
        overview: "Owned billing services",
        bullets: ["Reduced checkout latency by 35% across core services."],
      },
    ],
    education: [{ id: "edu-1", degree: "B.S. Computer Science" }],
  };

  // --- TEST 1: Pro /api/ai/translate SUCCESS -> strictly actualWords (no double charge) ---
  globalThis.__p0_4_sessionToken = proSession.token;
  const translatedPayload = {
    role: "Ingenieur Backend Senior",
    summary: "Conception d API Node haute disponibilite.",
    skills: ["TypeScript", "PostgreSQL"],
    technicalSkills: ["Prisma", "Docker"],
    experience: [
      {
        id: "exp-1",
        role: "Ingenieur Backend",
        overview: "Responsable facturation",
        bullets: ["Reduit la latence de paiement de 35%."],
      },
    ],
    education: [{ id: "edu-1", degree: "Licence Informatique" }],
  };
  const expectedTranslateWords = countWords([
    translatedPayload.role,
    translatedPayload.summary,
    ...translatedPayload.skills,
    ...translatedPayload.technicalSkills,
    translatedPayload.experience[0].role,
    translatedPayload.experience[0].overview,
    ...translatedPayload.experience[0].bullets,
    translatedPayload.education[0].degree,
  ].join(" "));

  mockFetchHandler = async () => okChatJson(translatedPayload);
  const beforeT1 = await getUserCounters(proUser.id);
  const resT1 = await translatePost(
    makeReq("http://127.0.0.1:3000/api/ai/translate", { content: sampleResume, targetLanguage: "French" }, 11)
  );
  assert.equal(resT1.status, 200);
  const jsonT1 = await resT1.json();
  assert.equal(jsonT1.mode, "ai");
  const afterT1 = await getUserCounters(proUser.id);
  const deltaT1 = afterT1.aiWordsUsed - beforeT1.aiWordsUsed;
  assert.equal(deltaT1, expectedTranslateWords, `Expected exact ${expectedTranslateWords} words, got ${deltaT1}`);
  assert.notEqual(deltaT1, 250 + countWords(translatedPayload.summary) + 120);
  console.log(`[PASS] 1. Pro /api/ai/translate success: net aiWordsUsed delta=${deltaT1} (exact actualWords, no double-charge)`);

  // --- TEST 2: Pro /api/ai/translate UPSTREAM 503 FALLBACK -> strictly 0 words ---
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const beforeT2 = await getUserCounters(proUser.id);
  const resT2 = await translatePost(
    makeReq("http://127.0.0.1:3000/api/ai/translate", { content: sampleResume, targetLanguage: "German" }, 12)
  );
  assert.equal(resT2.status, 200);
  const jsonT2 = await resT2.json();
  assert.equal(jsonT2.mode, "fallback-dictionary");
  const afterT2 = await getUserCounters(proUser.id);
  assert.equal(afterT2.aiWordsUsed - beforeT2.aiWordsUsed, 0);
  console.log("[PASS] 2. Pro /api/ai/translate upstream 503 fallback: net aiWordsUsed delta=0");

  // --- TEST 3: Free /api/ai/bullet 503 fallback -> refunded (delta=0); success -> delta=1 ---
  globalThis.__p0_4_sessionToken = freeSession.token;
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const beforeB503 = await getUserCounters(freeUser.id);
  const resB503 = await bulletPost(
    makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", keyword: "TypeScript", count: 2 }, 21)
  );
  assert.equal(resB503.status, 200);
  const jsonB503 = await resB503.json();
  assert.equal(jsonB503.mode, "smart-local");
  assert.equal(jsonB503.creditRefunded, true);
  const afterB503 = await getUserCounters(freeUser.id);
  assert.equal(afterB503.freeAiRewritesUsed - beforeB503.freeAiRewritesUsed, 0);

  mockFetchHandler = async () =>
    okChatJson({ bullets: ["Architected TypeScript billing pipelines reducing API errors by 42%."] });
  const resBOk = await bulletPost(
    makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", keyword: "TypeScript", count: 1 }, 22)
  );
  assert.equal(resBOk.status, 200);
  const jsonBOk = await resBOk.json();
  assert.equal(jsonBOk.mode, "ai");
  const afterBOk = await getUserCounters(freeUser.id);
  assert.equal(afterBOk.freeAiRewritesUsed - afterB503.freeAiRewritesUsed, 1);

  // Also check Pro /api/ai/bullet exact reconciliation + 0 on 503
  globalThis.__p0_4_sessionToken = proSession.token;
  const beforeProB = await getUserCounters(proUser.id);
  const resProBOk = await bulletPost(
    makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", keyword: "TypeScript", count: 1 }, 23)
  );
  assert.equal(resProBOk.status, 200);
  const afterProBOk = await getUserCounters(proUser.id);
  const expectedBulletWords = countWords("Architected TypeScript billing pipelines reducing API errors by 42%.");
  assert.equal(afterProBOk.aiWordsUsed - beforeProB.aiWordsUsed, expectedBulletWords);

  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const resProB503 = await bulletPost(
    makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", keyword: "TypeScript", count: 1 }, 24)
  );
  assert.equal(resProB503.status, 200);
  const afterProB503 = await getUserCounters(proUser.id);
  assert.equal(afterProB503.aiWordsUsed - afterProBOk.aiWordsUsed, 0);
  console.log(`[PASS] 3. /api/ai/bullet: Free 503 refunded (delta=0), Free AI success (delta=1), Pro AI exact (${expectedBulletWords}w) & 503 (0w)`);

  // --- TEST 4: Free /api/ai/summary 503 fallback -> refunded (delta=0); success -> delta=1 ---
  globalThis.__p0_4_sessionToken = freeSession.token;
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const beforeS503 = await getUserCounters(freeUser.id);
  const resS503 = await summaryPost(
    makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume, targetRole: "Staff Engineer" }, 31)
  );
  assert.equal(resS503.status, 200);
  const jsonS503 = await resS503.json();
  assert.equal(jsonS503.mode, "smart-local");
  assert.equal(jsonS503.creditRefunded, true);
  const afterS503 = await getUserCounters(freeUser.id);
  assert.equal(afterS503.freeAiRewritesUsed - beforeS503.freeAiRewritesUsed, 0);

  const mockSummaries = [
    { id: "impact", label: "Impact", text: "Backend engineer scaling distributed APIs across high-throughput teams." },
  ];
  mockFetchHandler = async () => okChatJson({ variants: mockSummaries });
  const resSOk = await summaryPost(
    makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume, targetRole: "Staff Engineer" }, 32)
  );
  assert.equal(resSOk.status, 200);
  const jsonSOk = await resSOk.json();
  assert.equal(jsonSOk.mode, "ai");
  const afterSOk = await getUserCounters(freeUser.id);
  assert.equal(afterSOk.freeAiRewritesUsed - afterS503.freeAiRewritesUsed, 1);

  // Also check Pro /api/ai/summary exact reconciliation + 0 on 503
  globalThis.__p0_4_sessionToken = proSession.token;
  const beforeProS = await getUserCounters(proUser.id);
  const resProSOk = await summaryPost(
    makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume, targetRole: "Staff Engineer" }, 33)
  );
  assert.equal(resProSOk.status, 200);
  const afterProSOk = await getUserCounters(proUser.id);
  const expectedSummaryWords = countWords(`${mockSummaries[0].label} ${mockSummaries[0].text}`);
  assert.equal(afterProSOk.aiWordsUsed - beforeProS.aiWordsUsed, expectedSummaryWords);

  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const resProS503 = await summaryPost(
    makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume, targetRole: "Staff Engineer" }, 34)
  );
  assert.equal(resProS503.status, 200);
  const afterProS503 = await getUserCounters(proUser.id);
  assert.equal(afterProS503.aiWordsUsed - afterProSOk.aiWordsUsed, 0);
  console.log(`[PASS] 4. /api/ai/summary: Free 503 refunded (delta=0), Free AI success (delta=1), Pro AI exact (${expectedSummaryWords}w) & 503 (0w)`);

  // --- TEST 5: Free /api/ai/bullet manual abort -> 499 & credit NOT refunded (anti-abuse preserved) ---
  globalThis.__p0_4_sessionToken = freeSession.token;
  const ac = new AbortController();
  mockFetchHandler = async (_input, init) => {
    ac.abort();
    const err = new Error("The operation was aborted");
    err.name = "AbortError";
    if (init?.signal?.aborted) throw err;
    throw err;
  };
  const beforeAbort = await getUserCounters(freeUser.id);
  const resAbort = await bulletPost(
    makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", count: 1 }, 41, ac.signal)
  );
  assert.equal(resAbort.status, 499);
  const afterAbort = await getUserCounters(freeUser.id);
  assert.equal(afterAbort.freeAiRewritesUsed - beforeAbort.freeAiRewritesUsed, 1);
  console.log("[PASS] 5. Free /api/ai/bullet manual abort: returned 499 and kept freeAiRewritesUsed +1 (anti-abuse preserved)");

  // --- TEST 6: /api/ai/semantic-match 503 fallback -> Free refunded (delta=0), Pro delta=0; Pro AI success exact ---
  const jdBody = {
    content: sampleResume,
    jobTitle: "Senior Backend Engineer",
    company: "Stripe",
    jobDescription: "Seeking a Senior Backend Engineer experienced with TypeScript, PostgreSQL, Prisma, Docker, and billing infrastructure.",
  };

  // 6a. Free 503 fallback -> refunded
  globalThis.__p0_4_sessionToken = freeSession.token;
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });
  const beforeSemFree = await getUserCounters(freeUser.id);
  const resSemFree503 = await semanticPost(
    makeReq("http://127.0.0.1:3000/api/ai/semantic-match", jdBody, 51)
  );
  assert.equal(resSemFree503.status, 200);
  const jsonSemFree503 = await resSemFree503.json();
  assert.equal(jsonSemFree503.mode, "smart-local");
  assert.equal(jsonSemFree503.creditRefunded, true);
  const afterSemFree503 = await getUserCounters(freeUser.id);
  assert.equal(afterSemFree503.freeSemanticAuditsUsed - beforeSemFree.freeSemanticAuditsUsed, 0);

  // 6b. Pro 503 fallback -> 0 words
  globalThis.__p0_4_sessionToken = proSession.token;
  const beforeSemPro = await getUserCounters(proUser.id);
  const resSemPro503 = await semanticPost(
    makeReq("http://127.0.0.1:3000/api/ai/semantic-match", jdBody, 52)
  );
  assert.equal(resSemPro503.status, 200);
  const jsonSemPro503 = await resSemPro503.json();
  assert.equal(jsonSemPro503.mode, "smart-local");
  const afterSemPro503 = await getUserCounters(proUser.id);
  assert.equal(afterSemPro503.aiWordsUsed - beforeSemPro.aiWordsUsed, 0);

  // 6c. Pro AI valid schema success -> exact actualWords
  const validSourceId = Array.from(collectValidSourceItemIds(sampleResume))[0];
  const validSemPayload = {
    directMatches: [{ jdKeyword: "TypeScript", matchedTerm: "TypeScript", matchType: "exact" }],
    transferableSkills: [
      {
        jdRequirement: "Billing infrastructure",
        sourceItemId: validSourceId,
        sourceEvidence: "Owned billing services",
        transferRationale: "Direct experience running production billing flows.",
        suggestedRewrite: "Engineered resilient billing services cutting latency by 35%.",
      },
    ],
    criticalGaps: [
      { keyword: "Kubernetes", reason: "Not mentioned in current resume.", category: "hard_skill" },
    ],
  };
  mockFetchHandler = async () => okChatJson(validSemPayload);
  const resSemProOk = await semanticPost(
    makeReq("http://127.0.0.1:3000/api/ai/semantic-match", jdBody, 53)
  );
  assert.equal(resSemProOk.status, 200);
  const jsonSemProOk = await resSemProOk.json();
  assert.equal(jsonSemProOk.mode, "ai");
  const expectedSemWords = countWords([
    `${validSemPayload.transferableSkills[0].transferRationale} ${validSemPayload.transferableSkills[0].suggestedRewrite}`,
    validSemPayload.criticalGaps[0].reason,
  ].join(" "));
  const afterSemProOk = await getUserCounters(proUser.id);
  assert.equal(afterSemProOk.aiWordsUsed - afterSemPro503.aiWordsUsed, expectedSemWords);
  console.log(`[PASS] 6. /api/ai/semantic-match: Free 503 refunded (delta=0), Pro 503 (0w), Pro AI exact (${expectedSemWords}w)`);

  console.log("ALL P0-4 REAL-PRISMA AI QUOTA VERIFICATION CHECKS PASSED.");
} finally {
  globalThis.fetch = origFetch;
  globalThis.__p0_4_sessionToken = undefined;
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
