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
                const tok = globalThis.__p1_1_sessionToken;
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
process.env.AI_API_KEY = "sk-p1-1-verify-mock-key-1234567890";
process.env.AI_BASE_URL = "https://mock-ai.farnavi.local/v1";

const { NextRequest } = await import("next/server");
const { prisma } = await import("@/lib/server/prisma");
const { createSessionForUser } = await import("@/lib/server/auth");
const { countWords } = await import("@/lib/server/ai-guard");
const {
  BANNED_AI_CLICHES_RULE,
  extractNumericFactTokens,
  verifyAndSanitizeAiText,
} = await import("@/lib/server/ai-fact-guard");

const { POST: bulletPost } = await import("@/app/api/ai/bullet/route");
const { POST: summaryPost } = await import("@/app/api/ai/summary/route");
const { POST: tailorPost } = await import("@/app/api/ai/tailor/route");
const { POST: coverLetterPost } = await import("@/app/api/ai/cover-letter/route");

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

function makeReq(url, body, ipSuffix) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `203.0.113.${ipSuffix}`,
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

async function getUserCounters(userId) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { aiWordsUsed: true, freeAiRewritesUsed: true },
  });
}

// =========================================================================
// UNIT CHECKS 1-4: Deterministic Fact Guard & 2026 Cliche Stripper
// =========================================================================

assert.ok(BANNED_AI_CLICHES_RULE.includes("spearheaded"));

// 1. Verified metrics in sourceContext preserved verbatim
const verifiedSource = "Managed 5 engineers in 2024, cut latency by 40%, and saved $2M in infrastructure spend.";
const verifiedTokens = extractNumericFactTokens(verifiedSource);
assert.ok(verifiedTokens.has("40%"));
assert.ok(verifiedTokens.has("$2m"));
assert.ok(verifiedTokens.has("5"));
assert.ok(verifiedTokens.has("2024"));

const r1 = verifyAndSanitizeAiText(
  "Led 5 engineers in 2024, cutting API latency by 40% and saving $2M ($2,000,000) annually.",
  verifiedSource
);
assert.equal(r1.hadHallucinatedMetrics, false);
assert.deepEqual(r1.unverifiedMetricsFound, []);
assert.ok(r1.text.includes("5 engineers"));
assert.ok(r1.text.includes("2024"));
assert.ok(r1.text.includes("40%"));
assert.ok(r1.text.includes("$2M"));
assert.ok(r1.text.includes("$2,000,000"));
console.log("[PASS] 1. Verified metrics (40%, $2M, 5 engineers, 2024) preserved verbatim (hadHallucinatedMetrics=false)");

// 2. Hallucinated metrics NOT in sourceContext quarantined
const sparseSource = "Backend engineer building TypeScript and PostgreSQL services.";
const r2 = verifyAndSanitizeAiText(
  "Grew revenue by 63% ($450k) with 14 engineers and achieved 3x throughput.",
  sparseSource
);
assert.equal(r2.hadHallucinatedMetrics, true);
assert.ok(r2.text.includes("[X%]"));
assert.ok(r2.text.includes("[$X]"));
assert.ok(r2.text.includes("[N] engineers"));
assert.ok(r2.text.includes("[Nx]"));
assert.ok(!r2.text.includes("63%"));
assert.ok(!r2.text.includes("$450k"));
assert.ok(!r2.text.includes("14 engineers"));
assert.ok(!r2.text.includes("3x"));
assert.equal(r2.unverifiedMetricsFound.length, 4);
console.log("[PASS] 2. Hallucinated metrics (63%, $450k, 14 engineers, 3x) quarantined to [X%], [$X], [N] engineers, [Nx]");

// 3. Existing placeholders and tech tokens preserved intact
const techSource = "Designed B2B APIs on EC2 and S3 using HTTP/2 under SOC 2 controls.";
const techText =
  "Designed B2B APIs on EC2 and S3 over HTTP/2 with SOC 2 controls, cutting latency by [X%] across [N] teams and saving [$Xk].";
const r3 = verifyAndSanitizeAiText(techText, techSource);
assert.equal(r3.hadHallucinatedMetrics, false);
for (const keep of ["B2B", "EC2", "S3", "HTTP/2", "SOC 2", "[X%]", "[N]", "[$Xk]"]) {
  assert.ok(r3.text.includes(keep), `Expected token ${keep} to remain intact in: ${r3.text}`);
}
console.log("[PASS] 3. Existing placeholders ([X%], [N], [$Xk]) and tech tokens (EC2, S3, B2B, SOC 2, HTTP/2) preserved");

// 4. 2026 AI-slop cliches replaced with proper capitalization and spacing
const clicheInput =
  "Spearheaded cloud migration by leveraging Redis. Proven track record of results-focused delivery in fast-paced environments. Delved into a tapestry of services.";
const r4 = verifyAndSanitizeAiText(clicheInput, "Redis cloud migration");
assert.ok(r4.text.startsWith("Led cloud migration by using Redis."));
assert.ok(r4.text.includes("Experience focused delivery in high-velocity teams."));
assert.ok(r4.text.includes("Analyzed a range of services."));
assert.ok(!/\s{2,}/.test(r4.text), `Unexpected double space in: ${r4.text}`);
assert.ok(r4.clichesReplaced.length >= 7);
console.log(`[PASS] 4. 2026 AI-slop cliches stripped with proper case & spacing (${r4.clichesReplaced.length} replaced)`);

// =========================================================================
// ROUTE-LEVEL INTEGRATION CHECKS 5-7 (Real Prisma SQLite + Mock Fetch)
// =========================================================================

const runTag = `p1_1_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
const freeEmail = `${runTag}_free@verify.farnavi.local`;
const proEmail = `${runTag}_pro@verify.farnavi.local`;
const createdUserIds = [];

try {
  const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const freeUser = await prisma.user.create({
    data: {
      email: freeEmail,
      name: "P1-1 Free Verify",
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
      name: "P1-1 Pro Verify",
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
    name: "Alex Rivera",
    role: "Senior Backend Engineer",
    summary: "Built PostgreSQL and TypeScript services, cutting query latency by 40%.",
    skills: ["TypeScript", "PostgreSQL", "Docker"],
    experience: [
      {
        id: "exp-1",
        role: "Backend Engineer",
        company: "Acme Corp",
        bullets: ["Optimized checkout queries, reducing p95 latency by 40% across core APIs."],
      },
    ],
  };

  // 5a. Pro /api/ai/bullet 200 with hallucinated metrics + cliches -> sanitized + factCheck + exact Pro words
  globalThis.__p1_1_sessionToken = proSession.token;
  mockFetchHandler = async () =>
    okChatJson({
      bullets: [
        "Spearheaded PostgreSQL tuning by leveraging caching, cutting latency by 40%, lifting conversion by 85%, and saving $300k across 12 engineers.",
      ],
    });
  const beforeProBullet = await getUserCounters(proUser.id);
  const resProBullet = await bulletPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/bullet",
      {
        role: "Backend Engineer",
        company: "Acme Corp",
        existingBullet: "Optimized PostgreSQL queries cutting latency by 40%.",
        keyword: "PostgreSQL",
        count: 1,
      },
      11
    )
  );
  assert.equal(resProBullet.status, 200);
  const jsonProBullet = await resProBullet.json();
  assert.equal(jsonProBullet.mode, "ai");
  const outBullet = jsonProBullet.bullets[0];
  assert.ok(outBullet.startsWith("Led PostgreSQL tuning by using caching"));
  assert.ok(outBullet.includes("40%"), "Verified 40% must be preserved");
  assert.ok(outBullet.includes("[X%]"), "Hallucinated 85% must be quarantined");
  assert.ok(outBullet.includes("[$X]"), "Hallucinated $300k must be quarantined");
  assert.ok(outBullet.includes("[N] engineers"), "Hallucinated 12 engineers must be quarantined");
  assert.ok(!outBullet.includes("85%") && !outBullet.includes("$300k") && !outBullet.includes("12 engineers"));
  assert.equal(jsonProBullet.factCheck.unverifiedMetricsQuarantined.length, 3);
  assert.ok(jsonProBullet.factCheck.clichesCleaned.length >= 2);
  const afterProBullet = await getUserCounters(proUser.id);
  assert.equal(afterProBullet.aiWordsUsed - beforeProBullet.aiWordsUsed, countWords(outBullet));

  // 5b. Pro /api/ai/summary 200 with hallucinated metrics + cliches -> sanitized + factCheck + exact Pro words
  mockFetchHandler = async () =>
    okChatJson({
      variants: [
        {
          id: "impact",
          label: "Impact",
          text: "Results-focused engineer with proven track record of 3x throughput and 10+ years delivering 40% faster queries.",
        },
      ],
    });
  const beforeProSummary = await getUserCounters(proUser.id);
  const resProSummary = await summaryPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/summary",
      { content: sampleResume, targetRole: "Staff Backend Engineer" },
      12
    )
  );
  assert.equal(resProSummary.status, 200);
  const jsonProSummary = await resProSummary.json();
  assert.equal(jsonProSummary.mode, "ai");
  const outSummary = jsonProSummary.variants[0].text;
  assert.ok(outSummary.includes("40%"), "Verified 40% must be preserved");
  assert.ok(outSummary.includes("[Nx]"), "Hallucinated 3x must be quarantined");
  assert.ok(outSummary.includes("[N] years"), "Hallucinated 10+ years must be quarantined");
  assert.ok(!/results-focused|proven track record/i.test(outSummary));
  assert.equal(jsonProSummary.factCheck.unverifiedMetricsQuarantined.length, 2);
  assert.ok(jsonProSummary.factCheck.clichesCleaned.length >= 2);
  const expectedSummaryWords = countWords(`${jsonProSummary.variants[0].label} ${outSummary}`);
  const afterProSummary = await getUserCounters(proUser.id);
  assert.equal(afterProSummary.aiWordsUsed - beforeProSummary.aiWordsUsed, expectedSummaryWords);
  console.log("[PASS] 5. Route-level /api/ai/bullet & /api/ai/summary 200: sanitized hallucinations & cliches, populated factCheck, exact Pro metering");

  // 6. Fallback 503 check for /api/ai/bullet & /api/ai/summary: zero banned cliches + Free refund + Pro 0w
  mockFetchHandler = async () => new Response("Service Unavailable", { status: 503 });

  globalThis.__p1_1_sessionToken = freeSession.token;
  const beforeFreeFb = await getUserCounters(freeUser.id);
  const resFreeBullet503 = await bulletPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/bullet",
      { role: "Backend Engineer", existingBullet: "Worked on billing APIs", keyword: "TypeScript", count: 3 },
      21
    )
  );
  assert.equal(resFreeBullet503.status, 200);
  const jsonFreeBullet503 = await resFreeBullet503.json();
  assert.equal(jsonFreeBullet503.mode, "smart-local");
  assert.equal(jsonFreeBullet503.creditRefunded, true);
  assert.deepEqual(jsonFreeBullet503.factCheck.clichesCleaned, []);
  for (const b of jsonFreeBullet503.bullets) {
    assert.deepEqual(verifyAndSanitizeAiText(b, "").clichesReplaced, [], `Cliche leaked in local bullet: ${b}`);
  }

  const resFreeSummary503 = await summaryPost(
    makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume, targetRole: "Staff Engineer" }, 22)
  );
  assert.equal(resFreeSummary503.status, 200);
  const jsonFreeSummary503 = await resFreeSummary503.json();
  assert.equal(jsonFreeSummary503.mode, "smart-local");
  assert.equal(jsonFreeSummary503.creditRefunded, true);
  assert.deepEqual(jsonFreeSummary503.factCheck.clichesCleaned, []);
  for (const v of jsonFreeSummary503.variants) {
    assert.deepEqual(verifyAndSanitizeAiText(v.text, "").clichesReplaced, [], `Cliche leaked in local summary: ${v.text}`);
  }
  const afterFreeFb = await getUserCounters(freeUser.id);
  assert.equal(afterFreeFb.freeAiRewritesUsed - beforeFreeFb.freeAiRewritesUsed, 0);

  globalThis.__p1_1_sessionToken = proSession.token;
  const beforeProFb = await getUserCounters(proUser.id);
  await bulletPost(makeReq("http://127.0.0.1:3000/api/ai/bullet", { role: "Engineer", count: 2 }, 23));
  await summaryPost(makeReq("http://127.0.0.1:3000/api/ai/summary", { content: sampleResume }, 24));
  const afterProFb = await getUserCounters(proUser.id);
  assert.equal(afterProFb.aiWordsUsed - beforeProFb.aiWordsUsed, 0);
  console.log("[PASS] 6. Fallback 503 on /api/ai/bullet & /api/ai/summary: 0 cliches in smart-local, Free refunded (delta=0), Pro 0 words");

  // 7. SSE routes (/api/ai/tailor & /api/ai/cover-letter) fallback cliche-free + candidate-only JD isolation
  const resTailor = await tailorPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/tailor",
      {
        content: { ...sampleResume, summary: "" },
        jobTitle: "Principal Engineer",
        company: "Stripe",
        jobDescription: "Requires 10+ years of experience managing $50M budgets with TypeScript and PostgreSQL.",
        level: "balanced",
      },
      31
    )
  );
  assert.equal(resTailor.status, 200);
  const tailorResult = extractSseEvent(await resTailor.text(), "result");
  assert.ok(tailorResult && tailorResult.factCheck, "Expected factCheck in tailor SSE result");
  assert.deepEqual(tailorResult.factCheck.clichesCleaned, []);
  for (const p of tailorResult.proposals) {
    assert.deepEqual(verifyAndSanitizeAiText(p.after, "").clichesReplaced, [], `Cliche leaked in tailor proposal: ${p.after}`);
  }

  const resCover = await coverLetterPost(
    makeReq(
      "http://127.0.0.1:3000/api/ai/cover-letter",
      {
        content: { ...sampleResume, experience: [] },
        jobTitle: "Principal Engineer",
        company: "Stripe",
        jobDescription: "Requires 10+ years of experience managing $50M budgets.",
      },
      32
    )
  );
  assert.equal(resCover.status, 200);
  const coverResult = extractSseEvent(await resCover.text(), "result");
  assert.ok(coverResult && coverResult.factCheck, "Expected factCheck in cover-letter SSE result");
  assert.deepEqual(coverResult.factCheck.clichesCleaned, []);
  const coverCombined = [
    coverResult.coverLetter.openingParagraph,
    coverResult.coverLetter.bodyParagraph,
    ...coverResult.coverLetter.bulletHighlights,
    coverResult.coverLetter.closingParagraph,
  ].join(" ");
  assert.deepEqual(verifyAndSanitizeAiText(coverCombined, "").clichesReplaced, []);

  // Candidate-only isolation proof: JD numbers (10+ years, $50M) not in candidate resume MUST be quarantined
  const jdLeakCheck = verifyAndSanitizeAiText(
    "Bring 10+ years of experience managing $50M budgets and cutting latency by 40%.",
    JSON.stringify(sampleResume)
  );
  assert.equal(jdLeakCheck.hadHallucinatedMetrics, true);
  assert.ok(jdLeakCheck.text.includes("[N] years"));
  assert.ok(jdLeakCheck.text.includes("[$X]"));
  assert.ok(jdLeakCheck.text.includes("40%"));
  console.log("[PASS] 7. SSE /api/ai/tailor & /api/ai/cover-letter emit factCheck with 0 fallback cliches; JD-only metrics quarantined");

  console.log("ALL P1-1 FACT GUARD & CLICHE STRIPPER VERIFICATION CHECKS PASSED.");
} finally {
  globalThis.fetch = origFetch;
  globalThis.__p1_1_sessionToken = undefined;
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
