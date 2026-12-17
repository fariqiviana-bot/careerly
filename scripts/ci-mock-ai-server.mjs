import http from "node:http";

const PORT = Number(process.env.CI_MOCK_AI_PORT || 4199);
const HOST = "127.0.0.1";
const RESPONSE_DELAY_MS = 60;

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function buildMockContent(messages) {
  const combined = Array.isArray(messages)
    ? messages
        .map((m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? "")))
        .join(" ")
        .toLowerCase()
    : "";

  if (combined.includes("variants") || (combined.includes("summary") && !combined.includes("bullet"))) {
    return JSON.stringify({
      summary: "Experienced software engineer delivering reliable backend APIs and scalable web platforms.",
      variants: [
        {
          id: "impact",
          label: "Impact",
          text: "Experienced software engineer delivering reliable backend APIs, automated testing, and scalable web platforms for production teams.",
        },
        {
          id: "concise",
          label: "Concise",
          text: "Software engineer building resilient TypeScript and PostgreSQL services with clean architecture and dependable release quality.",
        },
        {
          id: "executive",
          label: "Executive",
          text: "Backend engineering lead aligning technical architecture, CI quality gates, and team execution across production web systems.",
        },
      ],
    });
  }

  if (combined.includes("bullet")) {
    return JSON.stringify({
      bullets: [
        "Built scalable backend services and optimized PostgreSQL queries for production teams.",
        "Delivered automated test suites and CI pipelines improving release reliability.",
      ],
    });
  }

  return JSON.stringify({
    ok: true,
    reply: "Updated resume content cleanly.",
    patches: [],
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "").split("?")[0];

  if (req.method === "GET" && urlPath === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === "POST" && urlPath === "/v1/chat/completions") {
    const body = await readJsonBody(req);
    const content = buildMockContent(body?.messages);

    setTimeout(() => {
      const payload = {
        id: "chatcmpl-ci-mock",
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: "ci-mock-model",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content },
            finish_reason: "stop",
          },
        ],
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    }, RESPONSE_DELAY_MS);
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, HOST, () => {
  console.log(`[ci-mock-ai-server] listening on http://${HOST}:${PORT}`);
});