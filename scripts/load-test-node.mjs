// Native 50-concurrency load benchmark against a running Farnavi server (5 distinct users x 10 concurrent workers)
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const USER_POOL = Number(process.env.LOAD_USERS || 5);
const WORKERS_PER_USER = Number(process.env.LOAD_WORKERS_PER_USER || 10); // 5 x 10 = 50 concurrent workers
const ITERATIONS = Number(process.env.LOAD_ITERATIONS || 3);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function timedFetch(url, opts) {
  const t0 = performance.now();
  const res = await fetch(url, opts);
  await res.arrayBuffer();
  return { status: res.status, ms: performance.now() - t0 };
}

async function main() {
  const ts = Date.now();
  const users = [];

  for (let u = 0; u < USER_POOL; u++) {
    const email = `load_u${u}_${ts}@farnavi.test`;
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ name: `Load User ${u}`, email, password: "StrongPassword123!" }),
    });
    if (regRes.status !== 201) throw new Error(`Register user ${u} failed: ${regRes.status}`);
    const cookieHeader = (regRes.headers.get("set-cookie") || "").split(";")[0];
    const docId = `load-doc-${u}-${ts}`;
    const mkDoc = await fetch(`${BASE}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader, Origin: BASE },
      body: JSON.stringify({ id: docId, title: `Load Resume ${u}`, seriesId: "11", content: { name: `Load User ${u}` } }),
    });
    if (mkDoc.status !== 201) throw new Error(`Create doc ${u} failed: ${mkDoc.status}`);
    users.push({ cookieHeader, docId });
  }

  const healthBefore = await (await fetch(`${BASE}/api/health`)).json();
  const latencies = [];
  let server5xx = 0;
  let client4xx = 0;
  let totalReqs = 0;

  const runWorker = async (userIdx, workerIdx) => {
    const { cookieHeader, docId } = users[userIdx];
    const authHeaders = {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
      Origin: BASE,
    };
    for (let i = 0; i < ITERATIONS; i++) {
      const results = await Promise.all([
        timedFetch(`${BASE}/api/health`),
        timedFetch(`${BASE}/api/documents?fields=summary&limit=10`, { headers: { Cookie: cookieHeader } }),
        timedFetch(`${BASE}/api/export/txt`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ content: { name: `Load User ${userIdx}`, role: "Engineer", summary: "Benchmark summary." } }),
        }),
        // Run autosave write on half the workers to stay under per-user rate limit & emulate real typing cadence
        workerIdx < 4
          ? timedFetch(`${BASE}/api/documents/${docId}`, {
              method: "PATCH",
              headers: authHeaders,
              body: JSON.stringify({ title: `Load U${userIdx} W${workerIdx} I${i}` }),
            })
          : Promise.resolve(null),
      ]);
      for (const r of results) {
        if (!r) continue;
        totalReqs++;
        latencies.push(r.ms);
        if (r.status >= 500) server5xx++;
        else if (r.status >= 400) client4xx++;
      }
    }
  };

  const tStart = performance.now();
  const tasks = [];
  for (let u = 0; u < USER_POOL; u++) {
    for (let w = 0; w < WORKERS_PER_USER; w++) {
      tasks.push(runWorker(u, w));
    }
  }
  await Promise.all(tasks);
  const totalSec = (performance.now() - tStart) / 1000;
  const healthAfter = await (await fetch(`${BASE}/api/health`)).json();

  // GDPR cleanup of benchmark users
  await Promise.all(
    users.map(({ cookieHeader }) =>
      fetch(`${BASE}/api/account`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader, Origin: BASE },
        body: JSON.stringify({ confirmation: "DELETE" }),
      }).catch(() => {})
    )
  );

  latencies.sort((a, b) => a - b);
  const p50 = Number(percentile(latencies, 50).toFixed(1));
  const p95 = Number(percentile(latencies, 95).toFixed(1));
  const p99 = Number(percentile(latencies, 99).toFixed(1));
  const rps = Number((totalReqs / Math.max(0.01, totalSec)).toFixed(1));

  console.log(
    JSON.stringify(
      {
        concurrency: USER_POOL * WORKERS_PER_USER,
        totalRequests: totalReqs,
        server5xx,
        client4xx,
        rps,
        latencyMs: { p50, p95, p99 },
        heapMb: { before: healthBefore?.runtime?.heapUsedMb, after: healthAfter?.runtime?.heapUsedMb },
      },
      null,
      2
    )
  );

  if (server5xx > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});