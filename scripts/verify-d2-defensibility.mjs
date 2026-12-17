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
const { buildInterviewDefensibilitySheet, extractPlaceholdersToFill } = await import(
  "@/lib/server/interview-defensibility"
);
const { POST: defensibilityPost } = await import("@/app/api/ai/defensibility/route");

// 1. Deterministic sheet generation & placeholder detection
assert.deepEqual(
  extractPlaceholdersToFill("Cut latency by [X%] across [N] services and saved [$X]"),
  ["[X%]", "[N]", "[$X]"]
);

const sheet = buildInterviewDefensibilitySheet({
  jobTitle: "Staff Platform Engineer",
  company: "Linear",
  proposals: [
    {
      id: "prop-1",
      sourceItemId: "exp-1",
      target: "bullet",
      label: "Experience Bullet",
      before: "Maintained billing webhooks.",
      after: "Rebuilt billing webhooks in TypeScript, cutting failed renewals by [X%] across [N] accounts.",
    },
    {
      id: "prop-2",
      sourceItemId: "skills",
      target: "skills",
      label: "Skills",
      before: "Postgres, JS",
      after: "PostgreSQL, TypeScript",
      addedSkills: ["PostgreSQL"],
    },
  ],
  transferableSkills: [
    {
      jdRequirement: "Terraform IaC",
      sourceItemId: "exp-1",
      sourceEvidence: "Docker Compose & AWS CDK deployments",
      transferRationale: "both model declarative cloud infrastructure",
      suggestedRewrite: "Managed declarative cloud infrastructure.",
    },
  ],
  criticalGaps: [
    {
      keyword: "Kubernetes",
      reason: "Not present in resume",
      category: "hard_skill",
    },
  ],
});

assert.equal(sheet.summary.totalChanges, 2);
assert.equal(sheet.summary.metricsToVerifyCount, 2);
assert.equal(sheet.summary.transferableCount, 1);
assert.equal(sheet.summary.gapCount, 1);
assert.deepEqual(sheet.defendChanges[0].placeholdersToFill, ["[X%]", "[N]"]);
assert.ok(sheet.gapHonestyScripts[0].honestPivotScript.includes("Kubernetes"));
console.log("[PASS] 1. Interview Defensibility Sheet unit logic & placeholder tracking passed");

// 2. Unauthenticated request to /api/ai/defensibility fails closed (401)
const unauthRes = await defensibilityPost(
  new NextRequest("http://localhost:3000/api/ai/defensibility", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ proposals: [] }),
  })
);
assert.equal(unauthRes.status, 401);
console.log("[PASS] 2. Unauthenticated POST /api/ai/defensibility returns 401");
console.log("ALL D2 INTERVIEW DEFENSIBILITY VERIFICATION CHECKS PASSED.");
