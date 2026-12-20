# 60-Second Proof Video Capture Script

Record at **1920×1080 (60 fps)** in a clean, incognito browser window (except Clip 3's authenticated MCP step). Disable browser bookmarks bar and system notifications. All 4 clips can be recorded in under 15 minutes once production is live.

---

## Clip 1 — Raw ATS Reading-Order X-Ray (60s)

- **00:00–00:08:** Open `https://farnavi.com/proof` in an incognito window. Scroll briefly to **Proof 1** and click **Verify It Yourself** to land on `/ats-xray`.
- **00:08–00:18:** Point out there is no login modal or cookie wall. Click the **1-click sample** button (or upload a test resume PDF).
- **00:18–00:38:** Scroll through the **raw reading-order plain text** panel alongside the **26-criteria deterministic checklist**. Highlight that zero lines or warnings are blurred.
- **00:38–00:52:** Show a specific pass/warning/fail item and note how the plain text reveals the exact reading order an ATS receives.
- **00:52–01:00:** End cleanly on `/ats-xray` showing the full unblurred result.

**Verifiable output on screen:** Raw extracted text layer + all 26 checklist items visible with zero login.

---

## Clip 2 — 1:1 .docx + Watermark-Free PDF Parity (60s)

- **00:00–00:10:** Open `https://farnavi.com/templates/ivy-league-resume-template`. Show the free `$0` label and A4 / US Letter details.
- **00:10–00:25:** Click to download the free `.docx` sample. Open it in Microsoft Word (or LibreOffice/Google Docs) and highlight/type directly inside a heading and bullet to prove it is real editable text, not a rasterized image.
- **00:25–00:45:** Switch to Farnavi Studio (`/try` or a Free account), export a PDF on one of the 3 free ATS templates, and open the exported PDF.
- **00:45–01:00:** Zoom in on the header, body text (drag cursor to prove selectable vector text), and footer margin (confirm zero watermark).

**Verifiable output on screen:** Editable `.docx` text + selectable, watermark-free vector PDF footer.

---

## Clip 3 — Deterministic `ai-fact-guard.ts` + OAuth MCP Server (60s)

- **00:00–00:12:** Open `/settings` → **Integrations**. Show the **AI Assistants & MCP Server** card, endpoint URL (`/api/mcp`), and Claude/Cursor JSON snippet.
- **00:12–00:22:** Click **Create MCP Token** (show the one-time token banner, then blur/revoke the token immediately after recording).
- **00:22–00:38:** Run a live `update_resume_section` request containing fabricated metrics (`+310%`, `$9.8M`) against a bullet grounded in `40%` / `12 services`. Highlight the JSON response: `"blocked": true`, `"code": "FACT_GUARD_BLOCKED"`, `"unverifiedMetricsFound": ["+310%", "$9.8M"]`.
- **00:38–00:52:** Run a grounded `update_resume_section` with `**bold**` and a safe `https://` link. Highlight `"passed": true` and `"backupLabel": "Pre-MCP backup"`.
- **00:52–01:00:** Refresh version history in Studio to show the `Pre-MCP backup` snapshot exists and the original metric survived untouched. Revoke the demo token afterward.

**Verifiable output on screen:** `FACT_GUARD_BLOCKED` JSON response + `Pre-MCP backup` snapshot.

---

## Clip 4 — Non-Renewing Passes & Free MV3 Extension (60s)

- **00:00–00:15:** Open `https://farnavi.com/pricing`. Highlight the 4 transparent tiers: Free ($0), 30-Day Pass ($15, never auto-renews), 90-Day Pass ($39, never auto-renews), Monthly Pro ($12/mo, 1-click cancel), and the 14-day refund window.
- **00:15–00:28:** Open `https://farnavi.com/extension`. Show the 3-permission breakdown (`activeTab`, `storage`, `scripting`) and the strictly refused sensitive-field list.
- **00:28–00:48:** Open a Greenhouse/Lever/Workday test application page with the unpacked extension pinned. Click **Fill This Form**. Show contact fields populate immediately while password/SSN/EEOC fields remain blank and the Submit button is untouched.
- **00:48–01:00:** Click **Save Job to Farnavi** to show the clean handoff into `/capture`. End on `https://farnavi.com/proof`.

**Verifiable output on screen:** Exact pricing table + extension status message (`Filled X field(s). Skipped Y sensitive field(s). Review and click Submit manually.`).
