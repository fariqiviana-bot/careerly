import { test, expect } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

function ensureEnv() {
  if (!fs.existsSync(".env")) return;
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

test.describe("Phase 2 Gate (Auth Cycle, GDPR, Pagination, Soft Delete, Schema Migration, Version Pruning)", () => {
  test.setTimeout(120_000);

  test("1. Forgot/Reset password (15m single-use token, revokes ALL sessions) + Verify Email + Logout All", async ({ browser }) => {
    ensureEnv();
    const prisma = new PrismaClient();
    const ts = Date.now();
    const email = `p2_auth_${ts}@farnavi.test`;
    const oldPass = "OldPassword123!";
    const newPass = "NewSecurePass456!";

    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    try {
      // Register on device 1
      const reg = await ctx1.request.post("/api/auth/register", {
        data: { name: "Phase2 Auth", email, password: oldPass },
      });
      expect(reg.status()).toBe(201);
      const { user } = await reg.json();
      expect(user.plan).toBe("free");
      expect(user.emailVerified).toBe(false);

      // Login on device 2
      const login2 = await ctx2.request.post("/api/auth/login", {
        data: { email, password: oldPass },
      });
      expect(login2.status()).toBe(200);

      // Verify email via one-time token stored as SHA-256 hash
      const rawVerify = crypto.randomBytes(32).toString("hex");
      await prisma.authToken.deleteMany({ where: { userId: user.id, type: "email_verify" } });
      await prisma.authToken.create({
        data: {
          userId: user.id,
          type: "email_verify",
          tokenHash: crypto.createHash("sha256").update(rawVerify).digest("hex"),
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const vOk = await ctx1.request.post("/api/auth/verify-email/confirm", {
        data: { token: rawVerify },
      });
      expect(vOk.status()).toBe(200);
      // Reusing verify token must fail
      const vReuse = await ctx1.request.post("/api/auth/verify-email/confirm", {
        data: { token: rawVerify },
      });
      expect(vReuse.status()).toBe(400);

      const meVerified = await (await ctx1.request.get("/api/auth/me")).json();
      expect(meVerified.user.emailVerified).toBe(true);

      // Forgot-password must be enumeration-safe for unknown and known emails
      const fpUnknown = await ctx1.request.post("/api/auth/forgot-password", {
        data: { email: `missing_${ts}@farnavi.test` },
      });
      expect(fpUnknown.status()).toBe(200);
      const fpKnown = await ctx1.request.post("/api/auth/forgot-password", {
        data: { email },
      });
      expect(fpKnown.status()).toBe(200);

      const storedReset = await prisma.authToken.findFirst({
        where: { userId: user.id, type: "password_reset" },
      });
      expect(storedReset).toBeTruthy();
      expect(storedReset!.tokenHash.length).toBe(64);
      const ttlMin = (storedReset!.expiresAt.getTime() - Date.now()) / 60_000;
      expect(ttlMin).toBeGreaterThan(13);
      expect(ttlMin).toBeLessThanOrEqual(15.5);

      // Plant known raw reset token (hashed in DB) and reset password
      const rawReset = crypto.randomBytes(32).toString("hex");
      await prisma.authToken.update({
        where: { id: storedReset!.id },
        data: { tokenHash: crypto.createHash("sha256").update(rawReset).digest("hex") },
      });

      const resetRes = await ctx1.request.post("/api/auth/reset-password", {
        data: { token: rawReset, password: newPass },
      });
      expect(resetRes.status()).toBe(200);
      const resetBody = await resetRes.json();
      expect(resetBody.revokedSessions).toBeGreaterThanOrEqual(2);

      // Reusing reset token must fail
      const resetReuse = await ctx1.request.post("/api/auth/reset-password", {
        data: { token: rawReset, password: "AnotherPassword789!" },
      });
      expect(resetReuse.status()).toBe(400);

      // Both device 1 and device 2 sessions MUST now be invalidated (401)
      expect((await ctx1.request.get("/api/documents")).status()).toBe(401);
      expect((await ctx2.request.get("/api/documents")).status()).toBe(401);

      // Old password fails, new password works
      const badOld = await ctx1.request.post("/api/auth/login", { data: { email, password: oldPass } });
      expect(badOld.status()).toBe(401);

      const okNew1 = await ctx1.request.post("/api/auth/login", { data: { email, password: newPass } });
      expect(okNew1.status()).toBe(200);
      const okNew2 = await ctx2.request.post("/api/auth/login", { data: { email, password: newPass } });
      expect(okNew2.status()).toBe(200);

      // Logout-all revokes device 2 immediately
      const loAll = await ctx1.request.post("/api/auth/logout-all");
      expect(loAll.status()).toBe(200);
      expect((await ctx2.request.get("/api/documents")).status()).toBe(401);
    } finally {
      await ctx1.close();
      await ctx2.close();
      await prisma.$disconnect();
    }
  });

  test("2. Pagination (cursor + fields=summary), Soft Delete (30d Trash + Restore + /cv & /share 404), Schema Migration & Lossless Version Pruning", async ({ browser }) => {
    ensureEnv();
    const prisma = new PrismaClient();
    const ts = Date.now();
    const ctx = await browser.newContext();
    const anonCtx = await browser.newContext();

    try {
      const reg = await ctx.request.post("/api/auth/register", {
        data: { name: "Data Architect", email: `p2_data_${ts}@farnavi.test`, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);
      expect((await ctx.request.post("/api/billing/trial/start")).status()).toBe(200);

      // Create 5 documents for pagination check
      const createdIds: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const id = `p2-doc-${i}-${ts}`;
        createdIds.push(id);
        const r = await ctx.request.post("/api/documents", {
          data: {
            id,
            type: i === 1 ? "website" : "resume",
            slug: i === 1 ? `p2-site-${ts}` : undefined,
            title: `Resume #${i}`,
            seriesId: "11",
            content: { name: `User ${i}`, summary: "Long content payload" },
            customLabels: { experience: "Career History" },
            headerFooter: { headerText: "Confidential", footerText: "Page", pageNumbering: "1/3" },
          },
        });
        expect(r.status()).toBe(201);
      }

      // Cursor pagination with lightweight summary projection
      const seen = new Set<string>();
      let cursor: string | null = null;
      let pages = 0;
      do {
        const qs: string = cursor ? `?limit=2&fields=summary&cursor=${encodeURIComponent(cursor)}` : "?limit=2&fields=summary";
        const res = await ctx.request.get(`/api/documents${qs}`);
        expect(res.status()).toBe(200);
        const body: { documents: any[]; nextCursor: string | null; hasMore: boolean } = await res.json();
        expect(body.documents.length).toBeLessThanOrEqual(2);
        for (const d of body.documents) {
          expect(d.content).toBeUndefined(); // summary omits heavy contentJson
          expect(seen.has(d.id)).toBe(false);
          seen.add(d.id);
        }
        cursor = body.nextCursor;
        pages++;
      } while (cursor && pages < 10);
      expect(seen.size).toBe(5);

      // Soft delete doc #1 (website + shareLink) -> instantly 404 on /cv and /share, present in trash=1
      const doc1 = createdIds[0];
      const shRes = await ctx.request.post(`/api/documents/${doc1}/share`, { data: { active: true } });
      expect(shRes.status()).toBe(201);
      const { share } = await shRes.json();

      expect((await anonCtx.request.get(`/api/cv/p2-site-${ts}`)).status()).toBe(200);
      expect((await anonCtx.request.get(`/api/share/${share.token}`)).status()).toBe(200);

      const delRes = await ctx.request.delete(`/api/documents/${doc1}`);
      expect(delRes.status()).toBe(200);
      const delBody = await delRes.json();
      expect(delBody.softDeleted).toBe(true);

      // Immediately hidden from active list, public CV, and public share link
      expect((await ctx.request.get(`/api/documents/${doc1}`)).status()).toBe(404);
      expect((await anonCtx.request.get(`/api/cv/p2-site-${ts}`)).status()).toBe(404);
      expect((await anonCtx.request.get(`/api/share/${share.token}`)).status()).toBe(404);

      const trashBody = await (await ctx.request.get("/api/documents?trash=1")).json();
      expect(trashBody.documents.map((d: any) => d.id)).toContain(doc1);

      // Restore from Trash -> immediately active again
      const restRes = await ctx.request.post(`/api/documents/${doc1}/restore`);
      expect(restRes.status()).toBe(200);
      expect((await anonCtx.request.get(`/api/cv/p2-site-${ts}`)).status()).toBe(200);
      expect((await anonCtx.request.get(`/api/share/${share.token}`)).status()).toBe(200);

      // Permanent delete removes row completely
      const permRes = await ctx.request.delete(`/api/documents/${doc1}?permanent=1`);
      expect(permRes.status()).toBe(200);
      expect(await prisma.document.findUnique({ where: { id: doc1 } })).toBeNull();

      // Schema v1 -> v2 automatic migration on read
      const doc2 = createdIds[1];
      await prisma.document.update({
        where: { id: doc2 },
        data: {
          schemaVersion: 1,
          contentJson: JSON.stringify({
            fullName: "Legacy Candidate",
            profession: "Staff Engineer",
            experience: [{ id: "e1", role: "Lead", company: "Acme", description: "• Shipped API\n• Cut latency 40%" }],
          }),
        },
      });
      const migratedRes = await (await ctx.request.get(`/api/documents/${doc2}`)).json();
      expect(migratedRes.document.schemaVersion).toBe(2);
      expect(migratedRes.document.content.name).toBe("Legacy Candidate");
      expect(migratedRes.document.content.role).toBe("Staff Engineer");
      expect(migratedRes.document.content.experience[0].bullets).toEqual(["Shipped API", "Cut latency 40%"]);

      // Version history lossless customLabels/headerFooter + strict 30-version pruning
      const doc3 = createdIds[2];
      const vSnap = await ctx.request.post(`/api/documents/${doc3}/versions`, {
        data: { label: "Golden Custom Labels" },
      });
      expect(vSnap.status()).toBe(201);
      const { version: goldenVer } = await vSnap.json();

      // Mutate customLabels & headerFooter
      const patchMut = await ctx.request.patch(`/api/documents/${doc3}`, {
        data: {
          customLabels: { experience: "Modified Label" },
          headerFooter: { headerText: "Changed", footerText: "", pageNumbering: "none" },
        },
      });
      expect(patchMut.status()).toBe(200);

      // Create 31 extra snapshots -> DB count must stay pruned at <= 30
      for (let k = 0; k < 31; k++) {
        const s = await ctx.request.post(`/api/documents/${doc3}/versions`, {
          data: { label: `Snap ${k}` },
        });
        expect(s.status()).toBe(201);
      }
      const dbVerCount = await prisma.documentVersion.count({ where: { documentId: doc3 } });
      expect(dbVerCount).toBeLessThanOrEqual(30);

      // Save another snapshot with distinct customLabels, mutate, then restore -> customLabels & headerFooter restored and count still <= 30
      await ctx.request.patch(`/api/documents/${doc3}`, {
        data: {
          customLabels: { experience: "Restorable Heading" },
          headerFooter: { headerText: "Header V2", footerText: "Footer V2", pageNumbering: "1-2-3" },
        },
      });
      const vKeep = await (await ctx.request.post(`/api/documents/${doc3}/versions`, {
        data: { label: "Keep Labels" },
      })).json();
      await ctx.request.patch(`/api/documents/${doc3}`, {
        data: { customLabels: { experience: "Overwritten" } },
      });

      const restoredDoc = await (
        await ctx.request.post(`/api/documents/${doc3}/versions/${vKeep.version.id}/restore`)
      ).json();
      expect(restoredDoc.document.customLabels.experience).toBe("Restorable Heading");
      expect(restoredDoc.document.headerFooter.headerText).toBe("Header V2");
      expect(await prisma.documentVersion.count({ where: { documentId: doc3 } })).toBeLessThanOrEqual(30);
      expect(goldenVer.id).toBeTruthy();
    } finally {
      await ctx.close();
      await anonCtx.close();
      await prisma.$disconnect();
    }
  });

  test("3. GDPR Right to Export & Right to Erasure (Cascade Delete)", async ({ browser }) => {
    ensureEnv();
    const prisma = new PrismaClient();
    const ts = Date.now();
    const email = `p2_gdpr_${ts}@farnavi.test`;
    const pass = "GdprPassword123!";
    const ctx = await browser.newContext();

    try {
      const reg = await ctx.request.post("/api/auth/register", {
        data: { name: "GDPR User", email, password: pass },
      });
      expect(reg.status()).toBe(201);
      const { user } = await reg.json();

      const docId = `gdpr-doc-${ts}`;
      expect((await ctx.request.post("/api/documents", { data: { id: docId, title: "My Private CV", seriesId: "12", content: { name: "GDPR User" } } })).status()).toBe(201);
      expect((await ctx.request.post(`/api/documents/${docId}/share`, { data: { active: true } })).status()).toBe(201);
      expect((await ctx.request.post("/api/tracker", { data: { title: "Engineer", company: "Acme" } })).status()).toBe(201);
      expect((await ctx.request.post("/api/interviews", { data: { title: "Engineer", company: "Acme" } })).status()).toBe(201);

      // GDPR Export contains all user data and NEVER exposes passwordHash
      const expRes = await ctx.request.get("/api/account/export");
      expect(expRes.status()).toBe(200);
      const expText = await expRes.text();
      expect(expText).not.toContain("passwordHash");
      const expJson = JSON.parse(expText);
      expect(expJson.account.email).toBe(email);
      expect(expJson.documents.length).toBe(1);
      expect(expJson.jobApplications.length).toBe(1);
      expect(expJson.interviewSessions.length).toBe(1);

      // Delete account guards: wrong confirm (400), wrong password (403)
      const badConfirm = await ctx.request.delete("/api/account", { data: { confirm: "NOPE", password: pass } });
      expect(badConfirm.status()).toBe(400);
      const badPass = await ctx.request.delete("/api/account", { data: { confirm: "DELETE", password: "WrongPassword" } });
      expect(badPass.status()).toBe(403);

      // Valid permanent erasure
      const delOk = await ctx.request.delete("/api/account", { data: { confirm: "DELETE", password: pass } });
      expect(delOk.status()).toBe(200);

      // Verify full DB cascade
      expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
      expect(await prisma.document.count({ where: { userId: user.id } })).toBe(0);
      expect(await prisma.documentVersion.count({ where: { documentId: docId } })).toBe(0);
      expect(await prisma.shareLink.count({ where: { documentId: docId } })).toBe(0);
      expect(await prisma.jobApplication.count({ where: { userId: user.id } })).toBe(0);
      expect(await prisma.interviewSession.count({ where: { userId: user.id } })).toBe(0);
      expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);

      // Session is immediately invalid
      expect((await ctx.request.get("/api/documents")).status()).toBe(401);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });
});
