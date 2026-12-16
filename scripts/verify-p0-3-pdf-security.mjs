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
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const raw = fs.readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: `export default ${raw};`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { NextRequest } = await import("next/server");
const {
  MAX_PDF_EXPORT_BYTES,
  checkPdfPayloadSize,
  validatePdfExportEntitlements,
} = await import("@/lib/server/pdf-export-guard");
const {
  PDF_RENDER_SECRET_HEADER,
  createPdfRenderToken,
  consumePdfRenderToken,
  getPdfRenderInternalSecret,
  verifyPdfRenderInternalSecret,
} = await import("@/lib/server/pdf-render-store");
const {
  isAllowedPdfDataUri,
  decidePdfRouteAction,
} = await import("@/lib/server/pdf-renderer");
const { GET: snapshotGet } = await import("@/app/api/export/pdf/snapshot/[token]/route");

function makeUser(overrides = {}) {
  return {
    id: "usr_p0_3_test",
    email: "p0_3@verify.farnavi.local",
    name: "Verify User",
    plan: "free",
    trialStartedAt: null,
    trialEndsAt: null,
    proUntil: null,
    entitlementExpiresAt: null,
    aiWordsUsed: 0,
    entitlementOverridesJson: null,
    ...overrides,
  };
}

const freeUser = makeUser({ plan: "free" });
const futureIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const pass30User = makeUser({
  plan: "pass_30d",
  proUntil: futureIso,
  entitlementExpiresAt: futureIso,
});

// 1. Oversized (>4 MB) payload guard rejects with 413 (both Content-Length and rawText)
const overHeader = checkPdfPayloadSize({
  contentLengthHeader: String(MAX_PDF_EXPORT_BYTES + 1),
});
assert.equal(overHeader.ok, false);
assert.equal(overHeader.response.status, 413);
assert.equal(overHeader.response.headers.get("cache-control"), "no-store");

const overBody = checkPdfPayloadSize({
  rawText: "a".repeat(MAX_PDF_EXPORT_BYTES + 1),
});
assert.equal(overBody.ok, false);
assert.equal(overBody.response.status, 413);

const exactBody = checkPdfPayloadSize({
  contentLengthHeader: String(MAX_PDF_EXPORT_BYTES),
  rawText: "a".repeat(MAX_PDF_EXPORT_BYTES),
});
assert.equal(exactBody.ok, true);
console.log("[PASS] 1. Oversized (>4 MB) payload rejected with 413 (header + body); exact 4 MB allowed");

// 2. Free user exporting default Series 11 / 12 / 14 with default accent/font and no photo -> ALLOWED
const freeDefaults = [
  { seriesId: "11", accent: "#202124", font: "Merriweather" },
  { seriesId: "11", accent: "#000000", font: "Playfair Display" },
  { seriesId: "12", accent: "#3d4a3f", font: "Work Sans" },
  { seriesId: "12", accent: "#F1F8ED", font: "Lato" },
  { seriesId: "12", accent: "#202124", font: "Merriweather" },
  { seriesId: "14", accent: "#44546A", font: "Inter" },
  { seriesId: "14", accent: "#8496B0", font: "Poppins" },
  { seriesId: "14", accent: undefined, font: undefined },
];
for (const sample of freeDefaults) {
  const res = validatePdfExportEntitlements({
    user: freeUser,
    seriesId: sample.seriesId,
    accent: sample.accent,
    font: sample.font,
    content: { name: "Jane Doe" },
  });
  assert.equal(res.ok, true, `Expected Free default ${JSON.stringify(sample)} to be allowed`);
}
console.log("[PASS] 2. Free user default Series 11 / 12 / 14 exports allowed without false 403s");

// 3. Free user sending custom Pro accent on Series 11 -> BLOCKED (403 PAYWALL_FEATURE_LOCKED, designColors)
const colorBlocked = validatePdfExportEntitlements({
  user: freeUser,
  seriesId: "11",
  accent: "#c05b49",
  font: "Merriweather",
  content: { name: "Jane Doe" },
});
assert.equal(colorBlocked.ok, false);
assert.equal(colorBlocked.response.status, 403);
const colorJson = await colorBlocked.response.json();
assert.equal(colorJson.code, "PAYWALL_FEATURE_LOCKED");
assert.equal(colorJson.feature, "designColors");
console.log("[PASS] 3. Free user custom accent on Series 11 blocked -> 403 PAYWALL_FEATURE_LOCKED (designColors)");

// 4. Free user sending custom Pro font on Series 11 -> BLOCKED (403 PAYWALL_FEATURE_LOCKED, designFonts)
const fontBlocked = validatePdfExportEntitlements({
  user: freeUser,
  seriesId: "11",
  accent: "#202124",
  font: "Montserrat",
  content: { name: "Jane Doe" },
});
assert.equal(fontBlocked.ok, false);
assert.equal(fontBlocked.response.status, 403);
const fontJson = await fontBlocked.response.json();
assert.equal(fontJson.code, "PAYWALL_FEATURE_LOCKED");
assert.equal(fontJson.feature, "designFonts");
console.log("[PASS] 4. Free user custom font on Series 11 blocked -> 403 PAYWALL_FEATURE_LOCKED (designFonts)");

// 5. Free user sending embedded photoUrl on Series 11 -> BLOCKED (403 PAYWALL_FEATURE_LOCKED, photo)
const photoBlocked = validatePdfExportEntitlements({
  user: freeUser,
  seriesId: "11",
  accent: "#202124",
  font: "Merriweather",
  content: { name: "Jane Doe", photoUrl: "https://cdn.example.com/avatar.png" },
});
assert.equal(photoBlocked.ok, false);
assert.equal(photoBlocked.response.status, 403);
const photoJson = await photoBlocked.response.json();
assert.equal(photoJson.code, "PAYWALL_FEATURE_LOCKED");
assert.equal(photoJson.feature, "photo");

const nestedPhotoBlocked = validatePdfExportEntitlements({
  user: freeUser,
  seriesId: "11",
  accent: "#202124",
  font: "Merriweather",
  content: { personal: { photo: "data:image/png;base64,iVBORw0KGgo=" } },
});
assert.equal(nestedPhotoBlocked.ok, false);
assert.equal(nestedPhotoBlocked.response.status, 403);
console.log("[PASS] 5. Free user embedded photoUrl & personal.photo on Series 11 blocked -> 403 PAYWALL_FEATURE_LOCKED (photo)");

// 6. Pro / pass_30d user sending custom accent + custom font + photo + Series 2 -> ALLOWED
const proAllowed = validatePdfExportEntitlements({
  user: pass30User,
  seriesId: "2",
  accent: "#c05b49",
  font: "Montserrat",
  content: { name: "Jane Doe", photoUrl: "https://cdn.example.com/avatar.png" },
});
assert.equal(proAllowed.ok, true);
console.log("[PASS] 6. pass_30d Pro user with custom accent + custom font + photo + Series 2 allowed");

// 7. Internal render secret verification + snapshot route token non-consumption on bad auth
const validSecret = getPdfRenderInternalSecret();
assert.equal(validSecret.length, 64);
assert.equal(verifyPdfRenderInternalSecret(null), false);
assert.equal(verifyPdfRenderInternalSecret(""), false);
assert.equal(verifyPdfRenderInternalSecret("wrong_secret"), false);
assert.equal(verifyPdfRenderInternalSecret(validSecret), true);

const token = createPdfRenderToken({
  id: "doc_1",
  title: "Resume",
  seriesId: "11",
  accent: "#202124",
  font: "Merriweather",
  language: "English",
  content: { name: "Jane Doe" },
  settings: {},
  visibility: {},
  sectionOrder: [],
  customLabels: {},
  headerFooter: {},
  showFreeBranding: false,
});

// 7a. Missing secret on loopback -> 403, token NOT burned
const resMissing = await snapshotGet(
  new NextRequest(`http://127.0.0.1:3000/api/export/pdf/snapshot/${token}`, {
    headers: { host: "127.0.0.1:3000" },
  }),
  { params: Promise.resolve({ token }) }
);
assert.equal(resMissing.status, 403);

// 7b. Wrong secret on loopback -> 403, token NOT burned
const resWrong = await snapshotGet(
  new NextRequest(`http://127.0.0.1:3000/api/export/pdf/snapshot/${token}`, {
    headers: { host: "127.0.0.1:3000", [PDF_RENDER_SECRET_HEADER]: "0".repeat(64) },
  }),
  { params: Promise.resolve({ token }) }
);
assert.equal(resWrong.status, 403);

// 7c. Non-loopback host even with valid secret -> 403, token NOT burned
const resBadHost = await snapshotGet(
  new NextRequest(`http://evil.example/api/export/pdf/snapshot/${token}`, {
    headers: { host: "evil.example", [PDF_RENDER_SECRET_HEADER]: validSecret },
  }),
  { params: Promise.resolve({ token }) }
);
assert.equal(resBadHost.status, 403);

// 7d. Valid loopback + valid secret -> 200 and consumes token strictly once
const resValid = await snapshotGet(
  new NextRequest(`http://127.0.0.1:3000/api/export/pdf/snapshot/${token}`, {
    headers: { host: "127.0.0.1:3000", [PDF_RENDER_SECRET_HEADER]: validSecret },
  }),
  { params: Promise.resolve({ token }) }
);
assert.equal(resValid.status, 200);
const snapBody = await resValid.json();
assert.equal(snapBody.snapshot.id, "doc_1");

// 7e. Second read of consumed token returns null / 404
assert.equal(consumePdfRenderToken(token), null);
const resReplay = await snapshotGet(
  new NextRequest(`http://127.0.0.1:3000/api/export/pdf/snapshot/${token}`, {
    headers: { host: "127.0.0.1:3000", [PDF_RENDER_SECRET_HEADER]: validSecret },
  }),
  { params: Promise.resolve({ token }) }
);
assert.equal(resReplay.status, 404);
console.log("[PASS] 7. Internal render secret & snapshot route: bad auth -> 403 without burning token; valid -> 200 once, replay -> 404");

// 8. Playwright data: URI allowlist + origin secret scoping
assert.equal(isAllowedPdfDataUri("data:image/png;base64,iVBORw0KGgo="), true);
assert.equal(isAllowedPdfDataUri("data:image/jpeg;base64,/9j/4AAQ="), true);
assert.equal(isAllowedPdfDataUri("data:font/woff2;base64,d09GMgAB"), true);
assert.equal(isAllowedPdfDataUri("data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="), false);
assert.equal(isAllowedPdfDataUri("data:image/svg+xml;base64,PHN2Zy8+"), false);
assert.equal(isAllowedPdfDataUri("data:application/javascript;base64,YWxlcnQoMSk="), false);

assert.equal(
  decidePdfRouteAction({
    url: "http://127.0.0.1:3000/api/export/pdf/snapshot/abc",
    loopbackOrigin: "http://127.0.0.1:3000",
    allowedStorageOrigin: "https://assets.r2.cloudflarestorage.com",
  }),
  "allow_loopback_with_secret"
);
assert.equal(
  decidePdfRouteAction({
    url: "https://assets.r2.cloudflarestorage.com/photos/user1.png",
    loopbackOrigin: "http://127.0.0.1:3000",
    allowedStorageOrigin: "https://assets.r2.cloudflarestorage.com",
  }),
  "allow_plain"
);
assert.equal(
  decidePdfRouteAction({
    url: "https://attacker.example/exfil",
    loopbackOrigin: "http://127.0.0.1:3000",
    allowedStorageOrigin: "https://assets.r2.cloudflarestorage.com",
  }),
  "abort"
);
assert.equal(
  decidePdfRouteAction({
    url: "file:///etc/passwd",
    loopbackOrigin: "http://127.0.0.1:3000",
    allowedStorageOrigin: null,
  }),
  "abort"
);
console.log("[PASS] 8. Playwright data: URI allowlist & route scoping verified (no secret leakage to storage origin)");
console.log("ALL P0-3 PDF SECURITY VERIFICATION CHECKS PASSED.");
