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
    `${basePath}.json`,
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

const policy = await import(pathToFileURL(path.join(rootDir, "lib/billing/plan-policy.ts")).href);
const billingEnt = await import(pathToFileURL(path.join(rootDir, "lib/billing/entitlements.ts")).href);
const serverEnt = await import(pathToFileURL(path.join(rootDir, "lib/server/entitlements.ts")).href);
const { FEATURES } = await import(pathToFileURL(path.join(rootDir, "lib/billing/features.ts")).href);

// 1. Browser-and-server purity check for lib/billing/plan-policy.ts
const policySource = fs.readFileSync(path.join(rootDir, "lib/billing/plan-policy.ts"), "utf8");
assert.ok(
  !/from\s+["'](node:|@prisma\/client|@\/lib\/server)/.test(policySource),
  "lib/billing/plan-policy.ts must have zero node:*, Prisma, or @/lib/server imports"
);
console.log("[PASS] 1. lib/billing/plan-policy.ts is browser-and-server pure (zero node:*/Prisma/server imports)");

// 2. Single-source runtime constant parity across policy, billing/entitlements, and server/entitlements
assert.deepEqual(policy.PLAN_PRICING, {
  freeUsd: 0,
  monthlyProUsd: 12,
  pass30dUsd: 15,
  pass90dUsd: 39,
  pass30dDays: 30,
  pass90dDays: 90,
  refundWindowDays: 14,
});
assert.equal(policy.FREE_MAX_RESUMES, 1);
assert.equal(policy.FREE_MAX_COVER_LETTERS, 1);
assert.equal(policy.FREE_MAX_DOCUMENTS, 2);
assert.equal(policy.FREE_TEMPLATE_COUNT, 3);
assert.equal(policy.PRO_TEMPLATE_COUNT, 5);
assert.equal(policy.TOTAL_TEMPLATE_COUNT, 8);
assert.equal(policy.FREE_AI_REWRITES_LIMIT, 5);
assert.equal(policy.FREE_SEMANTIC_AUDITS_LIMIT, 3);
assert.equal(policy.FREE_VISION_IMPORTS_LIMIT, 2);
assert.equal(policy.PRO_VISION_IMPORTS_MONTHLY_LIMIT, 20);
assert.equal(policy.TRIAL_DAYS, 7);
assert.deepEqual(policy.AI_WORDS, { free: 0, trial: 2000, pro: 20000 });
assert.equal(policy.PDF_WATERMARK_ON_FREE_TEMPLATES, false);

assert.equal(billingEnt.TRIAL_DAYS, policy.TRIAL_DAYS);
assert.deepEqual(billingEnt.AI_WORDS, policy.AI_WORDS);
assert.equal(billingEnt.PDF_WATERMARK_ON_FREE_TEMPLATES, policy.PDF_WATERMARK_ON_FREE_TEMPLATES);

assert.equal(serverEnt.FREE_MAX_RESUMES, policy.FREE_MAX_RESUMES);
assert.equal(serverEnt.FREE_MAX_COVER_LETTERS, policy.FREE_MAX_COVER_LETTERS);
assert.equal(serverEnt.FREE_MAX_DOCUMENTS, policy.FREE_MAX_DOCUMENTS);
assert.equal(serverEnt.FREE_AI_REWRITES_LIMIT, policy.FREE_AI_REWRITES_LIMIT);
assert.equal(serverEnt.FREE_SEMANTIC_AUDITS_LIMIT, policy.FREE_SEMANTIC_AUDITS_LIMIT);
assert.equal(serverEnt.FREE_VISION_IMPORTS_LIMIT, policy.FREE_VISION_IMPORTS_LIMIT);
assert.equal(serverEnt.PRO_VISION_IMPORTS_MONTHLY_LIMIT, policy.PRO_VISION_IMPORTS_MONTHLY_LIMIT);
assert.equal(serverEnt.ENTITLEMENT_POLICY.pdfWatermarkOnFreeTemplates, false);
assert.equal(serverEnt.ENTITLEMENT_POLICY.free.aiRewrites, 5);
assert.equal(serverEnt.ENTITLEMENT_POLICY.free.semanticAudits, 3);
assert.equal(serverEnt.ENTITLEMENT_POLICY.free.visionImports, 2);
assert.equal(serverEnt.ENTITLEMENT_POLICY.pro.aiWordsPerCycle, 20000);
console.log("[PASS] 2. Runtime constants match 1:1 across plan-policy, billing/entitlements, and server/entitlements");

// 3. Negative / Edge-Case Drift Proof: Free exportPdf watermark:false + FEATURES copy alignment + AI dual-layer check
const freeEnt = billingEnt.resolveEntitlements(billingEnt.freeAccount(), Date.now());
assert.equal(freeEnt.tier, "free");
assert.equal(freeEnt.can.exportPdf, true, "Free account must be able to export PDF");
assert.equal(freeEnt.pdfBranding, null, "Free account exportPdf must return pdfBranding === null (watermark: false)");
assert.equal(freeEnt.aiWordsQuota, 0, "AI_WORDS.free must remain 0 for Pro streaming gating");
assert.equal(policy.AI_WORDS.free, 0);
assert.equal(policy.FREE_AI_REWRITES_LIMIT, 5);

assert.ok(
  FEATURES.exportPdf.reason.toLowerCase().includes("watermark-free"),
  `FEATURES.exportPdf.reason must mention watermark-free: ${FEATURES.exportPdf.reason}`
);
assert.ok(
  !/small\s+farnavi\s+mark|include\s+a.*farnavi\s+mark/i.test(FEATURES.exportPdf.reason),
  `FEATURES.exportPdf.reason must not claim a Farnavi PDF mark: ${FEATURES.exportPdf.reason}`
);
assert.ok(
  FEATURES.removeBranding.reason.toLowerCase().includes("watermark-free") &&
    !/from\s+your\s+pdf/i.test(FEATURES.removeBranding.reason),
  `FEATURES.removeBranding.reason must align with watermark-free PDFs: ${FEATURES.removeBranding.reason}`
);
assert.ok(
  FEATURES.aiWriting.reason.includes(String(policy.FREE_AI_REWRITES_LIMIT)) &&
    FEATURES.aiWriting.reason.includes(policy.PRO_AI_WORDS_FORMATTED),
  `FEATURES.aiWriting.reason must clearly state both Free rewrites (5) and Pro word quota (20,000): ${FEATURES.aiWriting.reason}`
);
console.log("[PASS] 3. Free resolveEntitlements(exportPdf -> watermark:false) & FEATURES.* copy have zero contradiction; AI_WORDS.free=0 & FREE_AI_REWRITES_LIMIT=5");

// 4. Verify all required consumers import from plan-policy
const requiredConsumers = [
  "lib/billing/entitlements.ts",
  "lib/billing/features.ts",
  "lib/server/entitlements.ts",
  "components/marketing/pricing-view.tsx",
  "components/marketing/landing-page.tsx",
  "components/editor/export-overlays.tsx",
  "components/ds/primitives.tsx",
  "app/(marketing)/pricing/page.tsx",
];
for (const rel of requiredConsumers) {
  const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
  assert.ok(
    src.includes("plan-policy"),
    `Expected ${rel} to import constants from plan-policy`
  );
}
console.log(`[PASS] 4. All ${requiredConsumers.length} backend & UI consumers import from lib/billing/plan-policy.ts`);

// 5. Static repo-wide contradiction scan across app/, components/, lib/
const FORBIDDEN_PATTERNS = [
  { name: "1 semantic JD scan", regex: /\b1\s+semantic(\s+jd)?\s+scan\b/i },
  { name: "1 JD scan", regex: /\b1\s+jd\s+scan\b/i },
  { name: "1 free scan", regex: /\b1\s+free\s+scan\b/i },
  { name: "small Farnavi mark", regex: /small\s+farnavi\s+mark/i },
  { name: "include a Farnavi mark", regex: /include\s+a[^.\n]*farnavi\s+mark/i },
  { name: "removes Farnavi mark from PDF", regex: /removes\s+the\s+farnavi\s+mark\s+from\s+your\s+pdf/i },
];

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = [
  ...walkFiles(path.join(rootDir, "app")),
  ...walkFiles(path.join(rootDir, "components")),
  ...walkFiles(path.join(rootDir, "lib")),
];

const violations = [];
for (const file of files) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push(`${path.relative(rootDir, file)}:${idx + 1} [${rule.name}] -> ${line.trim()}`);
      }
    }
  });
}

assert.equal(
  violations.length,
  0,
  `Copy-to-code contradictions found:\n${violations.join("\n")}`
);
console.log(`[PASS] 5. Static contradiction scan passed across ${files.length} files in app/, components/, lib/ (0 matches)`);
console.log("ALL P0-1 COPY-TO-CODE PARITY CHECKS PASSED.");
process.exit(0);
