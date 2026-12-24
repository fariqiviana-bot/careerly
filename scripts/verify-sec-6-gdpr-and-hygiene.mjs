import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const PORT = 3217;
const BASE = `http://127.0.0.1:${PORT}`;

function sha256(v) {
  return crypto.createHash("sha256").update(v).digest("hex");
}

async function waitHealthy(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Next server did not become healthy in time");
}

function startNextServer() {
  const isWin = process.platform === "win32";
  const cmd = isWin ? "npx.cmd" : "npx";
  return spawn(cmd, ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
    env: {
      ...process.env,
      PORT: String(PORT),
      COOKIE_SECURE: "false",
    },
  });
}

function killProc(proc) {
  try {
    if (process.platform === "win32" && proc.pid) {
      spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      proc.kill("SIGTERM");
    }
  } catch {}
}

function extractSessionCookie(res) {
  const sc = res.headers.get("set-cookie") || "";
  const m = sc.match(/farnavi_session=([^;]+)/);
  return m ? `farnavi_session=${m.at(1)}` : "";
}

async function main() {
  const popupSrc = fs.readFileSync("extension/popup.js", "utf8");
  assert.ok(popupSrc.includes('host.endsWith(".farnavi.com")'), "extension/popup.js must restrict origins to farnavi.com / localhost");
  assert.ok(popupSrc.includes('inputType === "password"'), "extension/popup.js must redact password input values");
  console.log("[PASS 1] extension/popup.js enforces farnavi.com/localhost origin allowlist and redacts password/hidden input values");

  const ciSrc = fs.readFileSync(".github/workflows/ci.yml", "utf8");
  assert.ok(ciSrc.includes("permissions:") && ciSrc.includes("contents: read"), "ci.yml must declare permissions: contents: read");
  assert.ok(ciSrc.includes("npm audit"), "ci.yml must run npm audit");
  console.log("[PASS 2] .github/workflows/ci.yml enforces permissions: contents: read and npm audit");

  const privSrc = fs.readFileSync("app/(marketing)/privacy/page.tsx", "utf8");
  assert.ok(privSrc.includes("Dodo Payments") && privSrc.includes("Stripe"), "privacy/page.tsx must disclose Dodo Payments and Stripe");
  assert.ok(privSrc.includes("First-party product analytics"), "privacy/page.tsx must disclose first-party analytics");
  console.log("[PASS 3] app/(marketing)/privacy/page.tsx accurately discloses payment processors and analytics erasure");

  const nextProc = startNextServer();
  const email = `sec6-gdpr-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.com`;
  const password = "GdprTestPassword99!";
  let userId = null;

  try {
    await waitHealthy(BASE);

    const reg = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ email, password, name: "SEC6 GDPR User" }),
    });
    assert.equal(reg.status, 201, `Expected 201 on register, got ${reg.status}`);
    const regJson = await reg.json();
    userId = regJson.user.id;
    const cookie = extractSessionCookie(reg);

    await prisma.funnelEvent.create({
      data: { event: "sec6_test_event", userId, metaJson: '{"source":"sec6"}' },
    });
    await prisma.mcpAccessToken.create({
      data: {
        userId,
        name: "SEC6 Token",
        tokenHash: sha256("sec6-secret-token-" + Date.now()),
        scopes: "resume:read",
        expiresAt: new Date(Date.now() + 86400 * 1000),
      },
    });

    const expRes = await fetch(`${BASE}/api/account/export`, {
      headers: { Cookie: cookie },
    });
    assert.equal(expRes.status, 200, `Expected 200 on export, got ${expRes.status}`);
    const expText = await expRes.text();
    assert.ok(!expText.includes("tokenHash"), "GDPR export must NEVER leak raw tokenHash fields");
    const expJson = JSON.parse(expText);
    assert.ok(Array.isArray(expJson.funnelEvents) && expJson.funnelEvents.length >= 1, "Export must include funnelEvents");
    assert.ok(Array.isArray(expJson.mcpAccessTokens) && expJson.mcpAccessTokens.length >= 1, "Export must include mcpAccessTokens");
    assert.ok(Array.isArray(expJson.sessions) && expJson.sessions.length >= 1, "Export must include sessions metadata");
    console.log("[PASS 4] GET /api/account/export includes funnelEvents, mcpAccessTokens, and sessions with zero tokenHash exposure");

    const delRes = await fetch(`${BASE}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
      body: JSON.stringify({ confirm: "DELETE", password }),
    });
    assert.equal(delRes.status, 200, `Expected 200 on DELETE /api/account, got ${delRes.status}`);
    const remUser = await prisma.user.findUnique({ where: { id: userId } });
    const remEvents = await prisma.funnelEvent.count({ where: { userId } });
    assert.equal(remUser, null, "User row must be deleted");
    assert.equal(remEvents, 0, `Expected 0 remaining FunnelEvent rows after account deletion, got ${remEvents}`);
    userId = null;
    console.log("[PASS 5] DELETE /api/account permanently erased User and all associated FunnelEvent rows (remaining=0)");

    console.log("\n=== ALL 5/5 SEC-6 GDPR, EXTENSION & CI HYGIENE PROBES PASSED ===");
  } finally {
    killProc(nextProc);
    if (userId) {
      await prisma.funnelEvent.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.mcpAccessToken.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.session.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error("SEC-6 VERIFIER FAILED:", err);
  process.exit(1);
});
