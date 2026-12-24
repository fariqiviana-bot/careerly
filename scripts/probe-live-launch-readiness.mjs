#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const PORT = 3099;
const BASE = "http://127.0.0.1:" + PORT;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "farnavi-live-probe-"));
const dbFile = path.join(tmpDir, "probe.db");
const dbUrl = "file:" + dbFile.replace(/\\/g, "/");

const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(PORT),
  HOSTNAME: "127.0.0.1",
  DATABASE_URL: dbUrl,
  DIRECT_URL: dbUrl,
  APP_URL: BASE,
  NEXT_PUBLIC_APP_URL: BASE,
  ADMIN_API_SECRET: "probe_admin_secret_at_least_24_chars_long_1234",
  CRON_SECRET: "probe_cron_secret_distinct_24_chars_long_5678",
  ALLOW_DEMO_AUTH: "false",
  TRUST_PROXY: "true",
  TRUST_CLOUDFLARE: "false",
};

console.log("[PROBE] Preparing isolated SQLite DB:", dbFile);
execSync("npx prisma db push --skip-generate --accept-data-loss", { env, stdio: "pipe" });

console.log("[PROBE] Starting compiled production Next.js server on", BASE);
const nextBin = path.resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)], {
  env,
  stdio: ["ignore", "pipe", "pipe"],
});

let serverLogs = "";
server.stdout.on("data", (d) => { serverLogs += d.toString(); });
server.stderr.on("data", (d) => { serverLogs += d.toString(); });

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(BASE + "/api/health");
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Server failed to boot in time:\n" + serverLogs);
}

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie") || "";
  const m = setCookie.match(/farnavi_session=([^;]+)/);
  return { raw: setCookie, cookie: m ? "farnavi_session=" + m[1] : "" };
}

let passed = 0;
async function step(name, fn) {
  await fn();
  passed += 1;
  console.log("[PASS " + passed + "] " + name);
}

try {
  await waitForServer();

  await step("GET /api/health returns minimal {status,timestamp} and no x-powered-by", async () => {
    const r = await fetch(BASE + "/api/health");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-powered-by"), null, "x-powered-by must be absent");
    const j = await r.json();
    assert.equal(j.status, "ok");
    assert.equal(j.database, undefined, "unauth prod health must not leak DB details");
  });

  await step("GET /manifest.webmanifest (256x256) and /sitemap.xml (includes legal pages)", async () => {
    const mr = await fetch(BASE + "/manifest.webmanifest");
    assert.equal(mr.status, 200);
    const mj = await mr.json();
    assert.equal(mj.icons?.[0]?.sizes, "256x256");
    const sr = await fetch(BASE + "/sitemap.xml");
    assert.equal(sr.status, 200);
    const sx = await sr.text();
    for (const p of ["/privacy", "/terms", "/refund", "/extension", "/proof"]) {
      assert.ok(sx.includes(p), "sitemap.xml missing " + p);
    }
  });

  let sessionCookie = "";
  const email = "probe_" + Date.now() + "@example.com";
  await step("POST /api/auth/register rejects 6-char (400), accepts 8-char (201) with Secure cookie", async () => {
    const rBad = await fetch(BASE + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ name: "Test User", email, password: "short6" }),
    });
    assert.equal(rBad.status, 400);
    const rOk = await fetch(BASE + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ name: "Test User", email, password: "StrongPassword8!" }),
    });
    assert.equal(rOk.status, 201);
    const ck = extractCookie(rOk);
    assert.ok(ck.cookie, "Session cookie must be set");
    assert.ok(/;\s*Secure/i.test(ck.raw), "Prod cookie must include Secure even on loopback Host: " + ck.raw);
    sessionCookie = ck.cookie;
  });

  let firstDocId = "";
  const secretEmail = "hidden-contact-991@example.com";
  await step("Free tier: 1st resume succeeds, 2nd resume & duplicate hit 403 PAYWALL_LIMIT_REACHED", async () => {
    const r1 = await fetch(BASE + "/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie, Origin: BASE },
      body: JSON.stringify({ id: "probe-doc-1", type: "resume", title: "Resume 1", seriesId: "11", content: { name: "Test User", email: secretEmail, phone: "+1 555-0199" } }),
    });
    assert.ok(r1.status === 200 || r1.status === 201, "Expected 200/201, got " + r1.status);
    const j1 = await r1.json();
    firstDocId = j1.document?.id || j1.id;
    assert.ok(firstDocId);
    const r2 = await fetch(BASE + "/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie, Origin: BASE },
      body: JSON.stringify({ id: "probe-doc-2", type: "resume", title: "Resume 2", seriesId: "11", content: { name: "Test User" } }),
    });
    assert.equal(r2.status, 403);
    const j2 = await r2.json();
    assert.equal(j2.code, "PAYWALL_LIMIT_REACHED");
    const rDup = await fetch(BASE + "/api/documents/" + encodeURIComponent(firstDocId) + "/duplicate", {
      method: "POST",
      headers: { Cookie: sessionCookie, Origin: BASE },
    });
    assert.equal(rDup.status, 403);
    const jDup = await rDup.json();
    assert.equal(jDup.code, "PAYWALL_LIMIT_REACHED");
  });

  await step("Share link privacy default, DELETE -> real 404, no silent reactivate, token rotation", async () => {
    const rCreate = await fetch(BASE + "/api/documents/" + encodeURIComponent(firstDocId) + "/share", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie, Origin: BASE },
      body: JSON.stringify({}),
    });
    assert.equal(rCreate.status, 201);
    const s1 = (await rCreate.json()).share;
    assert.equal(s1.showContact, false, "Default showContact must be false");
    assert.equal(s1.active, true);
    const rLive = await fetch(BASE + "/s/" + encodeURIComponent(s1.token));
    assert.equal(rLive.status, 200);
    const liveHtml = await rLive.text();
    assert.ok(!liveHtml.includes(secretEmail), "Private contact email leaked into /s/:token HTML");
    const rDel = await fetch(BASE + "/api/documents/" + encodeURIComponent(firstDocId) + "/share", {
      method: "DELETE",
      headers: { Cookie: sessionCookie, Origin: BASE },
    });
    assert.equal(rDel.status, 200);
    const rRevoked = await fetch(BASE + "/s/" + encodeURIComponent(s1.token));
    assert.equal(rRevoked.status, 404, "Revoked share link must return HTTP 404, got " + rRevoked.status);
    const rToggle = await fetch(BASE + "/api/documents/" + encodeURIComponent(firstDocId) + "/share", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie, Origin: BASE },
      body: JSON.stringify({ showContact: true }),
    });
    const s2 = (await rToggle.json()).share;
    assert.equal(s2.active, false, "Toggling showContact must NOT silently reactivate a revoked link");
    const rReEnable = await fetch(BASE + "/api/documents/" + encodeURIComponent(firstDocId) + "/share", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie, Origin: BASE },
      body: JSON.stringify({ active: true }),
    });
    const s3 = (await rReEnable.json()).share;
    assert.equal(s3.active, true);
    assert.notEqual(s3.token, s1.token, "Re-enabling after revoke must rotate token");
  });

  await step("GET /s/nonexistent and /cv/nonexistent return real HTTP 404", async () => {
    const rS = await fetch(BASE + "/s/nonexistent-token-xyz-999");
    assert.equal(rS.status, 404);
    const rCv = await fetch(BASE + "/cv/nonexistent-slug-xyz-999");
    assert.equal(rCv.status, 404);
  });

  await step("Login rate-limit ignores forged cf-connecting-ip under TRUST_PROXY=true (hits 429)", async () => {
    let saw429 = false;
    for (let i = 1; i <= 35; i++) {
      const r = await fetch(BASE + "/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE,
          "cf-connecting-ip": "203.0.113." + i,
        },
        body: JSON.stringify({ email, password: "WrongPassword99!" }),
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.ok(saw429, "Forged cf-connecting-ip must NOT bypass login rate limit");
  });

  await step("OPTIONS /api/mcp blocks evil origin and allows chrome-extension://", async () => {
    const rEvil = await fetch(BASE + "/api/mcp", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(rEvil.headers.get("access-control-allow-origin"), null);
    const rShortExt = await fetch(BASE + "/api/mcp", {
      method: "OPTIONS",
      headers: { Origin: "chrome-extension://abcdefghijklmnop" },
    });
    assert.equal(rShortExt.headers.get("access-control-allow-origin"), null);
    const extOrigin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
    const rExt = await fetch(BASE + "/api/mcp", {
      method: "OPTIONS",
      headers: { Origin: extOrigin },
    });
    assert.equal(rExt.headers.get("access-control-allow-origin"), extOrigin);
  });

  await step("public/downloads/farnavi-extension.zip uses POSIX forward slashes only", async () => {
    const zipBuf = fs.readFileSync(path.resolve("public/downloads/farnavi-extension.zip"));
    const zip = await JSZip.loadAsync(zipBuf);
    const names = Object.keys(zip.files);
    assert.ok(names.length >= 10, "Expected >=10 entries, got " + names.length);
    const bad = names.filter((n) => n.includes("\\"));
    assert.deepEqual(bad, [], "Backslash paths found in zip: " + bad.join(", "));
  });

  console.log("\n=== ALL " + passed + "/9 LIVE ADVERSARIAL LAUNCH PROBES PASSED ===");
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
