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

const {
  isPrivateOrReservedIp,
  classifyJobUrl,
  assertHostResolvesPublicOnly,
  extractJsonLdJobPosting,
  htmlToCleanJobText,
} = await import("@/lib/server/job-parser");

// 1. SSRF & private/reserved IP checks
for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "::ffff:127.0.0.1", "fe80::1"]) {
  assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be private/reserved`);
}
for (const ip of ["104.16.132.229", "151.101.1.69", "2606:4700::6810:84e5"]) {
  assert.equal(isPrivateOrReservedIp(ip), false, `Expected ${ip} to be public`);
}

assert.equal(classifyJobUrl("http://boards.greenhouse.io/acme/jobs/1").code, "SSRF_BLOCKED");
assert.equal(classifyJobUrl("https://user:pass@boards.greenhouse.io/acme/jobs/1").code, "SSRF_BLOCKED");
assert.equal(classifyJobUrl("https://127.0.0.1/jobs/1").code, "SSRF_BLOCKED");
assert.equal(classifyJobUrl("https://www.linkedin.com/jobs/view/123").code, "CLOSED_BOARD");
assert.equal(classifyJobUrl("https://evil.example.com/jobs/1").code, "UNSUPPORTED_HOST");
assert.equal(classifyJobUrl("https://boards.greenhouse.io/acme/jobs/123").ok, true);
console.log("[PASS] 1. SSRF IP & URL classification gates passed");

// 2. Mixed public+private DNS lookup must fail closed (rebinding defense)
const mixedDns = await assertHostResolvesPublicOnly("boards.greenhouse.io", async () => [
  { address: "104.16.132.229", family: 4 },
  { address: "127.0.0.1", family: 4 },
]);
assert.equal(mixedDns.ok, false);

const publicDns = await assertHostResolvesPublicOnly("boards.greenhouse.io", async () => [
  { address: "104.16.132.229", family: 4 },
]);
assert.equal(publicDns.ok, true);
assert.equal(publicDns.address, "104.16.132.229");
assert.equal(publicDns.family, 4);
console.log("[PASS] 2. DNS-pinning helper rejects mixed private/public records and pins public IP");

// 3. JSON-LD JobPosting extraction (@graph + TELECOMMUTE + thin SPA shell)
const spaHtml = `
<!doctype html>
<html>
<head>
  <title>Careers</title>
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Organization", "name": "Acme Corp" },
        {
          "@type": "JobPosting",
          "title": "Senior Backend Engineer",
          "hiringOrganization": { "@type": "Organization", "name": "Acme Corp" },
          "jobLocationType": "TELECOMMUTE",
          "employmentType": "FULL_TIME",
          "baseSalary": { "currency": "USD", "value": { "minValue": 160000, "maxValue": 200000 } },
          "description": "<p>Build distributed APIs in <strong>TypeScript</strong> and PostgreSQL.</p><ul><li>Own reliability</li></ul>"
        }
      ]
    }
  </script>
</head>
<body><div id="root">Loading...</div></body>
</html>
`;

const ld = extractJsonLdJobPosting(spaHtml);
assert.ok(ld);
assert.equal(ld.title, "Senior Backend Engineer");
assert.equal(ld.company, "Acme Corp");
assert.equal(ld.location, "Remote");
assert.equal(ld.employmentType, "FULL_TIME");
assert.equal(ld.salary, "USD 160000-200000");
assert.ok(ld.description.includes("Build distributed APIs in TypeScript and PostgreSQL."));

const cleaned = htmlToCleanJobText(spaHtml);
assert.equal(cleaned.pageTitle, "Senior Backend Engineer");
assert.ok(cleaned.text.includes("Build distributed APIs in TypeScript and PostgreSQL."));
assert.equal(cleaned.structuredJobPosting?.company, "Acme Corp");
console.log("[PASS] 3. JSON-LD @graph JobPosting extraction & SPA fallback passed");
console.log("ALL P1-3 JOB CLIPPER VERIFICATION CHECKS PASSED.");
