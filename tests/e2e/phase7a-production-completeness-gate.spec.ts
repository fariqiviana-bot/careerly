import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import JSZip from "jszip";
import { PrismaClient } from "@prisma/client";
import { test, expect } from "@playwright/test";

const CRON_SECRET = process.env.CRON_SECRET || "cron_phase7a_super_secret_token_32chars";

async function registerUser(browser: any, prefix: string, password = "StrongPassword123!") {
  const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@farnavi.test`;
  const ctx = await browser.newContext();
  const simIp = `10.${70 + Math.floor(Math.random() * 150)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const res = await ctx.request.post("/api/auth/register", {
    headers: { "X-Real-IP": simIp },
    data: { name: "Phase7A User", email, password },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return { ctx, email, password, userId: String(body.user.id) };
}

function listAllApiRouteFiles(dir: string, root = dir): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...listAllApiRouteFiles(full, root));
    } else if (ent.isFile() && ent.name === "route.ts") {
      out.push(path.relative(root, full).replace(/\\/g, "/"));
    }
  }
  return out.sort();
}

async function buildMessyTableDocxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>PRIYA NAIR</w:t></w:r></w:p><w:p><w:r><w:t>Principal Data Engineer</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>priya.nair@clouddata.io | +1 (408) 555-0147 | Seattle, WA</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>PROFESSIONAL SUMMARY</w:t></w:r></w:p>
    <w:p><w:r><w:t>Principal data platform architect with 11+ years building high-throughput Kafka and Spark lakehouses across regulated fintech systems.</w:t></w:r></w:p>
    <w:p><w:r><w:t>WORK EXPERIENCE</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Principal Data Engineer</w:t></w:r></w:p><w:p><w:r><w:t>Stratos Financial</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Jan 2021 - Present</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>• Reduced petabyte ETL latency by 64% using Apache Iceberg and Flink streaming pipelines.</w:t></w:r></w:p>
    <w:p><w:r><w:t>EDUCATION</w:t></w:r></w:p>
    <w:p><w:r><w:t>M.S. in Computer Science — University of Washington, 2015</w:t></w:r></w:p>
    <w:p><w:r><w:t>SKILLS</w:t></w:r></w:p>
    <w:p><w:r><w:t>Python, Scala, Apache Spark, Kafka, PostgreSQL, Snowflake, Kubernetes, Terraform</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

test.describe("Phase 7A Production Completeness Gate (52-Route Auth Matrix, 65-Doc Pagination, Fail-Closed Cancel, Maintenance Cron, 10x Messy Import, QuotaExceeded)", () => {
  test("1. Complete Dynamic Authorization Matrix Across EVERY Route File in app/api/** (Zero Unclassified Routes)", async ({
    browser,
    request,
  }) => {
    const apiDir = path.join(process.cwd(), "app", "api");
    const discoveredRoutes = listAllApiRouteFiles(apiDir);
    expect(discoveredRoutes.length).toBeGreaterThanOrEqual(52);

    // Every single route file on disk MUST be accounted for in one of these exhaustive buckets.
    const PRIVATE_AUTH_REQUIRED: Array<{ file: string; method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; url: string; body?: any }> = [
      { file: "account/export/route.ts", method: "GET", url: "/api/account/export" },
      { file: "account/route.ts", method: "DELETE", url: "/api/account", body: { confirm: "DELETE" } },
      { file: "ai/bullet/route.ts", method: "POST", url: "/api/ai/bullet", body: { text: "Built API" } },
      { file: "ai/chat/route.ts", method: "POST", url: "/api/ai/chat", body: { message: "Help" } },
      { file: "ai/cover-letter/route.ts", method: "POST", url: "/api/ai/cover-letter", body: { role: "SWE" } },
      { file: "ai/defensibility/route.ts", method: "POST", url: "/api/ai/defensibility", body: { proposals: [] } },
      { file: "ai/status/route.ts", method: "GET", url: "/api/ai/status" },
      { file: "ai/semantic-match/route.ts", method: "POST", url: "/api/ai/semantic-match", body: { content: {}, jobDescription: "Senior Backend Engineer with TypeScript" } },
      { file: "ai/summary/route.ts", method: "POST", url: "/api/ai/summary", body: { role: "SWE" } },
      { file: "ai/tailor/route.ts", method: "POST", url: "/api/ai/tailor", body: { jd: "Engineer" } },
      { file: "ai/translate/route.ts", method: "POST", url: "/api/ai/translate", body: { targetLanguage: "French", content: {} } },
      { file: "analyze/route.ts", method: "POST", url: "/api/analyze", body: { content: {} } },
      { file: "auth/logout-all/route.ts", method: "POST", url: "/api/auth/logout-all" },
      { file: "auth/verify-email/request/route.ts", method: "POST", url: "/api/auth/verify-email/request" },
      { file: "billing/checkout/route.ts", method: "POST", url: "/api/billing/checkout", body: { interval: "yearly" } },
      { file: "billing/entitlements/route.ts", method: "GET", url: "/api/billing/entitlements" },
      { file: "billing/portal/route.ts", method: "POST", url: "/api/billing/portal" },
      { file: "billing/trial/start/route.ts", method: "POST", url: "/api/billing/trial/start" },
      { file: "documents/[id]/duplicate/route.ts", method: "POST", url: "/api/documents/nonexistent_doc/duplicate" },
      { file: "documents/[id]/restore/route.ts", method: "POST", url: "/api/documents/nonexistent_doc/restore" },
      { file: "documents/[id]/route.ts", method: "GET", url: "/api/documents/nonexistent_doc" },
      { file: "documents/[id]/share/route.ts", method: "GET", url: "/api/documents/nonexistent_doc/share" },
      { file: "documents/[id]/versions/[versionId]/restore/route.ts", method: "POST", url: "/api/documents/nonexistent_doc/versions/v1/restore" },
      { file: "documents/[id]/versions/route.ts", method: "GET", url: "/api/documents/nonexistent_doc/versions" },
      { file: "documents/route.ts", method: "GET", url: "/api/documents" },
      { file: "editor/auto-fit/route.ts", method: "POST", url: "/api/editor/auto-fit", body: { content: {} } },
      { file: "export/bundle/route.ts", method: "POST", url: "/api/export/bundle", body: { content: {} } },
      { file: "export/docx/route.ts", method: "POST", url: "/api/export/docx", body: { content: {} } },
      { file: "export/pdf/route.ts", method: "POST", url: "/api/export/pdf", body: { content: {} } },
      { file: "export/txt/route.ts", method: "POST", url: "/api/export/txt", body: { content: {} } },
      { file: "import/parse/route.ts", method: "POST", url: "/api/import/parse", body: { text: "John Doe Software Engineer" } },
      { file: "interviews/[id]/route.ts", method: "DELETE", url: "/api/interviews/nonexistent_int" },
      { file: "interviews/route.ts", method: "GET", url: "/api/interviews" },
      { file: "jobs/clip/route.ts", method: "POST", url: "/api/jobs/clip", body: { text: "Senior Engineer at Acme" } },
      { file: "jobs/parse-text/route.ts", method: "POST", url: "/api/jobs/parse-text", body: { text: "Senior Engineer at Acme" } },
      { file: "master-profile/route.ts", method: "GET", url: "/api/master-profile" },
      { file: "mcp/tokens/route.ts", method: "GET", url: "/api/mcp/tokens" },
      { file: "mcp/tokens/[id]/route.ts", method: "DELETE", url: "/api/mcp/tokens/nonexistent_tok" },
      { file: "oauth/authorize/route.ts", method: "POST", url: "/api/oauth/authorize", body: { redirect_uri: "https://example.com/cb", code_challenge: "a".repeat(43) } },
      { file: "me/entitlements/route.ts", method: "GET", url: "/api/me/entitlements" },
      { file: "media/[id]/route.ts", method: "DELETE", url: "/api/media/med_000000000000000000000000" },
      { file: "media/upload/route.ts", method: "POST", url: "/api/media/upload" },
      { file: "tracker/[id]/route.ts", method: "DELETE", url: "/api/tracker/nonexistent_trk" },
      { file: "tracker/route.ts", method: "GET", url: "/api/tracker" },
    ];

    const PUBLIC_OR_SPECIAL_ROUTES = new Set<string>([
      "auth/demo/route.ts",
      "auth/forgot-password/route.ts",
      "auth/google/callback/route.ts",
      "auth/google/route.ts",
      "auth/login/route.ts",
      "auth/logout/route.ts",
      "auth/me/route.ts",
      "auth/register/route.ts",
      "auth/reset-password/route.ts",
      "auth/verify-email/confirm/route.ts",
      "billing/webhook/route.ts",
      "cron/renewal-reminders/route.ts",
      "cv/[slug]/route.ts",
      "export/pdf/snapshot/[token]/route.ts",
      "health/route.ts",
      "internal/maintenance/cleanup/route.ts",
      "admin/kpi-summary/route.ts",
      "public/ats-xray/route.ts",
      "share/[token]/route.ts",
      "mcp/route.ts",
      "oauth/revoke/route.ts",
      "oauth/token/route.ts",
      "telemetry/event/route.ts",
    ]);

    const covered = new Set<string>([
      ...PRIVATE_AUTH_REQUIRED.map((r) => r.file),
      ...PUBLIC_OR_SPECIAL_ROUTES,
    ]);
    const unclassified = discoveredRoutes.filter((f) => !covered.has(f));
    expect(unclassified, `Unclassified API routes found: ${unclassified.join(", ")}`).toEqual([]);

    // A. Unauthenticated check across ALL 36 private routes -> MUST be 401
    for (const r of PRIVATE_AUTH_REQUIRED) {
      const res = await request.fetch(r.url, {
        method: r.method,
        ...(r.body ? { data: r.body } : {}),
      });
      expect(res.status(), `Unauthenticated ${r.method} ${r.url} (${r.file}) must return 401`).toBe(401);
    }

    // B. Special non-session routes enforce their own gates
    expect((await request.post("/api/auth/demo")).status()).toBe(403);
    expect((await request.post("/api/billing/webhook", { data: "{}" })).status()).toBe(401);
    expect((await request.post("/api/internal/maintenance/cleanup")).status()).toBe(401);
    expect((await request.post("/api/cron/renewal-reminders")).status()).toBe(401);
    expect((await request.get("/api/admin/kpi-summary")).status()).toBe(401);
    expect((await request.post("/api/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status()).toBe(401);
    expect((await request.post("/api/oauth/revoke")).status()).toBe(401);
    expect((await request.post("/api/oauth/token", { data: {} })).status()).toBe(400);
    expect((await request.get("/api/export/pdf/snapshot/invalid_token_123")).status()).toBe(403);
    expect((await request.get("/api/share/nonexistent_share_token")).status()).toBe(404);
    expect((await request.get("/api/cv/nonexistent_public_cv")).status()).toBe(404);

    // C. Free-on-Pro (403) + Cross-User IDOR Matrix (User B attacking User A's resources)
    const userA = await registerUser(browser, "p7a_mat_a");
    const userB = await registerUser(browser, "p7a_mat_b");
    try {
      // User A creates doc + version + tracker + interview
      const docA = (await (await userA.ctx.request.post("/api/documents", {
        data: { title: "User A Secret Resume", seriesId: "11", content: { name: "User A" } },
      })).json()).document;
      const verA = (await (await userA.ctx.request.post(`/api/documents/${docA.id}/versions`, {
        data: { label: "Snap A" },
      })).json()).version;
      const trkA = (await (await userA.ctx.request.post("/api/tracker", {
        data: { title: "Lead Eng", company: "Corp A" },
      })).json()).item;
      const intA = (await (await userA.ctx.request.post("/api/interviews", {
        data: { title: "Lead Eng", company: "Corp A", answers: [] },
      })).json()).item;

      // Free user blocked (403 PAYWALL_FEATURE_LOCKED) on Pro-only endpoints
      for (const proCall of [
        { method: "POST", url: "/api/ai/cover-letter", data: { content: { name: "A" }, jobTitle: "Engineer", company: "Acme" } },
        { method: "POST", url: "/api/ai/tailor", data: { content: { name: "A" }, jobTitle: "Engineer", company: "Acme", jobDescription: "Senior Engineer with Python and PostgreSQL experience." } },
        { method: "POST", url: "/api/ai/translate", data: { targetLanguage: "German", content: { name: "A" } } },
        { method: "POST", url: "/api/ai/chat", data: { message: "Improve my resume", content: { name: "A" } } },
        { method: "POST", url: "/api/export/docx", data: { seriesId: "11", kind: "resume", content: { name: "A" } } },
        { method: "POST", url: "/api/export/bundle", data: { seriesId: "11", content: { name: "A" } } },
      ]) {
        const res = await userA.ctx.request.fetch(proCall.url, { method: proCall.method, data: proCall.data });
        expect(res.status(), `Free user on Pro ${proCall.url} must return 403`).toBe(403);
        expect((await res.json()).code).toBe("PAYWALL_FEATURE_LOCKED");
      }

      // Free 1-resume + 1-cover cap MUST NOT be bypassed via PATCH /api/documents/[newId]?upsert=1
      const bypassResumeUpsert = await userA.ctx.request.patch("/api/documents/doc_upsert_bypass_2?upsert=1", {
        data: { type: "resume", title: "Bypass Resume 2", seriesId: "11", content: { name: "A" } },
      });
      expect(bypassResumeUpsert.status(), "PATCH ?upsert=1 must NOT bypass Free 1-resume cap").toBe(403);
      expect((await bypassResumeUpsert.json()).code).toBe("PAYWALL_LIMIT_REACHED");

      expect((await userA.ctx.request.post("/api/documents", { data: { type: "cover", title: "Cover 1", seriesId: "11", content: { name: "A" } } })).status()).toBe(201);
      const bypassCoverUpsert = await userA.ctx.request.patch("/api/documents/doc_upsert_cover_bypass_2?upsert=1", {
        data: { type: "cover", title: "Bypass Cover 2", seriesId: "11", content: { name: "A" } },
      });
      expect(bypassCoverUpsert.status(), "PATCH ?upsert=1 must NOT bypass Free 1-cover cap").toBe(403);
      expect((await bypassCoverUpsert.json()).code).toBe("PAYWALL_LIMIT_REACHED");

      // Cross-user IDOR: User B cannot read/modify/duplicate/restore/share/delete ANY resource of User A
      const idorChecks = [
        { method: "GET", url: `/api/documents/${docA.id}` },
        { method: "PATCH", url: `/api/documents/${docA.id}`, data: { title: "Hacked" } },
        { method: "DELETE", url: `/api/documents/${docA.id}` },
        { method: "POST", url: `/api/documents/${docA.id}/duplicate` },
        { method: "POST", url: `/api/documents/${docA.id}/restore` },
        { method: "GET", url: `/api/documents/${docA.id}/share` },
        { method: "POST", url: `/api/documents/${docA.id}/share`, data: { active: true } },
        { method: "GET", url: `/api/documents/${docA.id}/versions` },
        { method: "POST", url: `/api/documents/${docA.id}/versions`, data: { label: "Hack" } },
        { method: "POST", url: `/api/documents/${docA.id}/versions/${verA.id}/restore` },
        { method: "PATCH", url: `/api/tracker/${trkA.id}`, data: { status: "offer" } },
        { method: "DELETE", url: `/api/tracker/${trkA.id}` },
        { method: "PATCH", url: `/api/interviews/${intA.id}`, data: { score: 99 } },
        { method: "DELETE", url: `/api/interviews/${intA.id}` },
      ];
      for (const chk of idorChecks) {
        const res = await userB.ctx.request.fetch(chk.url, {
          method: chk.method,
          ...(chk.data ? { data: chk.data } : {}),
        });
        expect([403, 404], `IDOR ${chk.method} ${chk.url} must return 403 or 404`).toContain(res.status());
      }
    } finally {
      await userA.ctx.close();
      await userB.ctx.close();
    }
  });

  test("2. 65-Document Cursor Pagination & Summary Payload Hygiene + /api/health PDF Queue Telemetry", async ({
    browser,
    request,
  }) => {
    const adminSecret = process.env.ADMIN_API_SECRET || "";
    const hRes = await request.get("/api/health", adminSecret ? { headers: { Authorization: `Bearer ${adminSecret}` } } : undefined);
    expect(hRes.status()).toBe(200);
    const hJson = await hRes.json();
    expect(hJson.checks?.pdfRenderer?.maxConcurrent).toBe(2);
    expect(hJson.checks?.concurrencyLock?.driver).toContain("db");

    const prisma = new PrismaClient();
    const { ctx, userId } = await registerUser(browser, "p7a_page");
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { plan: "pro", proUntil: new Date(Date.now() + 30 * 86400_000) },
      });

      const bulk = Array.from({ length: 65 }, (_, i) => ({
        id: `doc_p7a_${userId.slice(-6)}_${String(i).padStart(3, "0")}`,
        userId,
        title: `Paged Resume #${i + 1}`,
        seriesId: "11",
        contentJson: JSON.stringify({ name: `Candidate ${i}`, summary: "X".repeat(3000) }),
        updatedAt: new Date(Date.now() - i * 1000),
      }));
      await prisma.document.createMany({ data: bulk });

      const seen = new Set<string>();
      let cursor: string | null = null;
      let pages = 0;
      do {
        const qs = new URLSearchParams({ fields: "summary", limit: "20" });
        if (cursor) qs.set("cursor", cursor);
        const res = await ctx.request.get(`/api/documents?${qs.toString()}`);
        expect(res.status()).toBe(200);
        const body = await res.json();
        pages++;
        for (const d of body.documents) {
          expect(seen.has(d.id), `Duplicate doc id ${d.id} across cursor pages`).toBe(false);
          expect(d.content, "Summary pagination must NOT leak heavy content payload").toBeUndefined();
          seen.add(d.id);
        }
        cursor = body.hasMore ? body.nextCursor : null;
      } while (cursor && pages < 10);

      expect(pages).toBe(4); // 20 + 20 + 20 + 5
      expect(seen.size).toBe(65);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("3. Fail-Closed Active Subscription Cancellation on Account Deletion + Maintenance Cleanup Cron (DryRun & Real Purge)", async ({
    browser,
    request,
  }) => {
    const prisma = new PrismaClient();
    const { ctx, userId, password } = await registerUser(browser, "p7a_cancel");
    try {
      // Simulate an active recurring Stripe subscription while STRIPE_SECRET_KEY is not configured -> MUST FAIL CLOSED (503)
      await prisma.user.update({
        where: { id: userId },
        data: {
          plan: "pro",
          proUntil: new Date(Date.now() + 20 * 86400_000),
          billingProvider: "stripe",
          billingCustomerId: `cus_p7a_${Date.now()}`,
          billingSubscriptionId: `sub_p7a_${Date.now()}`,
          billingStatus: "active",
        },
      });

      const blockedDel = await ctx.request.delete("/api/account", {
        data: { confirm: "DELETE", password },
      });
      expect(blockedDel.status()).toBe(503);
      const blockedJson = await blockedDel.json();
      expect(blockedJson.code).toBe("SUBSCRIPTION_CANCEL_REQUIRED");
      // Account MUST still exist
      expect(await prisma.user.findUnique({ where: { id: userId } })).not.toBeNull();

      // Once subscription is marked canceled -> deletion proceeds cleanly (200)
      await prisma.user.update({ where: { id: userId }, data: { billingStatus: "canceled" } });

      // Seed maintenance artifacts before deleting user (use a second user for cleanup test)
      const cleaner = await registerUser(browser, "p7a_clean");
      try {
        const oldDate = new Date(Date.now() - 40 * 86400_000);
        const oldWhDate = new Date(Date.now() - 100 * 86400_000);
        const oldMediaDate = new Date(Date.now() - 48 * 3600_000);
        const keepAssetId = `med_${crypto.randomBytes(12).toString("hex")}`;
        const orphanAssetId = `med_${crypto.randomBytes(12).toString("hex")}`;

        await prisma.session.create({
          data: { tokenHash: `exp_${crypto.randomBytes(16).toString("hex")}`, userId: cleaner.userId, expiresAt: oldDate },
        });
        await prisma.authToken.create({
          data: { userId: cleaner.userId, type: "password_reset", tokenHash: `tok_${crypto.randomBytes(16).toString("hex")}`, expiresAt: oldDate },
        });
        await prisma.document.create({
          data: { id: `doc_trash_${Date.now()}`, userId: cleaner.userId, title: "Old Trash", deletedAt: oldDate },
        });
        await prisma.document.create({
          data: {
            id: `doc_keep_${Date.now()}`,
            userId: cleaner.userId,
            title: "Active With Media",
            contentJson: JSON.stringify({ name: "Keep", photoUrl: `/api/media/${keepAssetId}` }),
          },
        });
        await prisma.billingWebhookEvent.create({
          data: { provider: "stripe", eventId: `evt_old_${Date.now()}`, eventType: "invoice.paid", processedAt: oldWhDate },
        });
        await prisma.mediaAsset.createMany({
          data: [
            {
              id: keepAssetId,
              userId: cleaner.userId,
              documentId: null,
              kind: "photo",
              storageKey: `${cleaner.userId}/photo/${keepAssetId}.webp`,
              url: `/api/media/${keepAssetId}`,
              mimeType: "image/webp",
              sizeBytes: 120,
              createdAt: oldMediaDate,
            },
            {
              id: orphanAssetId,
              userId: cleaner.userId,
              documentId: null,
              kind: "photo",
              storageKey: `${cleaner.userId}/photo/${orphanAssetId}.webp`,
              url: `/api/media/${orphanAssetId}`,
              mimeType: "image/webp",
              sizeBytes: 120,
              createdAt: oldMediaDate,
            },
          ],
        });

        // Wrong secret -> 401
        expect(
          (await request.post("/api/internal/maintenance/cleanup", { headers: { Authorization: "Bearer wrong_secret" } })).status()
        ).toBe(401);

        // DryRun -> reports counts without deleting
        const dryRes = await request.post("/api/internal/maintenance/cleanup?dryRun=1", {
          headers: { Authorization: `Bearer ${CRON_SECRET}` },
        });
        expect(dryRes.status()).toBe(200);
        const dryJson = await dryRes.json();
        expect(dryJson.dryRun).toBe(true);
        expect(dryJson.counts.expiredSessions).toBeGreaterThanOrEqual(1);
        expect(dryJson.counts.purgedTrashDocuments).toBeGreaterThanOrEqual(1);
        expect(dryJson.counts.prunedOrphanMedia).toBeGreaterThanOrEqual(1);
        expect(await prisma.mediaAsset.findUnique({ where: { id: orphanAssetId } })).not.toBeNull();

        // Real cleanup -> purges expired/orphan rows, PRESERVES referenced media asset!
        const runRes = await request.post("/api/internal/maintenance/cleanup", {
          headers: { Authorization: `Bearer ${CRON_SECRET}` },
        });
        expect(runRes.status()).toBe(200);
        const runJson = await runRes.json();
        expect(runJson.counts.expiredSessions).toBeGreaterThanOrEqual(1);
        expect(runJson.counts.expiredAuthTokens).toBeGreaterThanOrEqual(1);
        expect(runJson.counts.purgedTrashDocuments).toBeGreaterThanOrEqual(1);
        expect(runJson.counts.prunedWebhookEvents).toBeGreaterThanOrEqual(1);
        expect(runJson.counts.prunedOrphanMedia).toBeGreaterThanOrEqual(1);

        expect(await prisma.mediaAsset.findUnique({ where: { id: orphanAssetId } })).toBeNull();
        expect(await prisma.mediaAsset.findUnique({ where: { id: keepAssetId } })).not.toBeNull();
      } finally {
        await cleaner.ctx.close();
      }

      const okDel = await ctx.request.delete("/api/account", { data: { confirm: "DELETE", password } });
      expect(okDel.status()).toBe(200);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("4. Smart Import 10-Document Messy Real-World Accuracy Gauntlet (LinkedIn, Canva, Word Table DOCX, Unicode, Academic, Functional)", async ({
    browser,
  }) => {
    const { ctx } = await registerUser(browser, "p7a_import");
    try {
      const textCases: Array<{
        label: string;
        sourceType: "paste" | "linkedin";
        text: string;
        expectName: RegExp;
        expectEmail: string;
        minExp: number;
      }> = [
        {
          label: "1. LinkedIn Save-to-PDF Style",
          sourceType: "linkedin",
          text: `Contact
sarah.connor@cyberdyne.ai
www.linkedin.com/in/sarahconnor
Top Skills
Distributed Systems
Rust
Kubernetes
Sarah Connor
Staff Site Reliability Engineer at CloudScale
San Francisco, California, United States
Summary
Reliability leader specializing in multi-region Kubernetes failover and zero-downtime PostgreSQL migrations.
Experience
CloudScale Inc.
Staff Site Reliability Engineer
March 2022 - Present (4 years)
San Francisco, CA
- Designed automated regional failover cutting MTTR from 45m to 90s.
Education
Stanford University
Bachelor of Science, Computer Science · (2014 - 2018)
Page 1 of 2`,
          expectName: /Sarah Connor/i,
          expectEmail: "sarah.connor@cyberdyne.ai",
          minExp: 1,
        },
        {
          label: "2. Canva Two-Column Symbol-Heavy Layout",
          sourceType: "paste",
          text: `MARCUS CHEN
SENIOR PRODUCT DESIGNER
✉ marcus.chen@studio.design | ☎ +1 415-555-0199 | Austin, TX
ABOUT ME
Design systems lead crafting accessible SaaS editors and high-conversion workflows for 2M+ active users.
EXPERIENCE
Lead Product Designer — FigmaFlow Labs | 2021 - Present
▪ Rebuilt design token pipeline across 40+ React components reducing UI regressions by 52%.
▪ Partnered with engineering to ship keyboard-first document canvas.
EDUCATION
B.F.A. Interaction Design, Rhode Island School of Design, 2017
SKILLS
Figma ● Design Systems ● Prototyping ● Accessibility ● Design Tokens ● CSS`,
          expectName: /Marcus Chen/i,
          expectEmail: "marcus.chen@studio.design",
          minExp: 1,
        },
        {
          label: "3. Academic CV (Publications, Grants, Awards)",
          sourceType: "paste",
          text: `Dr. Hannah Lindqvist
Computational Biologist
hannah.lindqvist@biomed.edu | +46 70 555 0123 | Stockholm, Sweden
RESEARCH SUMMARY
Postdoctoral researcher focused on bulk RNA-Seq transcriptomics and single-cell immune profiling.
PROFESSIONAL EXPERIENCE
Postdoctoral Research Fellow — Karolinska Institutet | 2023 - Present
• Built reproducible Nextflow RNA-Seq pipelines analyzing 60,000+ genes across clinical cohorts.
EDUCATION
Ph.D. in Molecular Biology, Uppsala University, 2023
PUBLICATIONS
Lindqvist H. et al. Transcriptomic signatures in autoimmune cohorts. Nature Communications, 2025.
SKILLS
Python, R, Bioconductor, DESeq2, Bulk RNA-Seq, Single-Cell Genomics`,
          expectName: /Hannah Lindqvist/i,
          expectEmail: "hannah.lindqvist@biomed.edu",
          minExp: 1,
        },
        {
          label: "4. Multilingual Unicode & Diacritics (EU)",
          sourceType: "paste",
          text: `François Müller
Senior Backend Architect
francois.muller@berlin-tech.de | +49 170 555 0198 | München, Germany
PROFILE
Backend architect designing fault-tolerant Go and TypeScript payment microservices in Europe.
WORK EXPERIENCE
Senior Backend Engineer — FinTech Zürich AG | 02/2020 - Present
– Engineered idempotent SEPA webhook processors handling 12,000 events/minute.
EDUCATION
M.Sc. Informatics, Technical University of Munich, 2018
TECHNICAL SKILLS
TypeScript, Go, PostgreSQL, Redis, Docker, gRPC`,
          expectName: /Fran/i,
          expectEmail: "francois.muller@berlin-tech.de",
          minExp: 1,
        },
        {
          label: "5. Combined Name | Role Single Header Line",
          sourceType: "paste",
          text: `DAVID OKAFOR | VP OF ENGINEERING
david.okafor@scaleops.co | +44 7700 900123 | London, UK
EXECUTIVE SUMMARY
Engineering executive scaling distributed SaaS organizations from Series A to 120 engineers.
CAREER HISTORY
VP of Engineering, ScaleOps Ltd (2022 - Present)
➤ Grew ARR from $4M to $32M while maintaining 99.98% platform uptime.
EDUCATION
B.Eng. Software Engineering, Imperial College London, 2013
CORE COMPETENCIES
Engineering Leadership, Cloud Architecture, SOC2, SaaS Scaling`,
          expectName: /David Okafor/i,
          expectEmail: "david.okafor@scaleops.co",
          minExp: 1,
        },
        {
          label: "6. Messy Copy-Paste With Tabs & Broken Bullets",
          sourceType: "paste",
          text: `Aisha Al-Mansoori
Financial Risk Analyst
aisha.mansoori@difc-capital.ae   |   +971 50 555 0184   |   Dubai, UAE
SUMMARY
Quantitative risk specialist covering GCC fixed-income portfolios and Basel III liquidity modeling.
EMPLOYMENT HISTORY
Senior Risk Analyst   |   Emirates Capital   |   2021 - Current
❖ Automated daily VaR stress reporting in Python, saving 14 analyst hours weekly.
❖ Audited derivative counterparty exposure across $1.4B portfolio.
EDUCATION
B.Sc. Finance, American University of Sharjah, 2019
SKILLS
Python, SQL, Bloomberg Terminal, Risk Modeling, Excel VBA`,
          expectName: /Aisha Al-Mansoori/i,
          expectEmail: "aisha.mansoori@difc-capital.ae",
          minExp: 1,
        },
        {
          label: "7. New Grad / Entry-Level (Education First)",
          sourceType: "paste",
          text: `Daniel Kim
Junior Full-Stack Developer
daniel.kim@nyu.edu | (212) 555-0166 | New York, NY
EDUCATION
B.A. in Computer Science, New York University | May 2026
GPA: 3.9/4.0
EXPERIENCE
Software Engineering Intern — Stripe | Summer 2025
• Shipped TypeScript webhook debugger reducing merchant integration errors by 28%.
PROJECTS
OpenCV Document Scanner — Built real-time perspective correction web app in Next.js and WebAssembly.
SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, Git`,
          expectName: /Daniel Kim/i,
          expectEmail: "daniel.kim@nyu.edu",
          minExp: 1,
        },
        {
          label: "8. Healthcare Clinical Nurse Resume",
          sourceType: "paste",
          text: `Maria Rodriguez, RN
Critical Care Registered Nurse
maria.rodriguez@metrohealth.org | (305) 555-0133 | Miami, FL
PROFESSIONAL PROFILE
Compassionate ICU nurse with 8 years managing high-acuity trauma patients and EHR clinical workflows.
CLINICAL EXPERIENCE
ICU Registered Nurse — Jackson Memorial Hospital | 2019 - Present
• Managed ventilator titration and hemodynamic monitoring for 2-patient critical care assignments.
EDUCATION
Bachelor of Science in Nursing (BSN), University of Miami, 2018
CERTIFICATIONS
ACLS, BLS, CCRN Critical Care Registered Nurse
SKILLS
Critical Care, Epic EHR, IV Therapy, Patient Triage, Clinical Documentation`,
          expectName: /Maria Rodriguez/i,
          expectEmail: "maria.rodriguez@metrohealth.org",
          minExp: 1,
        },
        {
          label: "9. Career-Changer Functional Resume (Projects + Skills Heavy)",
          sourceType: "paste",
          text: `Liam O'Connor
AI Automation Engineer
liam.oconnor@automate.dev | +353 87 555 0144 | Dublin, Ireland
SUMMARY
Former operations manager transitioned to AI workflow engineering with production LLM pipelines.
EXPERIENCE
Operations Manager — Dublin Logistics Group | 2019 - 2024
• Deployed Python OCR invoice extraction saving €180K annually.
PROJECTS
Multi-Agent Support Router — Built FastAPI + PostgreSQL RAG service handling 5,000 tickets/month.
SKILLS
Python, FastAPI, LangGraph, PostgreSQL, Docker, Prompt Engineering`,
          expectName: /Liam O'Connor/i,
          expectEmail: "liam.oconnor@automate.dev",
          minExp: 1,
        },
      ];

      for (const tc of textCases) {
        const res = await ctx.request.post("/api/import/parse", {
          data: { text: tc.text, sourceType: tc.sourceType },
        });
        expect(res.status(), `Case "${tc.label}" HTTP status`).toBe(200);
        const body = await res.json();
        expect(body.parsed.name || "", `Case "${tc.label}" name`).toMatch(tc.expectName);
        expect((body.parsed.email || "").toLowerCase(), `Case "${tc.label}" email`).toBe(tc.expectEmail);
        expect((body.parsed.experience || []).length, `Case "${tc.label}" experience`).toBeGreaterThanOrEqual(tc.minExp);
        expect((body.parsed.skills || []).length + (body.parsed.technicalSkills || []).length, `Case "${tc.label}" skills`).toBeGreaterThanOrEqual(3);
        expect(body.stats?.confidence, `Case "${tc.label}" confidence`).toBeGreaterThanOrEqual(65);
      }

      // Case 10: Real MS Word table-based .docx upload
      const tableDocx = await buildMessyTableDocxBuffer();
      const docxRes = await ctx.request.post("/api/import/parse", {
        multipart: {
          file: {
            name: "messy-table-resume.docx",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            buffer: tableDocx,
          },
        },
      });
      expect(docxRes.status()).toBe(200);
      const docxBody = await docxRes.json();
      expect(docxBody.parsed.name || "").toMatch(/Priya Nair/i);
      expect((docxBody.parsed.email || "").toLowerCase()).toBe("priya.nair@clouddata.io");
      expect((docxBody.parsed.experience || []).length).toBeGreaterThanOrEqual(1);
      expect((docxBody.parsed.education || []).length).toBeGreaterThanOrEqual(1);
      expect((docxBody.parsed.skills || []).length + (docxBody.parsed.technicalSkills || []).length).toBeGreaterThanOrEqual(4);
    } finally {
      await ctx.close();
    }
  });

  test("5. localStorage QuotaExceededError Live Browser Chaos: Zero Uncaught Errors, Zero Data-URI Leakage & DB Source of Truth", async ({
    browser,
  }) => {
    const { ctx } = await registerUser(browser, "p7a_quota");
    try {
      const docRes = await ctx.request.post("/api/documents", {
        data: {
          title: "Quota Test Resume",
          seriesId: "11",
          content: {
            name: "Quota Resilient User",
            email: "quota@farnavi.test",
            photoUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
            personal: { photoUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==" },
          },
        },
      });
      expect(docRes.status()).toBe(201);
      const docId = (await docRes.json()).document.id;

      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err: unknown) => pageErrors.push(String(err)));

      // Simulate browser Storage throwing QuotaExceededError on EVERY localStorage.setItem call
      await page.addInitScript(() => {
        const origSet = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k: string, v: string) {
          if (this === window.localStorage) {
            const err: any = new DOMException("Simulated QuotaExceededError", "QuotaExceededError");
            throw err;
          }
          return origSet.call(this, k, v);
        };
      });

      await page.goto(`/editor/${docId}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);
      expect(pageErrors, "App must survive localStorage QuotaExceededError with 0 uncaught exceptions").toEqual([]);

      // Verify on normal page that data:image/ URIs are NEVER written to localStorage
      const page2 = await ctx.newPage();
      await page2.goto(`/editor/${docId}`, { waitUntil: "networkidle" });
      await page2.waitForTimeout(1000);
      const storedRaw = await page2.evaluate(() => localStorage.getItem("farnavi_store_v36") || "");
      expect(storedRaw).not.toContain("data:image/");
    } finally {
      await ctx.close();
    }
  });
});
