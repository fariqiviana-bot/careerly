import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveLocalFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return pathToFileURL(c).href;
    }
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server" || specifier === "next/headers") {
      return nextResolve(`${specifier}.js`, context);
    }
    if (specifier.startsWith("@/")) {
      const target = resolveLocalFile(path.join(rootDir, specifier.slice(2)));
      if (target) return { url: target, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveLocalFile(path.resolve(parentDir, specifier));
      if (target) return { url: target, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { NextRequest } = await import("next/server");
const { POST: xrayPost } = await import("@/app/api/public/ats-xray/route");
const { runAtsXrayFromBuffer, MAX_XRAY_FILE_BYTES } = await import("@/lib/server/ats-xray");

const sampleResume = `
Faramarz Fariqi
Senior Full-Stack Engineer
faramarz@example.com | (555) 123-4567 | Newark, NJ

SUMMARY
Full-stack engineer with 6 years building TypeScript, React, Next.js, and PostgreSQL web platforms.

EXPERIENCE
Senior Software Engineer - Acme Cloud (2022 - Present)
- Built distributed billing webhooks in TypeScript and PostgreSQL, reducing failed renewals by 42%.
- Led migration to Next.js App Router across 14 product routes, cutting TTFB by 35%.

SKILLS
TypeScript, React, Next.js, PostgreSQL, Node.js, Docker
`;

// 1. No-login JSON paste X-Ray with JD matching
const jsonRes = await xrayPost(
  new NextRequest("http://localhost:3000/api/public/ats-xray", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "198.51.100.10",
    },
    body: JSON.stringify({
      text: sampleResume,
      jobDescription: "Looking for a Senior Full-Stack Engineer skilled in TypeScript, PostgreSQL, Next.js, and Kubernetes.",
    }),
  })
);
assert.equal(jsonRes.status, 200);
assert.equal(jsonRes.headers.get("cache-control"), "no-store");
const jsonData = await jsonRes.json();
assert.equal(jsonData.ok, true);
assert.equal(jsonData.report.parseHealth, "healthy");
assert.ok(jsonData.report.overallScore > 0);
assert.ok(jsonData.report.rawExtractedText.includes("Faramarz Fariqi"));
assert.ok(jsonData.report.jobMatch);
assert.ok(jsonData.report.jobMatch.matchedHard.some((s) => /typescript/i.test(s)));
console.log("[PASS] 1. No-login JSON ATS X-Ray returned healthy parse, rawExtractedText, and JD match");

// 2. TXT buffer upload & unsupported binary rejection
const txtReport = await runAtsXrayFromBuffer({
  buffer: Buffer.from(sampleResume, "utf8"),
  fileName: "resume.txt",
  mimeType: "text/plain",
});
assert.equal(txtReport.sourceType, "txt");
assert.equal(txtReport.parseHealth, "healthy");

let unsupportedErr = null;
try {
  await runAtsXrayFromBuffer({
    buffer: Buffer.from("MZ_FAKE_EXE", "utf8"),
    fileName: "malware.exe",
    mimeType: "application/octet-stream",
  });
} catch (err) {
  unsupportedErr = err;
}
assert.equal(unsupportedErr?.code, "UNSUPPORTED_FILE_TYPE");
console.log("[PASS] 2. TXT buffer parsed cleanly and unsupported binary rejected");

// 3. Oversized Content-Length returns 413
const bigRes = await xrayPost(
  new NextRequest("http://localhost:3000/api/public/ats-xray", {
    method: "POST",
    headers: {
      "Content-Type": "multipart/form-data; boundary=---abc",
      "Content-Length": String(MAX_XRAY_FILE_BYTES + 200_000),
      "x-forwarded-for": "198.51.100.11",
    },
    body: "small",
  })
);
assert.equal(bigRes.status, 413);
console.log("[PASS] 3. Oversized upload pre-rejected with HTTP 413");
console.log("ALL D1 PUBLIC ATS X-RAY VERIFICATION CHECKS PASSED.");
