import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "10s", target: 20 },
    { duration: "20s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

const BASE = __ENV.BASE_URL || "http://127.0.0.1:3000";

export function setup() {
  const email = `k6_load_${Date.now()}@farnavi.test`;
  const password = "StrongPassword123!";
  const reg = http.post(
    `${BASE}/api/auth/register`,
    JSON.stringify({ name: "K6 Load User", email, password }),
    { headers: { "Content-Type": "application/json" } }
  );
  check(reg, { "setup register 201": (r) => r.status === 201 });
  const jar = http.cookieJar();
  const cookies = reg.cookies;
  const sessionVal = cookies.farnavi_session?.[0]?.value || "";
  const docId = `k6-doc-${Date.now()}`;
  const docRes = http.post(
    `${BASE}/api/documents`,
    JSON.stringify({ id: docId, title: "Load Test CV", seriesId: "11", content: { name: "K6 User" } }),
    { headers: { "Content-Type": "application/json", Cookie: `farnavi_session=${sessionVal}` } }
  );
  check(docRes, { "setup doc 201": (r) => r.status === 201 });
  return { sessionVal, docId };
}

export default function (data) {
  const headers = {
    "Content-Type": "application/json",
    Cookie: `farnavi_session=${data.sessionVal}`,
  };

  const h = http.get(`${BASE}/api/health`);
  check(h, { "health 200": (r) => r.status === 200 });

  const list = http.get(`${BASE}/api/documents?fields=summary&limit=10`, { headers });
  check(list, { "list docs 200": (r) => r.status === 200 });

  const save = http.patch(
    `${BASE}/api/documents/${data.docId}`,
    JSON.stringify({ title: `Load CV VU-${__VU}-${__ITER}` }),
    { headers }
  );
  check(save, { "autosave 200": (r) => r.status === 200 });

  const txt = http.post(
    `${BASE}/api/export/txt`,
    JSON.stringify({ content: { name: "K6 User", role: "Engineer", summary: "Load test summary" } }),
    { headers }
  );
  check(txt, { "export txt 200": (r) => r.status === 200 });

  sleep(0.2);
}