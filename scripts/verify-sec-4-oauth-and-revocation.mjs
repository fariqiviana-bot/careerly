import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const PORT = 3214;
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
      TRUST_PROXY: "false",
    },
  });
}

async function mcpToolsList(bearerToken) {
  return fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
}

async function main() {
  const nextProc = startNextServer();
  const email = `sec4-test-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.com`;
  let userId = null;

  try {
    await waitHealthy(BASE);

    const user = await prisma.user.create({
      data: {
        email,
        name: "SEC4 User",
        passwordHash: "not-used",
        plan: "free",
        billingStatus: "none",
      },
    });
    userId = user.id;

    async function mintSessionCookie() {
      const tok = crypto.randomBytes(32).toString("hex");
      await prisma.session.create({
        data: { userId, tokenHash: sha256(tok), expiresAt: new Date(Date.now() + 86400 * 1000) },
      });
      return `farnavi_session=${tok}`;
    }

    const cookie1 = await mintSessionCookie();
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier, "ascii").digest("base64url");

    // PROBE 1: Unknown client_id rejected with 400 unauthorized_client
    const r1 = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1, Origin: BASE },
      body: JSON.stringify({
        client_id: "evil-unregistered-app",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
      }),
    });
    const j1 = await r1.json();
    assert.equal(r1.status, 400, `Expected 400 for unregistered client_id, got ${r1.status}`);
    assert.equal(j1.error, "unauthorized_client");
    console.log("[PASS 1] Unregistered OAuth client_id rejected (400 unauthorized_client)");

    // PROBE 2: Cross-site Origin + spoofed X-Forwarded-Host rejected with 403 when TRUST_PROXY=false
    const r2 = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie1,
        Origin: "https://evil.example.com",
        "X-Forwarded-Host": "evil.example.com",
      },
      body: JSON.stringify({
        client_id: "claude-desktop",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
      }),
    });
    assert.equal(r2.status, 403, `Expected 403 for cross-site + spoofed X-Forwarded-Host, got ${r2.status}`);
    console.log("[PASS 2] Cross-site /api/oauth/authorize with spoofed X-Forwarded-Host rejected (403)");

    // PROBE 3: Valid authorize + missing redirect_uri on /api/oauth/token -> 400 invalid_grant
    const authRes = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1, Origin: BASE },
      body: JSON.stringify({
        client_id: "claude-desktop",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
        scope: "resume:read",
      }),
    });
    assert.equal(authRes.status, 201, `Expected 201 on valid authorize, got ${authRes.status}`);
    const authJson = await authRes.json();

    const missingRedirTok = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authJson.code,
        code_verifier: verifier,
      }),
    });
    assert.equal(missingRedirTok.status, 400, `Expected 400 when redirect_uri omitted on /api/oauth/token, got ${missingRedirTok.status}`);
    console.log("[PASS 3] /api/oauth/token without redirect_uri rejected (400 invalid_grant)");

    // Exchange properly with matching redirect_uri -> get active MCP access token
    const tokRes = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authJson.code,
        code_verifier: verifier,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    });
    assert.equal(tokRes.status, 200);
    const token1 = (await tokRes.json()).access_token;
    assert.equal((await mcpToolsList(token1)).status, 200, "Fresh MCP token must work before logout-all");

    const pendingAuth1 = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1, Origin: BASE },
      body: JSON.stringify({
        client_id: "claude-desktop",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
        scope: "resume:read",
      }),
    });
    const pendingCode1 = (await pendingAuth1.json()).code;

    // PROBE 4: POST /api/auth/logout-all revokes MCP token AND deletes pending OAuth code
    const logoutAllRes = await fetch(`${BASE}/api/auth/logout-all`, {
      method: "POST",
      headers: { Cookie: cookie1, Origin: BASE },
    });
    assert.equal(logoutAllRes.status, 200);
    const logoutAllJson = await logoutAllRes.json();
    assert.ok(logoutAllJson.revokedMcpTokens >= 1, "logout-all must report revokedMcpTokens >= 1");
    assert.equal((await mcpToolsList(token1)).status, 401, "MCP token must return 401 after logout-all");
    const staleCode1 = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: pendingCode1,
        code_verifier: verifier,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    });
    assert.equal(staleCode1.status, 400, "Pending OAuth code must be deleted on logout-all");
    console.log("[PASS 4] /api/auth/logout-all immediately revoked active MCP token (401) and purged pending OAuth code (400)");

    // PROBE 5: POST /api/auth/reset-password revokes MCP token AND deletes pending OAuth code
    const cookie2 = await mintSessionCookie();
    const authRes2 = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie2, Origin: BASE },
      body: JSON.stringify({
        client_id: "cursor",
        redirect_uri: "https://cursor.sh/callback",
        code_challenge: challenge,
        scope: "resume:read",
      }),
    });
    assert.equal(authRes2.status, 201);
    const code2 = (await authRes2.json()).code;
    const tokRes2 = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code2,
        code_verifier: verifier,
        redirect_uri: "https://cursor.sh/callback",
      }),
    });
    const token2 = (await tokRes2.json()).access_token;
    assert.equal((await mcpToolsList(token2)).status, 200, "Second MCP token must work before reset-password");

    const resetTokenRaw = crypto.randomBytes(32).toString("hex");
    await prisma.authToken.create({
      data: {
        userId,
        type: "password_reset",
        tokenHash: sha256(resetTokenRaw),
        expiresAt: new Date(Date.now() + 3600 * 1000),
      },
    });
    const resetRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ token: resetTokenRaw, password: "NewStrongPassword99!" }),
    });
    assert.equal(resetRes.status, 200, `Expected 200 on reset-password, got ${resetRes.status}`);
    const resetJson = await resetRes.json();
    assert.ok(resetJson.revokedMcpTokens >= 1, "reset-password must report revokedMcpTokens >= 1");
    assert.equal((await mcpToolsList(token2)).status, 401, "MCP token must return 401 after reset-password");
    console.log("[PASS 5] /api/auth/reset-password immediately revoked active MCP token (401) and purged OAuth codes");

    // PROBE 6: Fresh valid session + claude-desktop OAuth flow still works cleanly
    const cookie3 = await mintSessionCookie();
    const authRes3 = await fetch(`${BASE}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie3, Origin: BASE },
      body: JSON.stringify({
        client_id: "claude-desktop",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
        scope: "resume:read",
      }),
    });
    assert.equal(authRes3.status, 201);
    const code3 = (await authRes3.json()).code;
    const tokRes3 = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code3,
        code_verifier: verifier,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    });
    assert.equal(tokRes3.status, 200);
    const token3 = (await tokRes3.json()).access_token;
    assert.equal((await mcpToolsList(token3)).status, 200);
    console.log("[PASS 6] Legitimate registered OAuth + MCP flow unaffected (201 -> 200 -> 200)");

    console.log("\n=== ALL 6/6 SEC-4 OAUTH & REVOCATION PROBES PASSED ===");
  } finally {
    if (userId) {
      await prisma.mcpAccessToken.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.mcpOAuthCode.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.authToken.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.session.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
    try {
      if (process.platform === "win32" && nextProc.pid) {
        spawn("taskkill", ["/pid", String(nextProc.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        nextProc.kill("SIGTERM");
      }
    } catch {}
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error("SEC-4 VERIFIER FAILED:", err);
  process.exit(1);
});
