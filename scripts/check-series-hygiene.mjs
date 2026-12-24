#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const SCAN_DIRS = ["app", "components"];
const EXCLUDED_PREFIXES = ["components/render/"];
const SCAN_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mdx",
  ".md",
  ".json",
  ".css",
  ".html",
]);

const SERIES_RE = /\b(?:series\s*\d+|all\s*\d+\s*series|\d+\s*(?:free\s+|recruiter-tested\s+)?series|free\s*series|(?:locked|pro|template|recruiter-tested)\s+series)\b|\bseries\s*(?:\$\{|\{)/i;

const toPosix = (p) => p.replace(/\\/g, "/");
const reportOnly = process.argv.includes("--report-only");
const rootFlagIdx = process.argv.indexOf("--root"); const rootEq = process.argv.find((a) => a.startsWith("--root=")); const root = rootEq ? path.resolve(rootEq.slice("--root=".length)) : (rootFlagIdx !== -1 && process.argv[rootFlagIdx + 1] ? path.resolve(process.argv[rootFlagIdx + 1]) : process.cwd());

function isExcluded(relPosix) {
  return EXCLUDED_PREFIXES.some((prefix) => relPosix.startsWith(prefix));
}

function walk(dirAbs) {
  if (!fs.existsSync(dirAbs)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dirAbs, entry.name);
    const rel = toPosix(path.relative(root, full));
    if (entry.isDirectory()) {
      if (!isExcluded(`${rel}/`)) files.push(...walk(full));
    } else if (entry.isFile()) {
      if (!isExcluded(rel) && SCAN_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        files.push(rel);
      }
    }
  }
  return files;
}

function scanFile(relPosix) {
  const lines = fs.readFileSync(path.join(root, relPosix), "utf8").split(/\r?\n/);
  const hits = [];
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) continue;

    if (inBlockComment) {
      const endIdx = trimmed.indexOf("*/");
      if (endIdx !== -1) {
        inBlockComment = false;
        const remainder = trimmed.slice(endIdx + 2).replace(/^\}/, "").trim();
        if (remainder && SERIES_RE.test(remainder)) {
          hits.push({ file: relPosix, line: i + 1, snippet: trimmed.slice(0, 140) });
        }
      }
      continue;
    }

    if (trimmed.startsWith("//") || /^\*(\s|$)/.test(trimmed)) continue;

    if (trimmed.startsWith("/*") || trimmed.startsWith("{/*")) {
      const endIdx = trimmed.indexOf("*/");
      if (endIdx === -1) {
        inBlockComment = true;
        continue;
      }
      const remainder = trimmed.slice(endIdx + 2).replace(/^\}/, "").trim();
      if (!remainder) continue;
      if (SERIES_RE.test(remainder)) {
        hits.push({ file: relPosix, line: i + 1, snippet: trimmed.slice(0, 140) });
      }
      continue;
    }

    if (SERIES_RE.test(raw)) {
      hits.push({ file: relPosix, line: i + 1, snippet: trimmed.slice(0, 140) });
    }
  }

  return hits;
}

const files = SCAN_DIRS.flatMap((dir) => walk(path.join(root, dir))).sort((a, b) =>
  a < b ? -1 : a > b ? 1 : 0
);

const violations = files.flatMap(scanFile);

for (const v of violations) {
  console.log(`${v.file}:${v.line}: ${v.snippet}`);
}

const mode = reportOnly ? "REPORT-ONLY" : "STRICT";
console.log(`\n[${mode}] Series hygiene check: ${violations.length} violation(s) across ${files.length} file(s).`);

if (violations.length > 0 && !reportOnly) {
  process.exit(1);
}
process.exit(0);
