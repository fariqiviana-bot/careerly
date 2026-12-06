/**
 * Farnavi 50-Concurrent-User Load Test (Autosave, Dashboard Summary, Analyze, TXT Export, Login & Health)
 * Usage: node scripts/load-test.mjs [--base=http://127.0.0.1:3000] [--vus=50]
 */
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  })
);
const BASE = (args.base || "http://127.0.0.1:3000").replace(/\/+$/, "");
const VUS = Math.max(5, Number(args.vus || 50));
const PASSWORD = "LoadTestPassword123!";
const RUN_TAG = `lt_${Date.now()}`;

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[idx]);
}

function summarize(name, arr) {
  const s = [...arr].sort((a, b) => a - b);
  return {
    name,
    count: s.length,
    p50: percentile(s, 50),
    p95: percentile(s, 95),
    p99: percentile(s, 99),
    max: s.length ? Math.round(s[s.length - 1]) : 0,
  };
}

async function getHealth() {
  const res = await fetch(`${BASE}/api/health`);
  if (!res.ok) throw new Error(`Health failed: HTTP ${res.status}`);
  return res.json();
}

const prisma = new PrismaClient();
const createdEmails = [];

try {
  const healthBefore = await getHealth();
  console.log(`[LoadTest] Target=${BASE} VUs=${VUS} | Start RSS=${healthBefore.runtime.rssMb}MB Heap=${healthBefore.runtime.heapUsedMb}MB`);

  // Provision 50 distinct users via real /api/auth/register (unique X-Real-IP per virtual user)
  const users = [];
  for (let i = 0; i < VUS; i++) {
    const ip = `10.88.0.${i + 10}`;
    const email = `${RUN_TAG}_vu${i}@farnavi.test`;
    createdEmails.push(email);
    const reg = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, "X-Real-IP": ip },
      body: JSON.stringify({ name: `Load VU ${i}`, email, password: PASSWORD }),
    });
    if (reg.status !== 201) {
      throw new Error(`Register VU ${i} failed: HTTP ${reg.status} ${await reg.text()}`);
    }
    const cookie = (reg.headers.get("set-cookie") || "").split(";")[0];
    const docRes = await fetch(`${BASE}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE, "X-Real-IP": ip },
      body: JSON.stringify({
        title: `Load Resume ${i}`,
        seriesId: "11",
        content: {
          name: `Candidate ${i}`,
          role: "Senior Software Engineer",
          email,
          summary: "Experienced distributed systems engineer building scalable TypeScript and PostgreSQL services.",
          skills: ["TypeScript", "PostgreSQL", "Node.js", "Docker"],
          experience: [
            {
              id: "e1",
              role: "Senior Software Engineer",
              company: "ScaleTech",
              dates: "2022 - Present",
              bullets: ["Reduced API P95 latency by 42% across 50M monthly requests."],
            },
          ],
        },
      }),
    });
    if (docRes.status !== 201) {
      throw new Error(`Doc seed VU ${i} failed: HTTP ${docRes.status}`);
    }
    const docId = (await docRes.json()).document.id;
    users.push({ i, ip, email, cookie, docId });
  }
  console.log(`[LoadTest] Provisioned ${users.length} distinct virtual users + documents. Launching concurrent storm...`);

  const metrics = {
    allApi: [],
    readDocs: [],
    autosave: [],
    analyze: [],
    exportTxt: [],
    login: [],
  };
  let status5xx = 0;
  let status4xx = 0;
  let totalRequests = 0;

  async function timed(bucket, fn) {
    const t0 = performance.now();
    const res = await fn();
    const dt = performance.now() - t0;
    totalRequests++;
    if (res.status >= 500) status5xx++;
    else if (res.status >= 400) status4xx++;
    bucket.push(dt);
    if (bucket !== metrics.login) metrics.allApi.push(dt);
    return res;
  }

  // Warmup 1 request per endpoint so cold Next.js route compilation is not mixed into steady-state P95
  {
    const w = users[0];
    const wh = { Cookie: w.cookie, Origin: BASE, "X-Real-IP": w.ip };
    const wjh = { ...wh, "Content-Type": "application/json" };
    await fetch(`${BASE}/api/documents?fields=summary&limit=20`, { headers: wh });
    await fetch(`${BASE}/api/documents/${w.docId}`, { method: "PATCH", headers: wjh, body: JSON.stringify({ title: "Warmup" }) });
    await fetch(`${BASE}/api/analyze`, { method: "POST", headers: wjh, body: JSON.stringify({ seriesId: "11", content: { name: "Warmup" } }) });
    await fetch(`${BASE}/api/export/txt`, { method: "POST", headers: wjh, body: JSON.stringify({ seriesId: "11", content: { name: "Warmup" } }) });
  }

  const stormStart = performance.now();

  // Launch ALL 50 virtual users concurrently
  await Promise.all(
    users.map(async (u) => {
      const h = { Cookie: u.cookie, Origin: BASE, "X-Real-IP": u.ip };
      const jh = { ...h, "Content-Type": "application/json" };

      // 1. Dashboard summary read
      await timed(metrics.readDocs, () => fetch(`${BASE}/api/documents?fields=summary&limit=20`, { headers: h }));

      // 2. Autosave PATCH #1
      await timed(metrics.autosave, () =>
        fetch(`${BASE}/api/documents/${u.docId}`, {
          method: "PATCH",
          headers: jh,
          body: JSON.stringify({
            title: `Load Resume ${u.i} (v2)`,
            content: {
              name: `Candidate ${u.i}`,
              role: "Staff Software Engineer",
              summary: "Updated concurrently under 50-VU load test.",
            },
          }),
        })
      );

      // 3. ATS Resume Analyzer
      await timed(metrics.analyze, () =>
        fetch(`${BASE}/api/analyze`, {
          method: "POST",
          headers: jh,
          body: JSON.stringify({
            seriesId: "11",
            content: {
              name: `Candidate ${u.i}`,
              role: "Staff Software Engineer",
              email: u.email,
              summary: "Staff engineer scaling distributed PostgreSQL systems.",
              skills: ["TypeScript", "PostgreSQL", "Docker", "Kubernetes"],
              experience: [{ role: "Staff Engineer", company: "ScaleTech", dates: "2022 - Present", bullets: ["Cut P95 latency by 42%."] }],
            },
          }),
        })
      );

      // 4. Plain-Text Export
      await timed(metrics.exportTxt, () =>
        fetch(`${BASE}/api/export/txt`, {
          method: "POST",
          headers: jh,
          body: JSON.stringify({
            seriesId: "11",
            content: { name: `Candidate ${u.i}`, summary: "Exported under 50-VU concurrency." },
          }),
        })
      );

      // 5. Second Dashboard read
      await timed(metrics.readDocs, () => fetch(`${BASE}/api/documents?fields=summary&limit=20`, { headers: h }));

      // 6. Real scrypt Login (staggered slightly across VUs like real traffic)
      await new Promise((r) => setTimeout(r, (u.i % 10) * 60));
      await timed(metrics.login, () =>
        fetch(`${BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: BASE, "X-Real-IP": u.ip },
          body: JSON.stringify({ email: u.email, password: PASSWORD }),
        })
      );
    })
  );

  const stormMs = Math.round(performance.now() - stormStart);
  const healthAfter = await getHealth();
  const rssDeltaMb = healthAfter.runtime.rssMb - healthBefore.runtime.rssMb;

  const rows = [
    summarize("Core App APIs (All non-scrypt)", metrics.allApi),
    summarize("GET /api/documents?fields=summary", metrics.readDocs),
    summarize("PATCH /api/documents/[id] (Autosave)", metrics.autosave),
    summarize("POST /api/analyze", metrics.analyze),
    summarize("POST /api/export/txt", metrics.exportTxt),
    summarize("POST /api/auth/login (scrypt)", metrics.login),
  ];

  console.log(`\n=== 50-VU Load Test Summary (${totalRequests} requests in ${stormMs}ms) ===`);
  for (const r of rows) {
    console.log(
      `  ${r.name.padEnd(38)} n=${String(r.count).padStart(3)} | P50=${String(r.p50).padStart(4)}ms | P95=${String(r.p95).padStart(4)}ms | P99=${String(r.p99).padStart(4)}ms | Max=${String(r.max).padStart(4)}ms`
    );
  }
  console.log(
    `  Errors: 5xx=${status5xx}, 4xx=${status4xx} | RSS: ${healthBefore.runtime.rssMb}MB -> ${healthAfter.runtime.rssMb}MB (delta=${rssDeltaMb >= 0 ? "+" : ""}${rssDeltaMb}MB)`
  );

  if (status5xx > 0 || status4xx > 0) {
    throw new Error(`Load test observed HTTP errors: 5xx=${status5xx}, 4xx=${status4xx}`);
  }
  const coreP95 = rows[0].p95;
  if (coreP95 >= 500) {
    throw new Error(`Core App API P95 (${coreP95}ms) exceeded 500ms budget!`);
  }
  if (rssDeltaMb > 250) {
    throw new Error(`Suspicious RSS memory growth (+${rssDeltaMb}MB) under load!`);
  }
  console.log(`\n[LOAD TEST PASSED] 50 concurrent VUs: 0 errors, Core API P95=${coreP95}ms (<500ms), RSS delta=+${rssDeltaMb}MB.`);
} finally {
  if (createdEmails.length > 0) {
    const del = await prisma.user.deleteMany({ where: { email: { in: createdEmails } } }).catch(() => ({ count: 0 }));
    console.log(`[LoadTest Cleanup] Purged ${del.count} temporary @farnavi.test load-test users.`);
  }
  await prisma.$disconnect();
}
