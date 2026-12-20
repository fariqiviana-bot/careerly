# Farnavi Proof-First Organic Launch Kit

This kit contains ready-to-publish, non-promotional launch posts and a 60-second demo capture script built around Farnavi's four verifiable technical proofs at `https://farnavi.com/proof`.

## Core Pricing & Policy Reference (Single Source: `lib/billing/plan-policy.ts`)

Keep every public reply aligned with these exact numbers:

- **Free ($0):** 1 active resume, 1 active cover letter, 3 watermark-free ATS templates (clean vector PDF export, no credit card required), 5 free AI rewrites, 3 free semantic JD scans, 2 Vision PDF imports, latest 3 version restores.
- **30-Day Pass ($15):** One-time payment for 30 days of full Pro access (all 8 templates, 20,000 AI words, 20 Vision PDF imports). **Never auto-renews.**
- **90-Day Pass ($39):** One-time payment for 90 days (~$13/mo equivalent). **Never auto-renews.**
- **Monthly Pro ($12/mo):** Monthly subscription with 1-click cancel anytime.
- **Refund Window:** 14-day refund window on paid plans.
- **Browser Extension ($0):** Free, least-privilege MV3 extension (`activeTab`, `storage`, `scripting` only) for Workday, Greenhouse, and Lever human-in-the-loop autofill — zero auto-apply bots.

## Included Files

1. `reddit-r-resumes.md` — Technical breakdown of raw ATS reading-order failures + 1:1 `.docx`/PDF parity (links to `/ats-xray` and `/proof`).
2. `reddit-r-jobs.md` — Anti-dark-pattern post contrasting non-renewing $15/$39 passes and human-in-the-loop autofill against recurring-trial traps (links to `/compare` and `/proof`).
3. `linkedin-founder-series.md` — Four standalone technical founder posts for LinkedIn (one per proof).
4. `demo-capture-script.md` — Exact 60-second screen-recording shot list covering all four proofs.

## Recommended Posting Sequence

| Day | Channel | Asset | Primary Link |
| --- | --- | --- | --- |
| Day 1 | Recording | `demo-capture-script.md` | Record all 4 crisp 60-second proof clips |
| Day 2 | LinkedIn | Post 1 (Raw ATS X-Ray) | `https://farnavi.com/ats-xray` |
| Day 3 | r/resumes | `reddit-r-resumes.md` | `https://farnavi.com/ats-xray` & `/proof` |
| Day 5 | LinkedIn | Post 2 (1:1 `.docx` + PDF Parity) | `https://farnavi.com/templates` |
| Day 7 | r/jobs | `reddit-r-jobs.md` | `https://farnavi.com/compare` & `/proof` |
| Day 9 | LinkedIn | Post 3 (`ai-fact-guard.ts` + MCP Server) | `https://farnavi.com/proof` |
| Day 12 | LinkedIn | Post 4 (Non-Renewing Passes + MV3 Extension) | `https://farnavi.com/extension` |

## Founder-Disclosure & Anti-Spam Rules (`r/resumes` & `r/jobs`)

1. **Always disclose at the top** that you built Farnavi. Never pretend to be a neutral "random user who just stumbled across it."
2. **Check subreddit rules and self-promotion threads first.** If a subreddit restricts links in the main body, publish the pure technical guide first and share the link only when permitted by moderators or requested in comments.
3. **Zero astroturfing or vote manipulation.** Never ask friends, alt accounts, or Discord groups to upvote or leave scripted replies.
4. **Zero fake social proof.** Never claim invented user counts, fabricated testimonials, or unverified star ratings. Only cite live, reproducible product behavior.
5. **Answer technical critiques openly.** If a user finds a parser edge case or layout bug, acknowledge it, log it, and fix it publicly.

## KPI Tracking Checklist (`P1-8` Telemetry)

Query `GET /api/admin/kpi-summary?days=30` (authenticated with your configured `ADMIN_API_SECRET`) on Days 3, 7, 14, and 30 after launch:

- [ ] Verify `/api/admin/kpi-summary?days=30` returns HTTP 200 and non-empty event counts.
- [ ] Log **ATS X-Ray conversion rate** (visitors who complete a public X-Ray run and continue into Studio/signup).
- [ ] Log **Time-to-First-Value (TTFV) rate** (new users who reach a usable resume or clean export).
- [ ] Log **Pass conversion rate** (share of paid upgrades choosing non-renewing $15/$39 passes vs $12/mo Pro).
- [ ] Log **Complaint / refund rate** (target near zero; review any refund request inside the 14-day window within 24 hours).
