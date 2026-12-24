#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const PORT = 3098;
const BASE = "http://127.0.0.1:" + PORT;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "farnavi-sec1-"));
const dbFile = path.join(tmpDir, "sec1.db");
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
  ADMIN_API_SECRET: "sec1_admin_secret_at_least_24_chars_long_9911",
  CRON_SECRET: "sec1_cron_secret_distinct_24_chars_long_8822",
  ALLOW_DEMO_AUTH: "false",
};

execSync("npx prisma db push --skip-generate --accept-data-loss", { env, stdio: "pipe" });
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
  throw new Error("Server failed to boot:\n" + serverLogs);
}

async function buildDocxBuffer(entries) {
  const zip = new JSZip();
  for (const [k, v] of Object.entries(entries)) {
    zip.file(k, v, { compression: "DEFLATE", compressionOptions: { level: 9 } });
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
}

async function uploadDocx(cookie, buf, filename) {
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), filename);
  return fetch(BASE + "/api/import/parse", {
    method: "POST",
    headers: { Cookie: cookie, Origin: BASE },
    body: fd,
  });
}

try {
  await waitForServer();

  const email = "sec1_" + Date.now() + "@example.com";
  const rReg = await fetch(BASE + "/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ name: "Sec1 Tester", email, password: "StrongPassword8!" }),
  });
  assert.equal(rReg.status, 201);
  const m = (rReg.headers.get("set-cookie") || "").match(/farnavi_session=([^;]+)/);
  assert.ok(m, "Session cookie required");
  const cookie = "farnavi_session=" + m.at(1);

  // 1A: Zip Bomb with 12 headers (> MAX_DOCX_HEADER_FILES)
  const manyHeaders = { "word/document.xml": "<w:document><w:body><w:p><w:r><w:t>Hello World Resume Text</w:t></w:r></w:p></w:body></w:document>" };
  for (let i = 1; i <= 12; i++) {
    manyHeaders["word/header" + i + ".xml"] = "<w:hdr><w:p><w:r><w:t>Header " + i + "</w:t></w:r></w:p></w:hdr>";
  }
  const bufMany = await buildDocxBuffer(manyHeaders);
  const t0 = Date.now();
  const [rMany, rHealth1] = await Promise.all([uploadDocx(cookie, bufMany, "many-headers.docx"), fetch(BASE + "/api/health")]);
  const elapsedMany = Date.now() - t0;
  assert.equal(rMany.status, 413, "Expected 413 for >8 header XMLs, got " + rMany.status);
  assert.equal(rHealth1.status, 200);
  assert.ok(elapsedMany < 3000, "Too slow: " + elapsedMany + "ms");
  console.log("[PASS 1] DOCX >8 headers rejected with 413 in " + elapsedMany + "ms (health=200)");

  // 1B: Cumulative Zip Bomb (3 headers x 1.8MB = 5.4MB uncompressed, tiny compressed)
  const hugeChunk = "<w:p><w:r><w:t>" + "A".repeat(1800000) + "</w:t></w:r></w:p>";
  const bufBomb = await buildDocxBuffer({
    "word/header1.xml": "<w:hdr>" + hugeChunk + "</w:hdr>",
    "word/header2.xml": "<w:hdr>" + hugeChunk + "</w:hdr>",
    "word/header3.xml": "<w:hdr>" + hugeChunk + "</w:hdr>",
    "word/document.xml": "<w:document><w:body><w:p><w:r><w:t>Alex Rivera Engineer</w:t></w:r></w:p></w:body></w:document>",
  });
  assert.ok(bufBomb.length < 50000, "Compressed bomb should be <50KB, got " + bufBomb.length);
  const t1 = Date.now();
  const [rBomb, rHealth2] = await Promise.all([uploadDocx(cookie, bufBomb, "bomb.docx"), fetch(BASE + "/api/health")]);
  const elapsedBomb = Date.now() - t1;
  assert.equal(rBomb.status, 413, "Expected 413 for cumulative 5.4MB zip bomb, got " + rBomb.status);
  assert.equal(rHealth2.status, 200);
  assert.ok(elapsedBomb < 3000, "Zip bomb stalled server: " + elapsedBomb + "ms");
  console.log("[PASS 2] Cumulative 5.4MB DOCX zip bomb (" + bufBomb.length + "B zip) rejected with 413 in " + elapsedBomb + "ms (health=200)");

  // 1C: Normal valid DOCX still parses with 200
  const bufValid = await buildDocxBuffer({
    "word/document.xml": "<w:document><w:body><w:p><w:r><w:t>Alex Rivera - Senior Software Engineer</w:t></w:r></w:p><w:p><w:r><w:t>Experience: Built distributed APIs at Acme Corp from 2022 to 2026.</w:t></w:r></w:p></w:body></w:document>",
  });
  const rValid = await uploadDocx(cookie, bufValid, "valid.docx");
  assert.equal(rValid.status, 200, "Valid DOCX should return 200, got " + rValid.status);
  console.log("[PASS 3] Legitimate DOCX still parses cleanly with HTTP 200");

  // 2A: Free user creates 1 resume + 3 resignation docs
  const rRes1 = await fetch(BASE + "/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
    body: JSON.stringify({ id: "sec1-res-1", type: "resume", title: "My Resume", seriesId: "11", content: { name: "Alex" } }),
  });
  assert.ok(rRes1.status === 200 || rRes1.status === 201);
  for (let i = 1; i <= 3; i++) {
    const rOther = await fetch(BASE + "/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
      body: JSON.stringify({ id: "sec1-other-" + i, type: "resignation", title: "Letter " + i, seriesId: "11", content: { name: "Alex" } }),
    });
    assert.ok(rOther.status === 200 || rOther.status === 201);
  }

  // 2B: Concurrent PATCH type->resume on all 3 resignation docs must ALL be blocked with 403 PAYWALL_LIMIT_REACHED
  const patchResults = await Promise.all(Array.of(1, 2, 3).map((i) =>
    fetch(BASE + "/api/documents/sec1-other-" + i, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
      body: JSON.stringify({ type: "resume" }),
    })
  ));
  for (const r of patchResults) {
    assert.equal(r.status, 403, "PATCH type->resume must be blocked with 403, got " + r.status);
    const j = await r.json();
    assert.equal(j.code, "PAYWALL_LIMIT_REACHED");
  }
  console.log("[PASS 4] Concurrent PATCH type->resume bypass blocked (3/3 returned 403 PAYWALL_LIMIT_REACHED)");

  // 2C: POST upsert type->resume on existing resignation doc must also be blocked with 403
  const rPostMut = await fetch(BASE + "/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
    body: JSON.stringify({ id: "sec1-other-1", type: "resume", title: "Bypass", seriesId: "11", content: { name: "Alex" } }),
  });
  assert.equal(rPostMut.status, 403);
  assert.equal((await rPostMut.json()).code, "PAYWALL_LIMIT_REACHED");
  console.log("[PASS 5] POST upsert type->resume bypass blocked with 403 PAYWALL_LIMIT_REACHED");

  // 2D: Concurrent PATCH type->cover on 2 resignation docs: exactly 1 succeeds, 1 blocked with 403
  const coverRes = await Promise.all(Array.of(1, 2).map((i) =>
    fetch(BASE + "/api/documents/sec1-other-" + i, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
      body: JSON.stringify({ type: "cover" }),
    })
  ));
  const statuses = coverRes.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 403], "Expected exactly one 200 and one 403 for concurrent type->cover, got " + JSON.stringify(statuses));
  console.log("[PASS 6] Concurrent PATCH type->cover atomic cap verified ([200, 403])");

  // 2E: Normal autosave PATCH on existing resume still succeeds with 200
  const rSave = await fetch(BASE + "/api/documents/sec1-res-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
    body: JSON.stringify({ title: "My Updated Resume" }),
  });
  assert.equal(rSave.status, 200);
  console.log("[PASS 7] Normal resume PATCH autosave unaffected (HTTP 200)");

  console.log("\n=== ALL 7/7 SEC-1 ADVERSARIAL PROBES PASSED ===");
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
