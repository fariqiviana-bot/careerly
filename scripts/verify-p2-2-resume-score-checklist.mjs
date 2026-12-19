import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

const engineSrc = read("lib/resume-score-checklist.ts");
const uiSrc = read("components/studio/resume-score-checklist.tsx");
const checkPanelSrc = read("components/editor/check-tailor-panels.tsx");
const analyzerPanelSrc = read("components/studio/analyzer-tailor-panel.tsx");

// 1. Static checks: pure browser-safe module, zero forbidden blur/gradient/XSS, mounted in both panels
assert.ok(!/from\s+["']node:/m.test(engineSrc), "lib/resume-score-checklist.ts must not import node:*");
assert.ok(!/@prisma\/client|lib\/server\/prisma/i.test(engineSrc), "lib/resume-score-checklist.ts must not import Prisma");
assert.ok(!/\bfetch\s*\(/m.test(engineSrc), "lib/resume-score-checklist.ts must not make network calls");
assert.ok(!/^\s*["']use client["']/m.test(engineSrc), "lib/resume-score-checklist.ts should be pure browser-and-server-safe");

const forbiddenRe = /blur-|from-purple|to-cyan|bg-gradient|dangerouslySetInnerHTML/i;
assert.ok(!forbiddenRe.test(engineSrc), "lib/resume-score-checklist.ts contains forbidden blur/gradient/XSS token");
assert.ok(!forbiddenRe.test(uiSrc), "components/studio/resume-score-checklist.tsx contains forbidden blur/gradient/XSS token");

for (const tid of [
  "resume-score-checklist",
  "checklist-score-value",
  "checklist-issue-count",
  "checklist-filter-issues",
  "checklist-item-${item.id}",
]) {
  assert.ok(uiSrc.includes(tid), `Missing testid hook "${tid}" in resume-score-checklist.tsx`);
}
assert.ok(uiSrc.includes("100% Free"), "UI must display 100% Free unlocked badge");
assert.ok(checkPanelSrc.includes("<ResumeScoreChecklist doc={doc} />"), "check-tailor-panels.tsx must mount <ResumeScoreChecklist doc={doc} />");
assert.ok(analyzerPanelSrc.includes("<ResumeScoreChecklist doc={doc} />"), "analyzer-tailor-panel.tsx must mount <ResumeScoreChecklist doc={doc} />");
console.log("[PASS] 1. Static P2-2 checks passed: pure browser/server engine, zero blur/gradient/XSS, testids present, mounted in both Studio Analyzer panels");

const { evaluateResumeScoreChecklist, CHECKLIST_CRITERIA_COUNT } = await import(
  "../lib/resume-score-checklist.ts"
);

// 2. Criteria count check (25–27)
assert.ok(
  CHECKLIST_CRITERIA_COUNT >= 25 && CHECKLIST_CRITERIA_COUNT <= 27,
  `Expected 25–27 criteria, got ${CHECKLIST_CRITERIA_COUNT}`
);

// 3. Empty / blank resume negative check
const emptyReport = evaluateResumeScoreChecklist({
  content: {
    fullName: "",
    profession: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    summary: "",
    experience: [],
    education: [],
    skills: [],
  },
  seriesId: "11",
});
assert.equal(emptyReport.totalCount, CHECKLIST_CRITERIA_COUNT);
assert.ok(!Number.isNaN(emptyReport.score), "Empty resume score must not be NaN");
assert.ok(emptyReport.score < 35, `Empty resume score expected < 35, got ${emptyReport.score}`);
assert.ok(emptyReport.issueCount >= 10, `Empty resume issueCount expected >= 10, got ${emptyReport.issueCount}`);
console.log(
  `[PASS] 2. Empty resume verified: score=${emptyReport.score}, passed=${emptyReport.passedCount}/${emptyReport.totalCount}, issues=${emptyReport.issueCount}, zero NaN`
);

// 4. Hygiene-violating resume check (pronouns, buzzwords, passive voice, filler words ALL fail with non-empty matches)
const hygieneReport = evaluateResumeScoreChecklist({
  content: {
    fullName: "Jordan Lee",
    profession: "Operations Coordinator",
    email: "jordan@example.com",
    phone: "+1 555-0100",
    location: "Austin, TX",
    linkedin: "linkedin.com/in/jordan-lee",
    summary:
      "I was responsible for basically spearheading synergy with various hardworking team players across multiple regional teams.",
    experience: [
      {
        id: "e1",
        title: "Operations Coordinator",
        company: "Acme Corp",
        period: "Jan 2022 – Present",
        bullets: [
          "I was responsible for basically spearheading synergy with various hardworking team players.",
          "Our projects were tasked with delivering results-driven workflows that simply worked.",
        ],
      },
    ],
    education: [{ id: "ed1", degree: "B.A. Business", school: "UT Austin", date: "May 2021" }],
    skills: ["Excel", "Slack", "Notion", "Asana", "SQL", "Jira"],
  },
  seriesId: "11",
});
const byId = (r, id) => {
  const item = r.items.find((x) => x.id === id);
  assert.ok(item, `Missing checklist item ${id}`);
  return item;
};
for (const [id, label] of [
  ["hyg-pronouns", "Personal pronouns"],
  ["hyg-buzzwords", "Buzzwords"],
  ["hyg-passive", "Passive voice"],
  ["hyg-filler", "Filler words"],
]) {
  const item = byId(hygieneReport, id);
  assert.equal(item.status, "fail", `${label} (${id}) expected fail, got ${item.status}`);
  assert.ok(Array.isArray(item.matches) && item.matches.length > 0, `${label} (${id}) must include non-empty matches`);
}
console.log(
  `[PASS] 3. Hygiene violations verified (all FAIL): pronouns=${JSON.stringify(byId(hygieneReport, "hyg-pronouns").matches)}, buzzwords=${JSON.stringify(byId(hygieneReport, "hyg-buzzwords").matches)}, passive=${JSON.stringify(byId(hygieneReport, "hyg-passive").matches)}, filler=${JSON.stringify(byId(hygieneReport, "hyg-filler").matches)}`
);

// 5. Senior (5 roles, ~950 words) vs Standard (1 role, ~950 words) calibration
const fillerSentence =
  "Engineered distributed telemetry pipelines across Kubernetes clusters processing streaming metrics for internal product analytics with automated failover verification.";
const buildWords = (targetWords) => {
  const out = [];
  let count = 0;
  while (count < targetWords) {
    out.push(fillerSentence);
    count += 18;
  }
  return out;
};
const seniorRoles = Array.from({ length: 5 }, (_, i) => ({
  id: `s${i}`,
  title: `Engineer ${i + 1}`,
  company: `Company ${i + 1}`,
  period: `Jan ${2024 - i * 2} – Dec ${2025 - i * 2}`,
  bullets: buildWords(180).slice(0, 10),
}));
const seniorReport = evaluateResumeScoreChecklist({
  content: {
    fullName: "Morgan Taylor",
    profession: "Software Engineer",
    email: "morgan@example.com",
    phone: "+1 555-0199",
    location: "Seattle, WA",
    summary: "Experienced builder of reliable web systems across payment, storage, and observability domains for global customer deployments.",
    experience: seniorRoles,
    education: [{ id: "ed1", degree: "B.S. CS", school: "UW", date: "Jun 2015" }],
    skills: ["TypeScript", "Go", "Kubernetes", "PostgreSQL", "AWS", "Terraform"],
  },
  seriesId: "11",
});
const standardReport = evaluateResumeScoreChecklist({
  content: {
    fullName: "Morgan Taylor",
    profession: "Software Engineer",
    email: "morgan@example.com",
    phone: "+1 555-0199",
    location: "Seattle, WA",
    summary: "Experienced builder of reliable web systems across payment, storage, and observability domains for global customer deployments.",
    experience: [
      {
        id: "st1",
        title: "Software Engineer",
        company: "Company 1",
        period: "Jan 2023 – Present",
        bullets: [...Array.from({ length: 25 }, () => `${fillerSentence} ${fillerSentence}`), fillerSentence],
      },
    ],
    education: [{ id: "ed1", degree: "B.S. CS", school: "UW", date: "Jun 2022" }],
    skills: ["TypeScript", "Go", "Kubernetes", "PostgreSQL", "AWS", "Terraform"],
  },
  seriesId: "11",
});
assert.equal(seniorReport.isSeniorProfile, true);
assert.deepEqual(seniorReport.recommendedWordRange, [400, 1599]);
assert.equal(byId(seniorReport, "len-word-count").status, "pass", `Senior (${seniorReport.wordCount}w) should pass [400, 1599]`);
assert.equal(standardReport.isSeniorProfile, false);
assert.deepEqual(standardReport.recommendedWordRange, [400, 800]);
assert.notEqual(byId(standardReport, "len-word-count").status, "pass", `Standard (${standardReport.wordCount}w) should warn/fail [400, 800]`);
console.log(
  `[PASS] 4. Word-range calibration verified: senior=${seniorReport.wordCount}w range=[400,1599] status=${byId(seniorReport, "len-word-count").status}; standard=${standardReport.wordCount}w range=[400,800] status=${byId(standardReport, "len-word-count").status}`
);

// 6. Photo-on-single-column ATS negative check
const photoReport = evaluateResumeScoreChecklist({
  content: { photoUrl: "https://example.com/headshot.jpg" },
  seriesId: "11",
});
assert.equal(byId(photoReport, "ats-photo").status, "fail", "Photo on ATS single-column template 11 must fail");

// 7. Strong, clean, quantified ATS resume check (score >= 85, failCount === 0)
const strongReport = evaluateResumeScoreChecklist({
  content: {
    fullName: "Elena Rostova",
    profession: "Senior Platform Engineer",
    email: "elena.rostova@example.com",
    phone: "+1 (415) 555-0192",
    location: "San Francisco, CA",
    linkedin: "linkedin.com/in/elena-rostova",
    summary:
      "Platform engineer with 8 years of experience building resilient distributed services, observability pipelines, and developer tooling on AWS and Kubernetes. Cut cloud compute spend by $420K annually while supporting 14M monthly active users at 99.99% uptime across regulated payment workloads.",
    experience: [
      {
        id: "r1",
        title: "Senior Platform Engineer",
        company: "Northstar Cloud",
        period: "Jan 2023 – Present",
        bullets: [
          "Architected multi-region Kubernetes cluster topology on AWS serving 14M monthly users with 99.99% availability and 38ms median latency.",
          "Reduced annual cloud infrastructure spend by $420K through automated spot-instance scheduling, Terraform right-sizing, and cold-tier storage.",
          "Migrated 42 production microservices from legacy REST gateways to typed GraphQL federation, cutting integration defects by 47%.",
          "Built deterministic release verification pipelines in GitHub Actions and Playwright, shrinking average deployment time from 54 minutes to 9 minutes.",
          "Mentored 6 engineers through weekly architecture reviews, incident retrospectives, and standardized TypeScript service templates.",
        ],
      },
      {
        id: "r2",
        title: "Platform Engineer",
        company: "Harbor Financial",
        period: "Mar 2020 – Dec 2022",
        bullets: [
          "Designed high-throughput Kafka and PostgreSQL ledger ingestion processing 180K transactions per minute with zero data loss.",
          "Automated schema migration checks and rollback snapshots with Docker and Python, eliminating 100% of manual release downtime.",
          "Optimized slow reporting queries with partial indexing and Redis caching, accelerating p95 dashboard load times by 4x.",
          "Launched centralized Prometheus, Grafana, and Datadog alerting, lowering mean time to recovery from 62 minutes to 14 minutes.",
        ],
      },
      {
        id: "r3",
        title: "Software Engineer",
        company: "Cascade Systems",
        period: "Jun 2017 – Feb 2020",
        bullets: [
          "Implemented role-based access control and OAuth token rotation in Node.js across 12 customer-facing B2B portals.",
          "Refactored monolithic billing worker queues into isolated Go consumers, raising peak invoice throughput by 310%.",
          "Secured SOC audit compliance by hardening container images, encrypting backups, and remediating 28 third-party dependency advisories.",
          "Created React developer documentation portals adopted by 95 internal engineers, dropping onboarding ticket volume by 52%.",
        ],
      },
    ],
    education: [
      {
        id: "ed1",
        degree: "B.S. in Computer Science",
        school: "University of Washington",
        date: "Jun 2017",
      },
    ],
    skills: [
      "TypeScript",
      "Go",
      "Python",
      "PostgreSQL",
      "Redis",
      "Kubernetes",
      "Docker",
      "Terraform",
      "AWS",
      "Kafka",
      "GraphQL",
      "Node.js",
      "React",
      "Prometheus",
      "Grafana",
      "GitHub Actions",
    ],
  },
  seriesId: "11",
});
assert.ok(strongReport.score >= 85, `Strong resume score expected >= 85, got ${strongReport.score}`);
assert.equal(
  strongReport.failCount,
  0,
  `Strong resume expected 0 fails, got ${strongReport.failCount}: ${JSON.stringify(
    strongReport.items.filter((i) => i.status === "fail").map((i) => ({ id: i.id, detail: i.detail, matches: i.matches }))
  )}`
);
console.log(
  `[PASS] 5. Strong ATS resume verified: score=${strongReport.score}, passed=${strongReport.passedCount}/${strongReport.totalCount}, warnings=${strongReport.warningCount}, fails=${strongReport.failCount}, words=${strongReport.wordCount}`
);

// 8. Performance benchmark: 50 runs on ~1,500-word senior resume -> assert median < 15ms
const benchRoles = Array.from({ length: 6 }, (_, i) => ({
  id: `b${i}`,
  title: i === 0 ? "Principal Platform Engineer" : `Senior Engineer ${i}`,
  company: `Enterprise Corp ${i + 1}`,
  period: `Jan ${2024 - i * 2} – Dec ${2025 - i * 2}`,
  bullets: buildWords(245).slice(0, 14),
}));
const benchInput = {
  content: {
    ...strongReport,
    fullName: "Elena Rostova",
    profession: "Principal Platform Engineer",
    email: "elena@example.com",
    phone: "+1 415-555-0192",
    location: "San Francisco, CA",
    linkedin: "linkedin.com/in/elena-rostova",
    summary:
      "Principal engineer designing multi-region infrastructure, reliable storage layers, and developer platforms across regulated enterprise workloads.",
    experience: benchRoles,
    education: [{ id: "ed1", degree: "M.S. Computer Science", school: "Stanford University", date: "Jun 2012" }],
    skills: ["TypeScript", "Go", "Python", "PostgreSQL", "Kubernetes", "Terraform", "AWS", "Kafka", "Redis", "Docker"],
  },
  seriesId: "11",
};
const benchWordCount = evaluateResumeScoreChecklist(benchInput).wordCount;
for (let i = 0; i < 10; i++) evaluateResumeScoreChecklist(benchInput);
const timings = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  evaluateResumeScoreChecklist(benchInput);
  timings.push(performance.now() - t0);
}
timings.sort((a, b) => a - b);
const median = timings[Math.floor(timings.length / 2)];
const p95 = timings[Math.min(timings.length - 1, Math.ceil(timings.length * 0.95) - 1)];
assert.ok(median < 15, `Median execution time ${median.toFixed(3)}ms exceeded 15ms budget`);
console.log(
  `[PASS] 6. Performance benchmark (50 runs, ${benchWordCount}-word senior resume): median=${median.toFixed(3)}ms, p95=${p95.toFixed(3)}ms (< 15ms)`
);

console.log("ALL P2-2 DETERMINISTIC RESUME SCORE CHECKLIST CHECKS PASSED.");
process.exit(0);