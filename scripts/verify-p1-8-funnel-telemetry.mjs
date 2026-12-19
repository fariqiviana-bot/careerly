import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Purity & Dual-Schema + PG16 Migration Verification
const funnelSrc = read("lib/telemetry/funnel.ts");
assert.ok(
  !/from\s+["'](node:|@prisma|prisma|react|next\/|@\/lib\/server)/.test(funnelSrc),
  "lib/telemetry/funnel.ts must remain pure (zero node:*, Prisma, React, Next, or server imports)"
);
for (const rel of [
  "prisma/schema.prisma",
  "prisma/schema.postgresql.prisma",
]) {
  assert.ok(read(rel).includes("model FunnelEvent {"), `Missing model FunnelEvent in ${rel}`);
}
const migRel = "prisma/migrations/20261219000000_p1_8_funnel_telemetry/migration.sql";
const migSql = read(migRel);
assert.ok(migSql.includes('CREATE TABLE "FunnelEvent"'), `Missing CREATE TABLE in ${migRel}`);
assert.ok(migSql.includes("FunnelEvent_event_createdAt_idx"), `Missing event index in ${migRel}`);
assert.ok(migSql.includes("FunnelEvent_userId_createdAt_idx"), `Missing userId index in ${migRel}`);
assert.ok(migSql.includes("FunnelEvent_anonId_createdAt_idx"), `Missing anonId index in ${migRel}`);
console.log("[PASS] 1. lib/telemetry/funnel.ts is pure; FunnelEvent present in schema.prisma, schema.postgresql.prisma, and PG16 migration.sql");

// 2. Negative/Edge-Case Unit Test 1: PII Stripping & Zero-Division KPI Math
const {
  FUNNEL_EVENTS,
  isValidFunnelEvent,
  sanitizeAnonId,
  sanitizeFunnelMeta,
  computeMonth1Kpis,
} = await import("../lib/telemetry/funnel.ts");

assert.equal(FUNNEL_EVENTS.length, 9, "Expected 9 allowlisted funnel events");
assert.equal(isValidFunnelEvent("xray_run"), true);
assert.equal(isValidFunnelEvent("arbitrary_xss_event"), false);
assert.equal(sanitizeAnonId("test-anon-1"), "test-anon-1");
assert.equal(sanitizeAnonId("leak@test.com"), undefined);
assert.equal(sanitizeAnonId("a".repeat(65)), undefined);

const stripped = sanitizeFunnelMeta({
  email: "leak@test.com",
  resumeText: "SSN 123",
  phone: "555",
  name: "Jane Doe",
  password: "secret",
  token: "tok_123",
  ip: "203.0.113.1",
  nested: { ok: true },
  source: "x".repeat(65),
  format: "pdf",
  sku: "pass_30d",
});
assert.deepEqual(stripped, { format: "pdf", sku: "pass_30d" }, `PII/oversized meta leaked: ${JSON.stringify(stripped)}`);

const emptyKpis = computeMonth1Kpis([]);
for (const key of ["xrayToSignupRate", "ttfvUnder10MinRate", "passActivationRate", "billingComplaintRate"]) {
  assert.equal(emptyKpis[key], 0, `Expected empty ${key} === 0, got ${emptyKpis[key]}`);
  assert.ok(Number.isFinite(emptyKpis[key]), `Non-finite ${key} on empty input`);
}

const t0 = Date.parse("2026-12-19T12:00:00.000Z");
const at = (sec) => new Date(t0 + sec * 1000).toISOString();
const synthetic = [
  // 4 xray_run
  { event: "xray_run", anonId: "a1", createdAt: at(0) },
  { event: "xray_run", anonId: "a2", createdAt: at(1) },
  { event: "xray_run", anonId: "a3", createdAt: at(2) },
  { event: "xray_run", anonId: "a4", createdAt: at(3) },
  // 5 signup_completed (2 attributed to xray -> 2/4 = 0.5)
  { event: "signup_completed", userId: "u1", anonId: "a1", createdAt: at(10) },
  { event: "signup_completed", userId: "u2", metaJson: JSON.stringify({ fromXray: true }), createdAt: at(10) },
  { event: "signup_completed", userId: "u3", createdAt: at(10) },
  { event: "signup_completed", userId: "u4", createdAt: at(10) },
  { event: "signup_completed", userId: "u5", createdAt: at(10) },
  // Exports: u1 at +120s (<=600), u2 at +600s (<=600 boundary), u3 at +601s (>600) -> 2/5 = 0.4
  { event: "export_completed", userId: "u1", createdAt: at(130) },
  { event: "export_completed", userId: "u2", createdAt: at(610) },
  { event: "export_completed", userId: "u3", createdAt: at(611) },
  // 5 pass_checkout_started, 4 pass_activated -> 4/5 = 0.8
  { event: "pass_checkout_started", userId: "u1", createdAt: at(200) },
  { event: "pass_checkout_started", userId: "u2", createdAt: at(200) },
  { event: "pass_checkout_started", userId: "u3", createdAt: at(200) },
  { event: "pass_checkout_started", userId: "u4", createdAt: at(200) },
  { event: "pass_checkout_started", userId: "u5", createdAt: at(200) },
  { event: "pass_activated", userId: "u1", createdAt: at(250) },
  { event: "pass_activated", userId: "u2", createdAt: at(250) },
  { event: "pass_activated", userId: "u3", createdAt: at(250) },
  { event: "pass_activated", userId: "u4", createdAt: at(250) },
  // 1 billing_complaint -> 1/4 = 0.25
  { event: "billing_complaint", userId: "u4", createdAt: at(300) },
];
const kpis = computeMonth1Kpis(synthetic);
assert.equal(kpis.xrayToSignupRate, 0.5, `xrayToSignupRate mismatch: ${kpis.xrayToSignupRate}`);
assert.equal(kpis.ttfvUnder10MinRate, 0.4, `ttfvUnder10MinRate mismatch: ${kpis.ttfvUnder10MinRate}`);
assert.equal(kpis.passActivationRate, 0.8, `passActivationRate mismatch: ${kpis.passActivationRate}`);
assert.equal(kpis.billingComplaintRate, 0.25, `billingComplaintRate mismatch: ${kpis.billingComplaintRate}`);
console.log(
  `[PASS] 2. Unit Test 1 passed: PII stripped strictly to {format:"pdf",sku:"pass_30d"}, empty KPIs=0 (no NaN/Infinity), synthetic rates xray=${kpis.xrayToSignupRate}, ttfv=${kpis.ttfvUnder10MinRate}, pass=${kpis.passActivationRate}, complaint=${kpis.billingComplaintRate}`
);

// 3. Live API Checks (--live)
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
  const adminSecret = (process.env.ADMIN_API_SECRET || process.env.CRON_SECRET || "").trim();
  assert.ok(adminSecret.length > 0, "ADMIN_API_SECRET or CRON_SECRET must be set for --live");

  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const ts = Date.now();
  const testAnonId = `test-anon-${ts}`;
  const testEmail = `p18_funnel_${ts}@farnavi.test`;
  const testPassword = "StrongPassword123!";
  let createdUserId = null;

  try {
    // 3a. Negative/Edge-Case Live Test 2: Auth & Validation Hardening
    const noAuth = await fetch(`${baseUrl}/api/admin/kpi-summary`);
    assert.equal(noAuth.status, 401, `Expected 401 without Authorization, got ${noAuth.status}`);

    const badAuth = await fetch(`${baseUrl}/api/admin/kpi-summary`, {
      headers: { Authorization: "Bearer wrong_secret_token_value" },
    });
    assert.equal(badAuth.status, 401, `Expected 401 with wrong Bearer token, got ${badAuth.status}`);

    const badEvent = await fetch(`${baseUrl}/api/telemetry/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "not_a_real_event" }),
    });
    assert.equal(badEvent.status, 400, `Expected 400 for invalid event, got ${badEvent.status}`);

    const piiEvent = await fetch(`${baseUrl}/api/telemetry/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "try_opened",
        anonId: testAnonId,
        userId: "spoofed_client_user_id",
        meta: { source: "hero", email: "must_strip@test.com", resumeText: "secret_resume_body" },
      }),
    });
    assert.equal(piiEvent.status, 202, `Expected 202 for valid try_opened, got ${piiEvent.status}`);

    const persisted = await prisma.funnelEvent.findFirst({
      where: { anonId: testAnonId, event: "try_opened" },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(persisted, "Expected try_opened row persisted in FunnelEvent");
    assert.equal(persisted.userId, null, `Client-supplied userId must be ignored, got ${persisted.userId}`);
    assert.ok(!persisted.metaJson.includes("must_strip@test.com"), `PII email leaked into metaJson: ${persisted.metaJson}`);
    assert.ok(!persisted.metaJson.includes("secret_resume_body"), `PII resumeText leaked into metaJson: ${persisted.metaJson}`);
    assert.deepEqual(JSON.parse(persisted.metaJson), { source: "hero" });
    console.log(
      `[PASS] 3. Live Test 2 (Auth & Validation): noAuth=401, badAuth=401, badEvent=400, try_opened=202, userId=null, metaJson=${persisted.metaJson}`
    );

    // 4. Live End-to-End Funnel Probe: register -> export/txt -> admin KPI summary -> cleanup
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Funnel Tester", email: testEmail, password: testPassword }),
    });
    assert.equal(regRes.status, 201, `Register failed: ${regRes.status}`);
    const regBody = await regRes.json();
    createdUserId = regBody?.user?.id || null;
    assert.ok(createdUserId, "Expected user.id from register response");

    const setCookies = typeof regRes.headers.getSetCookie === "function"
      ? regRes.headers.getSetCookie()
      : [regRes.headers.get("set-cookie")].filter(Boolean);
    const cookieHeader = setCookies.map((c) => c.split(";")[0]).join("; ");
    assert.ok(cookieHeader.length > 0, "Expected session cookie from register response");

    const expRes = await fetch(`${baseUrl}/api/export/txt`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ content: { name: "Funnel Tester", role: "Engineer" }, seriesId: "11" }),
    });
    assert.equal(expRes.status, 200, `TXT export failed: ${expRes.status}`);

    const kpiRes = await fetch(`${baseUrl}/api/admin/kpi-summary?days=30`, {
      headers: { Authorization: `Bearer ${adminSecret}` },
    });
    assert.equal(kpiRes.status, 200, `KPI summary failed: ${kpiRes.status}`);
    const kpiBody = await kpiRes.json();
    assert.equal(kpiBody.windowDays, 30);
    assert.ok(kpiBody.stageCounts.signup_completed >= 1, `Expected signup_completed >= 1, got ${JSON.stringify(kpiBody.stageCounts)}`);
    assert.ok(kpiBody.stageCounts.export_completed >= 1, `Expected export_completed >= 1, got ${JSON.stringify(kpiBody.stageCounts)}`);
    assert.ok(kpiBody.ttfvUnder10MinRate > 0, `Expected ttfvUnder10MinRate > 0, got ${kpiBody.ttfvUnder10MinRate}`);
    console.log(
      `[PASS] 4. Live E2E Funnel Probe: signup_completed=${kpiBody.stageCounts.signup_completed}, export_completed=${kpiBody.stageCounts.export_completed}, ttfvUnder10MinRate=${kpiBody.ttfvUnder10MinRate}, windowDays=${kpiBody.windowDays}`
    );

    // Cleanup via account DELETE + direct DB cleanup for synthetic FunnelEvent rows
    await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ password: testPassword, confirm: "DELETE" }),
    }).catch(() => {});
  } finally {
    await prisma.funnelEvent.deleteMany({
      where: {
        OR: [
          { anonId: testAnonId },
          ...(createdUserId ? [{ userId: createdUserId }] : []),
        ],
      },
    }).catch(() => {});
    if (createdUserId) {
      await prisma.user.deleteMany({ where: { id: createdUserId } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
  }
}

console.log("ALL P1-8 FUNNEL TELEMETRY CHECKS PASSED.");
