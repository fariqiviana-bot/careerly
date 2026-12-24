import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function waitHealthy(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Next server at ${url} did not become healthy in time`);
}

function startNextServer(port, trustProxy) {
  const isWin = process.platform === "win32";
  const cmd = isWin ? "npx.cmd" : "npx";
  return spawn(cmd, ["next", "start", "-p", String(port), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
    env: {
      ...process.env,
      PORT: String(port),
      TRUST_PROXY: trustProxy ? "true" : "false",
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
  const emailA = `sec5-cap-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.com`;
  const emailB = `sec5-lock-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.com`;
  const password = "StrongPassword123!";
  let userIdA = null;
  let userIdB = null;

  const procNoTrust = startNextServer(3215, false);
  const BASE1 = "http://127.0.0.1:3215";

  try {
    await waitHealthy(BASE1);

    // PROBE 1: middleware.ts rejects cross-origin + spoofed X-Forwarded-Host when TRUST_PROXY=false
    const rSpoof = await fetch(`${BASE1}/api/auth/logout`, {
      method: "POST",
      headers: {
        Origin: "https://evil.example.com",
        "X-Forwarded-Host": "evil.example.com",
      },
    });
    assert.equal(rSpoof.status, 403, `Expected 403 for spoofed X-Forwarded-Host, got ${rSpoof.status}`);
    console.log("[PASS 1] middleware.ts rejected cross-origin POST with spoofed X-Forwarded-Host (403) when TRUST_PROXY=false");

    const regA = await fetch(`${BASE1}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE1 },
      body: JSON.stringify({ email: emailA, password, name: "SEC5 Cap User" }),
    });
    assert.equal(regA.status, 201, `Expected 201 on register, got ${regA.status}`);
    const regAJson = await regA.json();
    userIdA = regAJson.user.id;
    const firstCookie = extractSessionCookie(regA);
    assert.ok(firstCookie, "Register must set farnavi_session cookie");

    // PROBE 2: 12 additional logins -> active Session rows capped at 10, oldest evicted, newest valid
    let latestCookie = firstCookie;
    for (let i = 0; i < 12; i++) {
      const lr = await fetch(`${BASE1}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: BASE1 },
        body: JSON.stringify({ email: emailA, password }),
      });
      assert.equal(lr.status, 200, `Login #${i + 1} failed with ${lr.status}`);
      latestCookie = extractSessionCookie(lr);
    }

    const activeCount = await prisma.session.count({ where: { userId: userIdA } });
    assert.equal(activeCount, 10, `Expected active sessions capped at 10, got ${activeCount}`);

    const meOld = await fetch(`${BASE1}/api/auth/me`, { headers: { Cookie: firstCookie } });
    const meOldJson = await meOld.json();
    assert.equal(meOldJson.authenticated, false, "Oldest evicted session must no longer authenticate");

    const meNew = await fetch(`${BASE1}/api/auth/me`, { headers: { Cookie: latestCookie } });
    const meNewJson = await meNew.json();
    assert.equal(meNewJson.authenticated, true, "Newest session must remain authenticated");
    console.log("[PASS 2] Active sessions capped at 10 per user (oldest evicted, newest authenticated)");

    const regB = await fetch(`${BASE1}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE1 },
      body: JSON.stringify({ email: emailB, password, name: "SEC5 Lock User" }),
    });
    assert.equal(regB.status, 201);
    userIdB = (await regB.json()).user.id;
  } finally {
    killProc(procNoTrust);
  }

  // PROBE 3: Distributed-IP brute-force against single account triggers 429 after 20 failures across distinct IPs
  const procTrust = startNextServer(3216, true);
  const BASE2 = "http://127.0.0.1:3216";
  try {
    await waitHealthy(BASE2);

    for (let i = 1; i <= 20; i++) {
      const fakeIp = `203.0.113.${i}`;
      const r = await fetch(`${BASE2}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE2,
          "X-Forwarded-For": fakeIp,
        },
        body: JSON.stringify({ email: emailB, password: "WrongPassword999!" }),
      });
      assert.equal(r.status, 401, `Attempt ${i} from ${fakeIp} expected 401, got ${r.status}`);
    }

    const rLocked = await fetch(`${BASE2}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE2,
        "X-Forwarded-For": "203.0.113.200",
      },
      body: JSON.stringify({ email: emailB, password }),
    });
    assert.equal(rLocked.status, 429, `Expected account-level 429 on 21st IP, got ${rLocked.status}`);
    console.log("[PASS 3] Distributed-IP brute-force across 20 distinct IPs triggered account-level 429 lockout on 21st IP");

    // PROBE 4: Unrelated account A still logs in cleanly from a fresh IP
    const rOk = await fetch(`${BASE2}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE2,
        "X-Forwarded-For": "203.0.113.201",
      },
      body: JSON.stringify({ email: emailA, password }),
    });
    assert.equal(rOk.status, 200, `Unrelated account login expected 200, got ${rOk.status}`);
    console.log("[PASS 4] Unrelated account login unaffected (HTTP 200)");

    console.log("\n=== ALL 4/4 SEC-5 AUTH & MIDDLEWARE PROBES PASSED ===");
  } finally {
    killProc(procTrust);
    for (const uid of [userIdA, userIdB].filter(Boolean)) {
      await prisma.session.deleteMany({ where: { userId: uid } }).catch(() => {});
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error("SEC-5 VERIFIER FAILED:", err);
  process.exit(1);
});
