import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Static checks
const astSrc = read("lib/mcp/rich-text-ast.ts");
assert.ok(
  !/from\s+["'](?:node:|@prisma|prisma|react|next|@\/lib\/server)/.test(astSrc),
  "lib/mcp/rich-text-ast.ts must be pure (zero node:*/Prisma/React/Next/server imports)"
);

for (const sRel of ["prisma/schema.prisma", "prisma/schema.postgresql.prisma"]) {
  const s = read(sRel);
  assert.ok(s.includes("model McpOAuthCode"), `${sRel} missing McpOAuthCode`);
  assert.ok(s.includes("model McpAccessToken"), `${sRel} missing McpAccessToken`);
  assert.ok(s.includes("tokenHash") && s.includes("codeHash"), `${sRel} must store hashed tokens/codes`);
}
const migSrc = read("prisma/migrations/20261220000000_m1_2_mcp_oauth/migration.sql");
assert.ok(migSrc.includes('CREATE TABLE "McpOAuthCode"') && migSrc.includes('CREATE TABLE "McpAccessToken"'), "PG16 migration missing tables");

const mwSrc = read("middleware.ts");
assert.ok(mwSrc.includes('"/api/mcp"') && mwSrc.includes('"/api/oauth/token"') && mwSrc.includes('"/api/oauth/revoke"'), "middleware.ts missing MCP/OAuth exemptions");
assert.ok(mwSrc.includes("CSRF_EXEMPT_EXACT"), "middleware.ts must use exact-path exemptions so /api/mcp/tokens stays CSRF-protected");

const cardSrc = read("components/studio/mcp-settings-card.tsx");
assert.ok(!cardSrc.includes("dangerouslySetInnerHTML"), "mcp-settings-card.tsx must not use dangerouslySetInnerHTML");
assert.ok(!/\b(from|via|to)-(purple|violet|fuchsia|cyan)-|bg-gradient/i.test(cardSrc), "mcp-settings-card.tsx must have zero forbidden gradients");
assert.ok(cardSrc.includes('data-testid="settings-mcp-card"'), "mcp-settings-card.tsx missing settings-mcp-card testid");

const toolsSrc = read("lib/server/mcp-tools.ts");
for (const sym of [
  "verifyAndSanitizeAiText",
  "Pre-MCP backup",
  "assertFreeDocumentCapInTx",
  "evaluateResumeScoreChecklist",
  "buildInterviewDefensibilitySheet",
]) {
  assert.ok(toolsSrc.includes(sym), `lib/server/mcp-tools.ts missing ${sym}`);
}

console.log("[PASS] 1. Static M1-2 checks passed (pure AST, dual schema + PG16 migration, exact-path CSRF, flat UI card, fact-guard/backup/cap/checklist/defensibility wired)");

// 2. Unit tests: AST lossless round-trip & unsafe scheme degradation
const {
  parseMarkdownToBlocks,
  serializeBlocksToMarkdown,
  extractPlainTextFromBlocks,
  normalizeSafeLinkHref,
} = await import(pathToFileURL(path.join(rootDir, "lib/mcp/rich-text-ast.ts")).href);

const md = "Reduced p99 latency by **40%** using [Cloud Docs](https://example.com/docs) and **TypeScript**.";
const blocks = parseMarkdownToBlocks(md);
assert.equal(serializeBlocksToMarkdown(blocks), md, "Markdown AST round-trip must preserve **bold** and safe links losslessly");
assert.equal(
  extractPlainTextFromBlocks(blocks),
  "Reduced p99 latency by 40% using Cloud Docs and TypeScript."
);

const unsafeMd = "Click [JS](javascript:alert(1)), [Data](data:text/html,<script>1</script>), [VBS](vbscript:msgbox(1)), [File](file:///etc/passwd), [OK](https://farnavi.com).";
const unsafeBlocks = parseMarkdownToBlocks(unsafeMd);
assert.equal(unsafeBlocks.filter((b) => b.type === "link").length, 1, "Only https link should survive");
const serializedUnsafe = serializeBlocksToMarkdown(unsafeBlocks);
assert.equal(serializedUnsafe, "Click JS, Data, VBS, File, [OK](https://farnavi.com).");

assert.equal(normalizeSafeLinkHref("javascript:alert(1)"), null);
assert.equal(normalizeSafeLinkHref("JAVASCRIPT:alert(1)"), null);
assert.equal(normalizeSafeLinkHref("data:text/html,hi"), null);
assert.equal(normalizeSafeLinkHref("vbscript:1"), null);
assert.equal(normalizeSafeLinkHref("file:///etc/passwd"), null);
assert.equal(normalizeSafeLinkHref("https://farnavi.com"), "https://farnavi.com");

// Direct block serialization also degrades unsafe link hrefs
const directUnsafe = serializeBlocksToMarkdown([
  { type: "link", text: "Evil", href: "javascript:alert(1)" },
  { type: "text", text: " " },
  { type: "bold", text: "Safe" },
]);
assert.equal(directUnsafe, "Evil **Safe**");

console.log("[PASS] 2. Unit AST tests passed (lossless **bold** + https link round-trip, unsafe schemes degraded to plain text, plain-text extraction verified)");

// 3. Live (--live) end-to-end API + OAuth PKCE + IDOR + Fact-Guard + Settings UI check
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3030").replace(/\/+$/, "");

  const extractCookie = (res) => {
    const list = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);
    return list.map((c) => c.split(";")[0]).join("; ");
  };

  const register = async (tag) => {
    const email = `m12_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
    const password = "StrongPassword123!";
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `MCP ${tag}`, email, password }),
    });
    assert.equal(res.status, 201, `Register ${tag} failed: ${res.status}`);
    return { email, password, cookie: extractCookie(res) };
  };

  const cleanup = async (u) => {
    if (!u) return;
    await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: u.cookie },
      body: JSON.stringify({ password: u.password, confirm: "DELETE" }),
    }).catch(() => {});
  };

  const mcpCall = async (token, method, params, id = 1) => {
    const res = await fetch(`${baseUrl}/api/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...(id !== false ? { id } : {}), method, ...(params !== undefined ? { params } : {}) }),
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    return { status: res.status, headers: res.headers, json, text };
  };

  // 3a. Discovery endpoints
  const prRes = await fetch(`${baseUrl}/.well-known/oauth-protected-resource`);
  assert.equal(prRes.status, 200);
  const prJson = await prRes.json();
  assert.ok(prJson.resource.endsWith("/api/mcp"));
  assert.deepEqual(prJson.scopes_supported, ["resume:read", "resume:write"]);

  const asRes = await fetch(`${baseUrl}/.well-known/oauth-authorization-server`);
  assert.equal(asRes.status, 200);
  const asJson = await asRes.json();
  assert.deepEqual(asJson.code_challenge_methods_supported, ["S256"]);
  assert.ok(asJson.authorization_endpoint.endsWith("/api/oauth/authorize"));
  assert.ok(asJson.token_endpoint.endsWith("/api/oauth/token"));
  assert.ok(asJson.revocation_endpoint.endsWith("/api/oauth/revoke"));
  console.log("[PASS] 3a. OAuth 2.1 discovery endpoints (/.well-known/*) verified");

  // 3b. Unauthenticated checks
  const unauthMcp = await mcpCall(null, "tools/list");
  assert.equal(unauthMcp.status, 401);
  assert.ok((unauthMcp.headers.get("www-authenticate") || "").includes("resource_metadata="), "401 must include WWW-Authenticate resource_metadata");
  assert.equal((await fetch(`${baseUrl}/api/oauth/authorize`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/oauth/revoke`, { method: "POST" })).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/mcp/tokens`)).status, 401);
  console.log("[PASS] 3b. Unauthenticated gates verified (401 + WWW-Authenticate on /api/mcp)");

  let userA, userB;
  try {
    userA = await register("a");
    userB = await register("b");

    // Create 1 resume for User A (hits Free cap = 1)
    const createDoc = await fetch(`${baseUrl}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({
        title: "Backend Engineer Resume",
        type: "resume",
        seriesId: "11",
        content: {
          name: "Alex Rivera",
          role: "Backend Engineer",
          email: userA.email,
          summary: "Backend engineer with 5 years building Node.js and PostgreSQL APIs.",
          skills: ["Node.js", "TypeScript", "PostgreSQL"],
          experience: [
            {
              id: "exp_1",
              role: "Senior Backend Engineer",
              company: "Northstar Labs",
              period: "2022 - Present",
              bullets: ["Reduced API latency by 40% across 12 services."],
            },
          ],
          education: [{ id: "edu_1", degree: "B.S. Computer Science", school: "State University", date: "2020" }],
        },
      }),
    });
    assert.equal(createDoc.status, 201);
    const docIdA = (await createDoc.json()).document.id;

    // 3c. PKCE S256 OAuth lifecycle + negative redirect_uri / plain / wrong verifier / replay
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier, "ascii").digest("base64url");

    const badRedir = await fetch(`${baseUrl}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ redirect_uri: "http://evil.example.com/cb", code_challenge: challenge }),
    });
    assert.equal(badRedir.status, 400, "Non-loopback http redirect_uri must be rejected");

    const badPlain = await fetch(`${baseUrl}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: challenge, code_challenge_method: "plain" }),
    });
    assert.equal(badPlain.status, 400, "plain PKCE method must be rejected");

    const evilHttpsRedir = await fetch(`${baseUrl}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ redirect_uri: "https://evil.example.com/steal", code_challenge: challenge }),
    });
    assert.equal(evilHttpsRedir.status, 400, "Arbitrary https redirect_uri must be rejected");

    const authRes = await fetch(`${baseUrl}/api/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({
        client_id: "claude-desktop",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: "resume:read resume:write",
        state: "xyz123",
      }),
    });
    assert.equal(authRes.status, 201);
    const authJson = await authRes.json();
    assert.ok(authJson.code && authJson.state === "xyz123");

    // Wrong verifier rejected
    const wrongTok = await fetch(`${baseUrl}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authJson.code,
        code_verifier: crypto.randomBytes(32).toString("base64url"),
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    });
    assert.equal(wrongTok.status, 400, "Wrong PKCE verifier must be rejected");

    // Valid exchange
    const tokRes = await fetch(`${baseUrl}/api/oauth/token`, {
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
    const tokJson = await tokRes.json();
    assert.equal(tokJson.token_type, "Bearer");
    const tokenA = tokJson.access_token;
    assert.ok(tokenA && tokenA.startsWith("fnv_mcp_"));

    // Replay rejected (one-time code)
    const replayTok = await fetch(`${baseUrl}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authJson.code,
        code_verifier: verifier,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    });
    assert.equal(replayTok.status, 400, "Authorization code replay must be rejected");
    console.log("[PASS] 3c. OAuth 2.1 PKCE S256 lifecycle passed (bad redirect/plain/verifier/replay blocked, Bearer token issued)");

    // 3d. Token listing never leaks tokenHash; CSRF blocks cross-site /api/mcp/tokens
    const listA = await (await fetch(`${baseUrl}/api/mcp/tokens`, { headers: { Cookie: userA.cookie } })).json();
    assert.equal(listA.tokens.length, 1);
    assert.equal("tokenHash" in listA.tokens[0], false, "tokenHash must never be exposed");
    const tokenIdA = listA.tokens[0].id;

    const csrfRes = await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie, Origin: "https://evil.example.com" },
      body: JSON.stringify({ name: "CSRF" }),
    });
    assert.equal(csrfRes.status, 403, "Cross-origin POST /api/mcp/tokens must be blocked by CSRF middleware");
    console.log("[PASS] 3d. Token listing hides tokenHash and /api/mcp/tokens remains CSRF-protected (403)");

    // 3e. MCP protocol lifecycle: initialize, notifications/initialized, tools/list
    const init = await mcpCall(tokenA, "initialize", { protocolVersion: "2025-03-26" });
    assert.equal(init.status, 200);
    assert.equal(init.json.result.serverInfo.name, "farnavi-mcp");

    const notif = await mcpCall(tokenA, "notifications/initialized", {}, false);
    assert.equal(notif.status, 202);

    const tools = await mcpCall(tokenA, "tools/list");
    const toolNames = tools.json.result.tools.map((t) => t.name).sort();
    assert.deepEqual(toolNames, ["duplicate_resume", "read_resume", "run_ats_xray", "tailor_resume", "update_resume_section"]);
    console.log(`[PASS] 3e. MCP JSON-RPC 2.0 initialize/notify/tools/list passed (5 tools: ${toolNames.join(", ")})`);

    // 3f. read_resume + cross-user IDOR isolation
    const readRes = await mcpCall(tokenA, "tools/call", { name: "read_resume", arguments: { documentId: docIdA } });
    assert.equal(readRes.json.result.isError, undefined);
    assert.equal(readRes.json.result.structuredContent.resume.id, docIdA);

    const tokBCreate = await (await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userB.cookie },
      body: JSON.stringify({ name: "User B Token" }),
    })).json();
    const tokenB = tokBCreate.token;

    const idorRead = await mcpCall(tokenB, "tools/call", { name: "read_resume", arguments: { documentId: docIdA } });
    assert.equal(idorRead.json.result.isError, true, "IDOR: User B must not read User A's resume");
    const idorUpdate = await mcpCall(tokenB, "tools/call", {
      name: "update_resume_section",
      arguments: { documentId: docIdA, section: "summary", text: "Hijacked" },
    });
    assert.equal(idorUpdate.json.result.isError, true, "IDOR: User B must not update User A's resume");
    const idorDelTok = await fetch(`${baseUrl}/api/mcp/tokens/${tokenIdA}`, {
      method: "DELETE",
      headers: { Cookie: userB.cookie },
    });
    assert.equal(idorDelTok.status, 404, "IDOR: User B must not revoke User A's token");
    console.log("[PASS] 3f. read_resume + cross-user IDOR isolation verified");

    // 3g. update_resume_section: fact-guard blocks ungrounded metrics; grounded edit preserves bold/links & creates Pre-MCP backup
    const badEdit = await mcpCall(tokenA, "tools/call", {
      name: "update_resume_section",
      arguments: {
        documentId: docIdA,
        section: "experience",
        experienceIndex: 0,
        bulletIndex: 0,
        text: "Grew revenue by **999%** and saved $42M in Q4.",
      },
    });
    assert.equal(badEdit.json.result.isError, true, "Fabricated metrics must be blocked");
    assert.equal(badEdit.json.result.structuredContent.code, "FACT_GUARD_BLOCKED");
    assert.equal(badEdit.json.result.structuredContent.factCheck.passed, false);
    assert.ok(badEdit.json.result.structuredContent.factCheck.unverifiedMetricsFound.length >= 1);

    const goodEdit = await mcpCall(tokenA, "tools/call", {
      name: "update_resume_section",
      arguments: {
        documentId: docIdA,
        section: "experience",
        experienceIndex: 0,
        bulletIndex: 0,
        text: "Reduced API latency by **40%** across **12** services ([Case Study](https://example.com/cs) and [Bad](javascript:alert(1))).",
      },
    });
    assert.equal(goodEdit.json.result.isError, undefined, `Grounded edit failed: ${JSON.stringify(goodEdit.json)}`);
    const sc = goodEdit.json.result.structuredContent;
    assert.equal(sc.factCheck.passed, true);
    assert.equal(sc.backupLabel, "Pre-MCP backup");
    assert.equal(sc.markdown, "Reduced API latency by **40%** across **12** services ([Case Study](https://example.com/cs) and Bad).");

    const vers = await (await fetch(`${baseUrl}/api/documents/${docIdA}/versions`, { headers: { Cookie: userA.cookie } })).json();
    assert.ok((vers.versions || []).some((v) => v.label === "Pre-MCP backup"), "Pre-MCP backup version snapshot not found");
    console.log("[PASS] 3g. Fact-guard block + grounded AST update (bold/link preserved, javascript: degraded, Pre-MCP backup saved) verified");

    // 3h. duplicate_resume respects Free cap
    const dup = await mcpCall(tokenA, "tools/call", { name: "duplicate_resume", arguments: { documentId: docIdA } });
    assert.equal(dup.json.result.isError, true, "Free user with 1 resume must hit duplicate cap");
    assert.equal(dup.json.result.structuredContent.code, "PAYWALL_LIMIT_REACHED");
    console.log("[PASS] 3h. duplicate_resume enforces Free plan cap (PAYWALL_LIMIT_REACHED)");

    // 3i. tailor_resume & run_ats_xray
    const tailor = await mcpCall(tokenA, "tools/call", {
      name: "tailor_resume",
      arguments: {
        documentId: docIdA,
        jobTitle: "Staff Backend Engineer",
        company: "Acme Corp",
        jobDescription: "Looking for a Staff Backend Engineer skilled in Node.js, PostgreSQL, Kubernetes, and GraphQL.",
      },
    });
    assert.equal(tailor.json.result.isError, undefined);
    assert.equal(tailor.json.result.structuredContent.mutated, false);
    assert.ok(tailor.json.result.structuredContent.defensibilitySheet);

    const xray = await mcpCall(tokenA, "tools/call", { name: "run_ats_xray", arguments: { documentId: docIdA } });
    assert.equal(xray.json.result.isError, undefined);
    assert.equal(xray.json.result.structuredContent.checklist.totalCount, 26);
    const atsPlain = String(xray.json.result.structuredContent.atsPlainText || "");
    assert.ok(atsPlain.toLowerCase().includes("alex rivera"), `Expected atsPlainText to include 'Alex Rivera', got: ${atsPlain.slice(0, 300)}`);
    console.log("[PASS] 3i. tailor_resume (mutated=false + defensibilitySheet) & run_ats_xray (26 criteria + plainText) verified");

    // 3j. Read-only scope enforcement
    const roRes = await (await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ name: "Read Only", scopes: ["resume:read"] }),
    })).json();
    const roWrite = await mcpCall(roRes.token, "tools/call", {
      name: "update_resume_section",
      arguments: { documentId: docIdA, section: "summary", text: "Nope" },
    });
    assert.equal(roWrite.json.result.isError, true);
    assert.equal(roWrite.json.result.structuredContent.code, "INSUFFICIENT_SCOPE");
    console.log("[PASS] 3j. Read-only scope blocks update_resume_section (INSUFFICIENT_SCOPE)");

    // 3k. Revocation immediately returns 401
    const rev = await fetch(`${baseUrl}/api/oauth/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(rev.status, 200);
    assert.equal((await rev.json()).revoked, true);
    const afterRev = await mcpCall(tokenA, "tools/list");
    assert.equal(afterRev.status, 401, "Revoked token must immediately return 401");
    console.log("[PASS] 3k. OAuth token revocation immediately rejects subsequent /api/mcp call with 401");

    // 3l. Settings UI Playwright smoke (Integrations tab -> settings-mcp-card -> Create -> Revoke)
    const { chromium } = await import("playwright");
    let browser;
    try { browser = await chromium.launch(); } catch {
      try { browser = await chromium.launch({ channel: "chrome" }); } catch { browser = await chromium.launch({ channel: "msedge" }); }
    }
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const u = new URL(baseUrl);
      await ctx.addCookies(
        userA.cookie
          .split("; ")
          .filter(Boolean)
          .map((pair) => {
            const idx = pair.indexOf("=");
            return { name: pair.slice(0, idx), value: pair.slice(idx + 1), domain: u.hostname, path: "/" };
          })
      );
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.goto(`${baseUrl}/settings`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Integrations/i }).click();
      await page.getByTestId("settings-mcp-card").waitFor({ state: "visible", timeout: 10_000 });
      await page.getByTestId("mcp-token-name-input").fill("UI Probe Token");
      await page.getByTestId("mcp-create-token-btn").click();
      await page.getByTestId("mcp-created-token-value").waitFor({ state: "visible", timeout: 10_000 });
      const uiToken = (await page.getByTestId("mcp-created-token-value").innerText()).trim();
      assert.ok(uiToken.startsWith("fnv_mcp_"));
      const row = page.locator("li", { hasText: "UI Probe Token" }).first();
      await row.getByRole("button", { name: /Revoke/i }).click();
      await row.waitFor({ state: "detached", timeout: 10_000 });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Settings MCP mobile overflow: ${overflow}px`);
      assert.deepEqual(pageErrors, [], `Page errors on /settings: ${pageErrors.join(" | ")}`);
      await ctx.close();
      console.log(`[PASS] 3l. Settings UI MCP card verified (create, show-once, revoke, 0 pageerrors, overflow=${overflow}px)`);
    } finally {
      await browser.close().catch(() => {});
    }
  } finally {
    await cleanup(userA);
    await cleanup(userB);
  }
}

console.log("ALL M1-2 OAUTH MCP SERVER CHECKS PASSED.");
