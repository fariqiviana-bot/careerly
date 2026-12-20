#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

const EXPLICIT_TIER0_FILES = [
  "app/(marketing)/page.tsx",
  "app/(marketing)/layout.tsx",
  "components/marketing/landing-page.tsx",
  "components/marketing/silk-ribbon-webgl.tsx",
  "app/farnavi-ds.css",
  "app/globals.css",
  "app/(app)/layout.tsx",
  "app/(app)/dashboard/page.tsx",
  "app/app-ui.css",
  "design/dashboard-kit/tokens/app-tokens.css",
  "components/app-shell.tsx",
];

const DASHBOARD_DIR = "components/dashboard";

const TOKEN_CHECKS = [
  {
    group: ".fnv-ds",
    file: "app/farnavi-ds.css",
    tokens: [
      "--fnv-ivory: #f8f4ec;",
      "--fnv-forest: #2e4636;",
      '--fnv-font-serif: "Fraunces", Georgia, "Times New Roman", serif;',
      '--fnv-font-sans: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;',
    ],
  },
  {
    group: ".app-v5",
    file: "design/dashboard-kit/tokens/app-tokens.css",
    tokens: [
      "--app-bg: #F1F3F1;",
      "--app-bg-wash-1: #E2EEE5;",
      "--app-bg-wash-2: #E7E3F3;",
      "--app-forest: #2E4636;",
      "--app-ink: #101813;",
    ],
  },
  {
    group: ".app-v5",
    file: "app/globals.css",
    tokens: [
      "--app-bg: #F1F3F1;",
      "--app-bg-wash-1: #E2EEE5;",
      "--app-bg-wash-2: #E7E3F3;",
      "--app-forest: #2E4636;",
      "--app-ink: #101813;",
    ],
  },
];

const toPosix = (p) => p.replace(/\\/g, "/");

function parseArgs(argv) {
  const opts = {
    writeBaseline: false,
    allowAdditive: new Set(),
    root: process.cwd(),
    baseline: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write-baseline") {
      opts.writeBaseline = true;
    } else if (arg === "--allow-additive" && argv[i + 1]) {
      for (const f of argv[++i].split(",")) {
        if (f.trim()) opts.allowAdditive.add(toPosix(f.trim()));
      }
    } else if (arg.startsWith("--allow-additive=")) {
      for (const f of arg.slice("--allow-additive=".length).split(",")) {
        if (f.trim()) opts.allowAdditive.add(toPosix(f.trim()));
      }
    } else if (arg === "--root" && argv[i + 1]) {
      opts.root = path.resolve(argv[++i]);
    } else if (arg.startsWith("--root=")) {
      opts.root = path.resolve(arg.slice("--root=".length));
    } else if (arg === "--baseline" && argv[i + 1]) {
      opts.baseline = path.resolve(argv[++i]);
    } else if (arg.startsWith("--baseline=")) {
      opts.baseline = path.resolve(arg.slice("--baseline=".length));
    }
  }

  if (!opts.baseline) {
    opts.baseline = path.join(opts.root, "scripts", "tier0-baseline.json");
  }
  return opts;
}

function walkFiles(dirAbs, rootAbs) {
  if (!fs.existsSync(dirAbs)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rootAbs));
    } else if (entry.isFile()) {
      results.push(toPosix(path.relative(rootAbs, full)));
    }
  }
  return results;
}

function collectTier0Files(rootAbs) {
  const dashboardFiles = walkFiles(path.join(rootAbs, DASHBOARD_DIR), rootAbs);
  const combined = new Set([...EXPLICIT_TIER0_FILES, ...dashboardFiles]);
  return [...combined].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function readNormalized(absPath) {
  return fs.readFileSync(absPath, "utf8").replace(/\r\n/g, "\n");
}

function sha256File(absPath) {
  return crypto.createHash("sha256").update(readNormalized(absPath), "utf8").digest("hex");
}

function getHeadCommit(rootAbs) {
  try {
    return execSync("git rev-parse HEAD", { cwd: rootAbs, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function checkTokens(rootAbs) {
  const errors = [];
  for (const check of TOKEN_CHECKS) {
    const abs = path.join(rootAbs, check.file);
    if (!fs.existsSync(abs)) {
      errors.push(`MISSING token file for ${check.group}: ${check.file}`);
      continue;
    }
    const text = readNormalized(abs);
    for (const token of check.tokens) {
      if (!text.includes(token)) {
        errors.push(`TOKEN DRIFT (${check.group}) in ${check.file}: missing verbatim "${token}"`);
      }
    }
  }
  return errors;
}

function writeBaseline(opts) {
  const files = collectTier0Files(opts.root);
  const missing = files.filter((rel) => !fs.existsSync(path.join(opts.root, rel)));
  if (missing.length > 0) {
    console.error("Cannot write baseline. Missing Tier 0 files:");
    for (const m of missing) console.error(`  - ${m}`);
    process.exit(1);
  }

  const hashes = {};
  for (const rel of files) {
    hashes[rel] = sha256File(path.join(opts.root, rel));
  }

  const payload = {
    commit: getHeadCommit(opts.root),
    lineEndingNormalization: "LF",
    fileCount: files.length,
    files: hashes,
  };

  fs.mkdirSync(path.dirname(opts.baseline), { recursive: true });
  fs.writeFileSync(opts.baseline, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(
    `[OK] Wrote ${toPosix(path.relative(opts.root, opts.baseline))} (${files.length} files, commit ${payload.commit.slice(0, 7)}).`
  );
}

function verify(opts) {
  if (!fs.existsSync(opts.baseline)) {
    console.error(`Baseline not found at ${opts.baseline}. Run with --write-baseline first.`);
    process.exit(1);
  }

  const baseline = JSON.parse(fs.readFileSync(opts.baseline, "utf8"));
  const expectedFiles = baseline.files || {};
  const errors = [];
  const warnings = [];

  for (const [rel, expectedHash] of Object.entries(expectedFiles)) {
    const abs = path.join(opts.root, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`MISSING Tier 0 file: ${rel}`);
      continue;
    }
    const actualHash = sha256File(abs);
    if (actualHash !== expectedHash) {
      if (opts.allowAdditive.has(toPosix(rel))) {
        warnings.push(`ALLOWED additive hash change: ${rel}`);
      } else {
        errors.push(`HASH DRIFT: ${rel} (expected ${expectedHash}, actual ${actualHash})`);
      }
    }
  }

  const currentDashboardFiles = walkFiles(path.join(opts.root, DASHBOARD_DIR), opts.root);
  for (const rel of currentDashboardFiles) {
    if (!(rel in expectedFiles)) {
      if (opts.allowAdditive.has(rel)) {
        warnings.push(`ALLOWED new dashboard file: ${rel}`);
      } else {
        errors.push(`UNTRACKED Tier 0 dashboard file: ${rel}`);
      }
    }
  }

  errors.push(...checkTokens(opts.root));

  for (const w of warnings) console.warn(`[WARN] ${w}`);

  if (errors.length > 0) {
    console.error(`[FAIL] Tier 0 freeze check failed (${errors.length} issue(s)):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  const totalTokens = TOKEN_CHECKS.reduce((sum, c) => sum + c.tokens.length, 0);
  console.log(
    `[PASS] Tier 0 freeze check clean (${Object.keys(expectedFiles).length} files verified, ${totalTokens} token assertions passed, baseline ${String(baseline.commit).slice(0, 7)}).`
  );
  process.exit(0);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.writeBaseline) {
  writeBaseline(opts);
} else {
  verify(opts);
}
