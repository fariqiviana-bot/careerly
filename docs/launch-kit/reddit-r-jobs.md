# Reddit Post — r/jobs (Non-Renewing Passes & Zero Auto-Apply Spam)

**Suggested Title:** Why we ditched recurring-trial traps and auto-apply bots when building a job-search tool

> **Founder disclosure:** I built Farnavi (https://farnavi.com). Posting this transparently because the pricing dark patterns and mass auto-apply bots in the resume/job-tracker space frustrate a lot of people here, and we designed our product around the opposite defaults.

---

If you have ever spent two hours polishing a resume on a "free" site only to hit a paywall at export — followed by a $2.95 introductory charge that silently converts into a $29.95 4-week recurring subscription — you already know why job seekers hate resume software.

On the other side of the market, browser extensions routinely charge $29–$40/mo just to save job postings and autofill Workday forms, or they push "one-click mass auto-apply bots" that blast unreviewed applications across hundreds of listings (and quietly damage your reputation with recruiters when they hallucinate answers).

When we built Farnavi, we set four hard rules:

1. **Free actually lets you export cleanly ($0):** You get 1 active resume, 1 active cover letter, 3 watermark-free ATS templates (clean vector PDF export, no credit card required), 5 free AI rewrites, 3 free semantic JD scans, 2 Vision PDF imports, and your latest 3 version restores.
2. **Non-renewing job-search passes:** Most people only need a resume tool for a few weeks. Our **30-Day Pass is $15** once and our **90-Day Pass is $39** once (~$13/mo equivalent). Both expire cleanly and **never auto-renew**. If someone wants ongoing access, **Monthly Pro is $12/mo** with 1-click cancel anytime. All paid plans carry a **14-day refund window**.
3. **Human-in-the-loop autofill, zero auto-apply bots:** Our Manifest V3 browser extension (https://farnavi.com/extension) is $0, requests only `activeTab`, `storage`, and `scripting` (no `<all_urls>` background tracking), fills safe contact/role fields on Workday, Greenhouse, and Lever, strictly skips password/file/SSN/EEOC/salary/DOB fields, and never clicks Submit.
4. **No hallucinated metrics:** If an AI rewrite tries to invent an ungrounded percentage or dollar figure that isn't in your resume, our deterministic fact-guard blocks it before saving.

If you want to verify the claims against real tools (or read balanced side-by-side comparisons against major resume builders), both pages are public with no login required:

- Technical proof hub: https://farnavi.com/proof
- Side-by-side comparisons: https://farnavi.com/compare

If there's a dark pattern or ATS annoyance you think we missed, let me know in the comments.
