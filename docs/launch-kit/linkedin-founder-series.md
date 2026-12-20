# LinkedIn Founder Series — 4 Technical Proof Posts

Publish one post every 2–3 days. Pair each post with its matching 60-second screen recording from `demo-capture-script.md`.

---

## Post 1 — Why "ATS Score" Tools Hide the Only Thing That Matters

Most resume checkers show you a vague score, blur out half the issues, and ask for a credit card.

That hides the actual engineering failure behind bad ATS parsing. When a resume breaks in a parser, it is usually because:
- The PDF is flattened/scanned and has no text layer, or
- A multi-column layout streams its text boxes in draw order instead of reading order, interleaving skills into work history.

So we built a public, zero-login ATS X-Ray at Farnavi.

Instead of hiding the output behind a signup wall, it renders the exact raw reading-order plain text next to all 26 deterministic checklist items — with a 1-click sample if you don't want to upload your own file.

Test it yourself (no account required): https://farnavi.com/ats-xray

Full breakdown of our 4 verifiable guarantees: https://farnavi.com/proof

#ResumeTips #JobSearch #ATS #BuildInPublic #SoftwareEngineering

---

## Post 2 — Real 1:1 .docx + Vector PDF Parity (Without Free Watermarks)

A "free resume builder" isn't free if it stamps a watermark across your PDF or hands you a `.docx` made of uneditable screenshot frames.

In Farnavi, `PDF_WATERMARK_ON_FREE_TEMPLATES = false` is a single-source constant imported by both our server PDF renderer and our marketing pages — and locked by automated parity checks in CI so copy cannot drift from code.

What that looks like in practice:
- 3 free ATS-first templates (8 templates total)
- Clean, watermark-free vector PDF export at $0 (no card required)
- Real editable Word `.docx` and clean TXT exports in A4 and US Letter

You can inspect and download our free Ivy League template directly without creating an account:
https://farnavi.com/templates/ivy-league-resume-template

Browse all 8 templates: https://farnavi.com/templates

#CareerTech #ResumeBuilder #ProductEngineering #BuildInPublic

---

## Post 3 — Stopping AI Resume Hallucinations (Even Over MCP)

One of the fastest ways to fail a technical interview is letting an LLM rewrite a bullet like:
> "Reduced API latency by 40% across 12 services."

into:
> "Grew revenue by +310% and saved $9.8M in Q4."

You didn't do that, and the first follow-up question will expose it.

In Farnavi, every AI rewrite — and every write sent through our new OAuth 2.1 PKCE MCP server (for Claude or Cursor) — passes through `ai-fact-guard.ts` before hitting the database. If the edit contains ungrounded metrics not found in your resume, the server deterministically returns `FACT_GUARD_BLOCKED` and aborts the write.

Two extra engineering details we shipped on the MCP server:
1. A structured rich-text AST that preserves `**bold**` spans and safe `https://` links losslessly (while degrading `javascript:`/`data:`/`vbscript:` links to plain text).
2. An automatic `Pre-MCP backup` document version saved inside the same transaction before any accepted edit lands.

See the exact side-by-side guard proof: https://farnavi.com/proof

#MCP #AI #LLM #ProductSafety #BuildInPublic

---

## Post 4 — Why We Built Non-Renewing Passes & a Free MV3 Extension

Job seekers don't want another subscription to forget about — and they shouldn't have to pay $29–$40/mo just to autofill Workday or Greenhouse forms.

Two decisions we shipped in Farnavi:

1. **Non-renewing passes alongside flat pricing:**
   - Free: $0 (1 resume, 1 cover letter, 3 watermark-free ATS templates, 5 AI rewrites, 3 semantic JD scans, 2 Vision PDF imports, latest 3 version restores)
   - 30-Day Pass: $15 one-time (never auto-renews)
   - 90-Day Pass: $39 one-time, ~$13/mo equivalent (never auto-renews)
   - Monthly Pro: $12/mo (1-click cancel anytime)
   - Every paid plan includes a 14-day refund window.

2. **A 100% free, least-privilege MV3 browser extension:**
   - Requests only `activeTab`, `storage`, and `scripting` (zero `<all_urls>` background tracking)
   - 1-click job saver straight into Farnavi Capture
   - Human-in-the-loop autofill for Workday, Greenhouse, and Lever using React-safe native input events
   - Strictly refuses password, file, SSN, EEOC/demographic, salary, and date-of-birth fields
   - Zero auto-apply bots — it never clicks Submit

Inspect the extension details and permissions: https://farnavi.com/extension
Verify all 4 proofs: https://farnavi.com/proof

#JobSearch #SaaS #TransparentPricing #ChromeExtension #BuildInPublic
