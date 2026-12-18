import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Browser-safe shared types (zero server/Node/Prisma imports)
const typesSrc = read("lib/ai/defensibility-types.ts");
assert.ok(!/from\s+["'](?:node:|@prisma|@\/lib\/server\/)/.test(typesSrc), "lib/ai/defensibility-types.ts must remain browser-safe");
for (const sym of [
  "DefensibilityProposalInput",
  "DefendChangeItem",
  "TransferableBridgeItem",
  "GapHonestyScriptItem",
  "InterviewDefensibilitySheet",
  "AggregatedFactCheck",
]) {
  assert.ok(typesSrc.includes(`export interface ${sym}`), `Missing interface ${sym} in lib/ai/defensibility-types.ts`);
}
console.log("[PASS] 1. lib/ai/defensibility-types.ts is 100% browser-safe with all 6 shared interfaces");

// 2. Client API wiring in lib/api/ai-client.ts
const aiClientSrc = read("lib/api/ai-client.ts");
assert.ok(aiClientSrc.includes("export async function apiBuildDefensibilitySheet"), "Missing apiBuildDefensibilitySheet export");
assert.ok(aiClientSrc.includes('fetch("/api/ai/defensibility"'), "apiBuildDefensibilitySheet must call /api/ai/defensibility");
assert.ok(aiClientSrc.includes('credentials: "include"'), "apiBuildDefensibilitySheet must pass credentials: include");
assert.ok(aiClientSrc.includes("defensibilitySheet?: InterviewDefensibilitySheet"), "apiTailorResume must expose typed defensibilitySheet");
assert.ok(aiClientSrc.includes("factCheck?: AggregatedFactCheck"), "apiTailorResume must expose typed factCheck");
assert.ok(aiClientSrc.includes("sanitizeDefensibilitySheet"), "apiTailorResume must safely normalize partial/malformed defensibilitySheet");
console.log("[PASS] 2. lib/api/ai-client.ts exposes typed defensibilitySheet, factCheck, normalizers, and apiBuildDefensibilitySheet");

// 3. UI Component hygiene & testids
const cardSrc = read("components/studio/interview-defensibility-card.tsx");
assert.ok(!cardSrc.includes("dangerouslySetInnerHTML"), "interview-defensibility-card.tsx must NEVER use dangerouslySetInnerHTML");
assert.ok(!/(from-purple|to-cyan|bg-gradient|purple-|cyan-)/i.test(cardSrc), "interview-defensibility-card.tsx must have zero purple/cyan gradients");
assert.ok(!/from\s+["']@\/lib\/server\//.test(cardSrc), "interview-defensibility-card.tsx must not import @/lib/server/*");
for (const tid of [
  "interview-defensibility-card",
  "fact-guard-badge",
  "defensibility-refresh-btn",
  "defensibility-copy-btn",
  "defensibility-refresh-error",
]) {
  assert.ok(cardSrc.includes(`data-testid="${tid}"`), `Missing data-testid="${tid}" in interview-defensibility-card.tsx`);
}
console.log("[PASS] 3. interview-defensibility-card.tsx verified: XSS-safe plain text, zero gradients, all data-testids present");

// 4. Both active Tailor panels wire InterviewDefensibilityCard & apiBuildDefensibilitySheet
const analyzerTailorSrc = read("components/studio/analyzer-tailor-panel.tsx");
const editorTailorSrc = read("components/editor/check-tailor-panels.tsx");
for (const [label, src] of [
  ["components/studio/analyzer-tailor-panel.tsx", analyzerTailorSrc],
  ["components/editor/check-tailor-panels.tsx", editorTailorSrc],
]) {
  assert.ok(src.includes("InterviewDefensibilityCard"), `${label} must wire <InterviewDefensibilityCard />`);
  assert.ok(src.includes("apiBuildDefensibilitySheet"), `${label} must wire apiBuildDefensibilitySheet`);
  assert.ok(!src.includes("dangerouslySetInnerHTML"), `${label} must not use dangerouslySetInnerHTML`);
}
console.log("[PASS] 4. Both analyzer-tailor-panel.tsx and check-tailor-panels.tsx wire <InterviewDefensibilityCard /> and refresh API");

// 5. .gitignore covers SQLite WAL sidecars
const gitignoreSrc = read(".gitignore");
assert.ok(gitignoreSrc.includes("prisma/*.db-shm"), ".gitignore must ignore prisma/*.db-shm");
assert.ok(gitignoreSrc.includes("prisma/*.db-wal"), ".gitignore must ignore prisma/*.db-wal");
console.log("[PASS] 5. .gitignore ignores prisma/*.db-shm and prisma/*.db-wal");

// 6. Optional --live API & SSE Verification against built production server
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

  const extractCookies = (res) => {
    const raw = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
    return raw.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
  };

  // 6a. Unauthenticated POST /api/ai/defensibility -> 401
  const unauthRes = await fetch(`${baseUrl}/api/ai/defensibility`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ proposals: [] }),
  });
  assert.equal(unauthRes.status, 401, `Unauthenticated POST /api/ai/defensibility expected 401, got ${unauthRes.status}`);
  console.log("[PASS] 6a. Unauthenticated POST /api/ai/defensibility rejected with HTTP 401");

  // Register disposable test user
  const testEmail = `p12-def-${Date.now()}@farnavi.test`;
  const testPass = "StrongPassword123!";
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Defensibility Tester", email: testEmail, password: testPass }),
  });
  assert.ok(regRes.status === 200 || regRes.status === 201, `Test user registration failed: ${regRes.status}`);
  const cookieHeader = extractCookies(regRes);
  assert.ok(cookieHeader.includes("farnavi_session="), "Registration did not issue farnavi_session cookie");

  try {
    // 6b. Authenticated invalid Zod payloads -> 400 with issues
    const badTypeRes = await fetch(`${baseUrl}/api/ai/defensibility`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ proposals: "bad" }),
    });
    assert.equal(badTypeRes.status, 400, `Malformed proposals expected 400, got ${badTypeRes.status}`);
    const badTypeData = await badTypeRes.json();
    assert.ok(badTypeData.issues, "Malformed proposals 400 must include Zod issues");

    const tooManyProposals = Array.from({ length: 21 }, (_, idx) => ({
      id: `p_${idx}`,
      sourceItemId: "summary",
      target: "summary",
      label: `Edit ${idx}`,
      before: "Built backend APIs.",
      after: "Built TypeScript backend APIs.",
    }));
    const tooManyRes = await fetch(`${baseUrl}/api/ai/defensibility`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ proposals: tooManyProposals }),
    });
    assert.equal(tooManyRes.status, 400, `>20 proposals expected 400, got ${tooManyRes.status}`);
    const tooManyData = await tooManyRes.json();
    assert.ok(tooManyData.issues, ">20 proposals 400 must include Zod issues");
    console.log("[PASS] 6b. Authenticated invalid Zod payloads (proposals:'bad' and 21 proposals) rejected with HTTP 400 + Zod issues");

    // 6c. Valid payload with XSS string + [X%] placeholder -> 200 with structured defensibilitySheet
    const validRes = await fetch(`${baseUrl}/api/ai/defensibility`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        jobTitle: "Senior Backend Engineer",
        company: "Northstar",
        proposals: [
          {
            id: "prop_1",
            sourceItemId: "exp_1",
            target: "bullet",
            label: "Experience Bullet #1",
            before: "Maintained billing webhooks and <script>window.__xss=1</script> parsers.",
            after: "Engineered TypeScript billing webhooks cutting retry failures by [X%] across <script>window.__xss=1</script> queues.",
          },
        ],
        transferableSkills: [
          {
            jdRequirement: "Distributed Queue Reliability",
            sourceItemId: "exp_1",
            sourceEvidence: "Maintained billing webhooks and retry workers",
            transferRationale: "Direct experience handling idempotent async retries",
            suggestedRewrite: "Designed idempotent webhook retry handling across async workers.",
          },
        ],
        criticalGaps: [
          {
            keyword: "Kubernetes",
            reason: "Not present in your source resume.",
            category: "hard_skill",
          },
        ],
      }),
    });
    assert.equal(validRes.status, 200, `Valid POST /api/ai/defensibility expected 200, got ${validRes.status}`);
    const validData = await validRes.json();
    assert.equal(validData.ok, true);
    const sheet = validData.defensibilitySheet;
    assert.ok(sheet && Array.isArray(sheet.defendChanges) && sheet.defendChanges.length === 1);
    assert.deepEqual(sheet.defendChanges[0].placeholdersToFill, ["[X%]"]);
    assert.equal(sheet.summary.metricsToVerifyCount, 1);
    assert.equal(sheet.transferableBridges.length, 1);
    assert.equal(sheet.gapHonestyScripts.length, 1);
    assert.ok(sheet.defendChanges[0].after.includes("<script>window.__xss=1</script>"));
    console.log("[PASS] 6c. Valid POST /api/ai/defensibility returned 200 with placeholdersToFill=['[X%]'], transferableBridges, and gapHonestyScripts");

    // 6d. Authenticated POST /api/ai/tailor returns BOTH factCheck and defensibilitySheet
    // Start 7-day trial on disposable user if Tailor requires active trial/Pro
    await fetch(`${baseUrl}/api/billing/trial/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({}),
    }).catch(() => {});

    const tailorRes = await fetch(`${baseUrl}/api/ai/tailor`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        seriesId: "11",
        jobTitle: "Senior Full-Stack Engineer",
        company: "Northstar",
        jobDescription:
          "Seeking a Senior Full-Stack Engineer skilled in TypeScript, React, Next.js, PostgreSQL, Docker, and Kubernetes to build reliable billing systems.",
        level: "balanced",
        content: {
          name: "Maya Lindholm",
          role: "Software Engineer",
          email: "maya@example.com",
          summary: "Full-stack engineer building TypeScript, React, and PostgreSQL web applications.",
          skills: ["TypeScript", "React", "PostgreSQL", "Node.js"],
          experience: [
            {
              id: "exp_1",
              role: "Software Engineer",
              company: "Acme",
              period: "2022 - Present",
              bullets: [
                "Built TypeScript and PostgreSQL billing webhook handlers processing 50,000 monthly invoices.",
                "Migrated frontend routes to Next.js App Router, reducing TTFB by 35%.",
              ],
            },
          ],
        },
      }),
    });
    assert.equal(tailorRes.status, 200, `POST /api/ai/tailor expected 200, got ${tailorRes.status}`);
    const ct = (tailorRes.headers.get("content-type") || "").toLowerCase();
    let tailorPayload = null;
    if (ct.includes("text/event-stream")) {
      const sseText = await tailorRes.text();
      for (const block of sseText.split(/\r?\n\r?\n/)) {
        const lines = block.split(/\r?\n/);
        let ev = "";
        const dataLines = [];
        for (const l of lines) {
          if (l.startsWith("event:")) ev = l.slice(6).trim();
          else if (l.startsWith("data:")) dataLines.push(l.slice(5).trim());
        }
        if (ev === "result" && dataLines.length > 0) {
          tailorPayload = JSON.parse(dataLines.join("\n"));
        }
      }
    } else {
      tailorPayload = await tailorRes.json();
    }
    assert.ok(tailorPayload, "POST /api/ai/tailor did not emit a result payload");
    assert.ok(tailorPayload.factCheck && Array.isArray(tailorPayload.factCheck.unverifiedMetricsQuarantined), "Tailor result missing factCheck");
    assert.ok(
      tailorPayload.defensibilitySheet && Array.isArray(tailorPayload.defensibilitySheet.defendChanges),
      "Tailor result missing defensibilitySheet"
    );
    console.log(
      `[PASS] 6d. Live POST /api/ai/tailor (${tailorPayload.mode}) returned BOTH factCheck and defensibilitySheet (changes=${tailorPayload.defensibilitySheet.summary.totalChanges}, gaps=${tailorPayload.defensibilitySheet.summary.gapCount})`
    );
  } finally {
    const delRes = await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ confirm: "DELETE", password: testPass }),
    });
    assert.ok(delRes.status === 200 || delRes.status === 204, `Account cleanup failed: ${delRes.status}`);
    console.log("[PASS] 6e. Disposable P1-2 test user cleaned up cleanly");
  }
}

console.log("ALL P1-2 INTERVIEW DEFENSIBILITY UI & API CHECKS PASSED.");
process.exit(0);