# FARNAVI · Résumé editor (Studio) rebuild · coding-agent brief

You are implementing the approved FARNAVI editor in the `careerly` repo, route `app/(app)/editor/[id]/page.tsx`.
Design is final (frame v20, approved 2026-12-13). Your job: match it, wire it to the real store and data, keep the app working.

Read this whole file first. Then do the tasks **in order**, one commit per task (or per sub-task when marked).
After each task: `npm run build` must pass, then run the visual check for the screens that task lists.
**Stop and report after each task**: files changed, build result, diff % per screen, anything you could not match, and every place where the design and the repo disagree (do not silently pick one).

---

## 0. Setup

1. Finish the dashboard work first (dashboard kit + `PROMPT-frame-v10.md`). Then branch `feat/editor-v20` from your current dashboard branch, so both share the same tokens.
2. Copy this kit into the repo as `design/editor-kit/` (`golden/`, `gallery/`, `tokens/`, `scripts/`). Commit alone: `chore(design): add editor kit v20`.
3. Visual check (dev server running), one screen at a time:
   `node design/editor-kit/scripts/compare-editor.mjs 01-write-root "http://localhost:3000/editor/<demo-id>?panel=write"`
   Output: `design-check/editor-<screen>/compare.html` (red = differs). Viewport 1440×900, reduced motion.
   Target per screen: **under 5%** (real data text differs a little; layout, spacing, colours, radii, shadows must not).
   Add a dev-only demo document with the sample data in the golden (Sara Navid, Product Designer) so screens are comparable. Use `?panel=write|design|check|tailor` and `?doc=resume|cover|references` so each golden state is reachable by URL.

### Source of truth, in this order
1. `golden/NN-*.html` — 16 main screens. **Open each in a browser and read its CSS** (the frame is in the last `<style id="frame19">` block, it overrides earlier rules). Copy values; don't eyeball the PNG.
2. `gallery/gNN-*.html` — 15 extra states (lists, editing, dates, drag, Add section, custom section, wide panel…).
3. This file. If golden and this file disagree on behaviour, this file wins; on looks, golden wins.

**RULE #1 · NEVER BUILD A RÉSUMÉ PAGE (Viana, 2026-12-13).** The white page in the middle of every golden/gallery screen (résumé, cover letter, references) is a hand-drawn placeholder. **Do not recreate it, copy its HTML/CSS, or design any page of your own.** The canvas shows only and exactly the site's own templates, through the existing renderer (`components/render`, the `series-*` files) and the assets in `public/templates/{id}/`. You build only the editor *around* the page: top bar, rail, panels, page bar, menus, sheets, highlights. If a template cannot show something (a section, a cover letter, a references page), report it; do not draw a substitute. The compare script hides the page area on both sides, so never change a template to lower the diff %. Give the canvas page wrapper `data-ed-paper` so the script can hide it.

---

## HARD RULES (from AGENTS.md — breaking these breaks the app)
- NEVER `npx shadcn init`. Don't `shadcn add` components that already exist in `components/ui/`; wrap/edit those.
- NEVER `next/font/google`. Fonts are self-hosted (already done in the dashboard kit; reuse).
- See RULE #1: the page on the canvas is always a real site template. Never a page you made.
- Colours: tokens only in `app/globals.css :root` (Task 1). Don't change or delete existing variables. No hex in components — `var(--app-*)` / `var(--ed-*)`.
- **Template colours are immutable** (`public/templates/{id}/meta.json`, `design.json`). The editor chrome never recolours a document.
- No hidden paywalls: a Pro/Pass item is marked before use, the limit is written on the button ("2 of 3 this month"), "Free ✓" is always visible in the page bar when the document is free to export.
- Every number has a denominator or a time range ("25 of 28 checks", "248 words · fits 1 page").
- Icons: `lucide-react` only, stroke 1.7, never emoji. Keep our own existing brand icons.
- LTR only. Document language comes from the backend list; it controls dates, "Present", section titles and spell-check.
- No new heavy dependencies. Use what is installed (`cmdk`, `sonner`, `@number-flow/react`). For drag & drop use what the repo already has; if nothing, ask before adding one.
- Keep the existing editor logic (store, autosave, export API clients, entitlements). You are replacing markup and styles, and adding the behaviours below. Don't rewrite `lib/store.tsx`; extend it.

### The look in one paragraph (frame v20)
Flat surfaces on a soft sage/mist background. **No outline rings or 1px strokes** around cards, rows, inputs, chips or buttons. Selected = soft tint (`--ed-select`) + check badge. Hover = slight lift + `--ed-lift-shadow`. The top bar is NOT a card; it sits on the page. The panel is a flat sheet (`--ed-panel-bg`, radius 20, no shadow) with white iOS grouped rows inside. The paper is the only thing with a real shadow. **Glass only on floating controls**: the page bar (dock), the preview pill, menus, popovers, sheets, toasts. Never on content. The only ring allowed anywhere is the keyboard focus ring: `:focus-visible { outline: 2px solid var(--app-forest); outline-offset: 2px }`.

---

## Task 1 · Tokens + editor shell  (golden 01)
- Paste `tokens/editor-tokens.css` at the end of `:root` (keep one copy of names that already exist from the dashboard v10 update).
- Create `app/editor-ui.css` (import once in the editor page or `app/(app)/layout.tsx` after `app-ui.css`). Only `var(--…)`.
- Page background: the two radial washes over `--app-bg`, `background-attachment: fixed`. No dot grid.
- **Top bar** (no card): back chevron · doc title + "Saved" dot · centred doc tabs (Resume · Cover letter · References, pill tabs, selected `--ed-tab-on`) · undo/redo · checks ring "25/28 checks" · Ask Sage `⌘J` · **Export** (primary, the label is "Export", never "Download PDF").
- **Rail** (76px, transparent): Write · Design · Check (badge = open issues) · Tailor; help + avatar at the bottom. Active tile uses its mode tint (`--app-active`, `--ed-tint-design|check|tailor`), no ring, no shadow.
- **Panel**: flat sheet, width `--ed-panel-w` (440 when window > 1600px). **Resizable** by dragging its right edge: min 340, max 560; hairline + `col-resize` cursor on hover; double-click resets; drag below min collapses; `⌘\` toggles; width saved per user; canvas re-zooms live to fit.
- **Canvas**: Recruiter view / ATS view pills top-left; centred paper with `--ed-paper-shadow`; **page bar** (glass pill, bottom centre): Edit on page switch · 1 page / 2 pages · A4 / Letter · zoom − 92% + · status text (e.g. "1 blank to fill before download" / "Free ✓").
- Save state in the title: Saved / Saving… / Not saved · Retry.
- Check: 01-write-root.

## Task 2 · Write: root, sections, Add section  (golden 01, 02, 04 · gallery g01, g03, g15, g16)
- iOS grouped list with push navigation (level 1 = sections, level 2 = a section, level 3 = an item). Back chevron + title, "Edit"/"Done" on the right. Push/pop 220ms; reduced motion = fade.
- Root: search field "Search sections and lines" `⌘F`; next-step card ("Add a result to Klarna · Next step · about 2 min" + Go) — a completion path, never a score; groups HEADER · MAIN COLUMN · SIDE COLUMN · HIDDEN ON THIS VERSION; each row = line icon, name, one status line ("3 roles · 8 yrs 6 mos"), count badge for open questions; "Add section" at the bottom.
- Sections view (02, 04): Page 1 / Page 2 / Sidebar dividers; drag rows between them (lift + drop marker on the paper). Swipe or right-click: Hide · Rename · Move to page 2 · Delete — **Delete has Undo (toast), no confirm dialog**.
- **Every section works in every template.** One data model; switching templates never deletes or hides data. Six universal block types every template must render: Entries, Tags, Levels, Text, Key-value, Quote/Reference. Add a template manifest (per template: per section `native | fallback`, allowed areas `main | sidebar`, role-intro support). Fallback uses the template's own heading style, rules, spacing — never a grey box. If a section doesn't fit the sidebar it moves to main, with a toast only when something moved ("Languages moved to the main column in Berlin · Undo").
- New résumé starts with the template's own default sections (from its manifest). **Add section** sheet (g15): Suggested for you · All sections (already added = check, still listed) · Custom section (g16: Text / List / Tags, live preview "in Berlin", where it lands).
- Check: 01, 02, 04, g01, g03, g15, g16.

## Task 3 · Write: each section  (golden 03, 05, 06 · gallery g02, g04, g06–g14)
- **Contact** (05): avatar initials, name, headline; email, phone, city + country (no street address); labelled links (LinkedIn / Portfolio / GitHub / ORCID); "On the page" switches (Photo only if the template supports it, else the honest line "This template has no photo"); More details behind a button with the country privacy note.
- **Summary** (06): text with target counter "300–600 characters", tone segmented (Short · Balanced · Detailed), Sage draft from Experience, versions (General / Tailored).
- **Experience** (03, g01, g02, g10): company → roles; "Add another role at Klarna"; type; smart dates (g06: "Mar 2022", "2022", "03/22" accepted; "I still work here"; end-before-start warning; overlap note); bullets as separate rows (Enter = next, ⌥↑↓ move, each: Hide / Duplicate / Improve / Shorten, length hint 1–2 lines); bullet bank with a check per bullet = printed on this version; role intro (g10: Intro + lines / Lines only / Paragraph). Hold or right-click menu (g09): Open · Duplicate · Move to another company · Add a promotion here · Copy as text · Delete.
- **Education** (g13): degree, field, school, dates, "Still studying → Expected Jun 2027", grade in any scale with Show grade switch, thesis / courses / honours.
- **Skills** (g12): quick add, suggestions from the target role, groups, optional word levels (no bars/stars by default), "Not shown in any role yet" hint.
- **Languages** (g14): CEFR A1–C2 / Native segmented, optional certificate.
- Edit on page (g08): typing on the paper and the panel stay in sync both ways (< 100 ms).
- Wide panel (g11): the resize handle state.
- Panel ↔ canvas sync for every section: opening a row highlights its block on the paper (`--ed-highlight`) and scrolls to it; clicking a block on the paper opens its row.
- Check: 03, 05, 06, g02, g04, g06–g14.

## Task 4 · Sage in Write (inside the screens above · golden 01, 03, 07)
- **Sage asks first**: a bullet with no result → a question with ready answers + "Type my own" (g01).
- Every Sage change is a card: **Use it · Edit · Keep mine** (or Use it · Pick another · Skip). One Sage rewrite = one undo step.
- **Sage never invents.** It only uses numbers and skills the user wrote. A new number appears as a blank `[__%]` (`--ed-blank-bg` / `--ed-blank-ink`). Under each Sage-made line: a source chip "from your note about …" / "from your resume, nothing new added".
- Unfilled blanks block export; the page bar says "1 blank to fill before download". The export menu offers "Export without that line" as the escape.
- Check: re-run 01, 03, 07.

## Task 5 · Multi-page + page bar  (golden 04)
- Dashed page break + page number on the paper; live overflow text in the page bar ("Page 1 runs over by 6 lines").
- Fit to 1 page / Fit to 2 pages: one click → card "What changed: spacing compact, text 10 pt" + Undo. Minimum text 9 pt.
- Keep together: a role header never splits; a section title always goes with its first item; split only between bullets. Start on new page per section. Page 2 gets a small header (name + "2 of 2").
- When over target, Sage suggests a specific cut ("Hide 2 oldest bullets at Zalando") — never deletes by itself.
- Check: 04.

## Task 6 · Cover letter + References  (golden 07, 08)
- The store already has `activeTab: "resume" | "cover" | "references"`, `coverLetter`, `references`. **Use it as the one source of truth** (`activeDoc`). The top doc tabs, the panel's segmented control, the canvas, the page bar, Export and Check all read it. URL keeps it (`?doc=cover`).
- Switching the doc swaps the canvas within one frame to that document **in the same template series** (same header, fonts, colours as the résumé). The template's own cover/references look is in `public/templates/{id}/preview-cover-*.png` and `preview-references-*.png` (+ the DOCX/PDF there). Golden 07/08 show only what the panel does; the page itself is the template's own cover letter / references design. If a template has no such design, report it — don't make one.
- **Cover letter** (07): To (recipient · company), Role, Job ad (Linked ✓); blocks Opening · Why me (2–3 proof lines from résumé bullets, each with a source chip) · What I'd do first (optional) · Closing; counter "248 / ~300 words · fits 1 page"; Sage asks "Why this company, in your words?" before writing that block. Header comes from the résumé and stays linked ("Header updated from your resume"). The sent version is locked and saved on Apply.
- **References** (08): "Show on resume as 'References available on request'" switch; People list with consent status pills (Agreed · date / Asked · waiting / Not asked); "For this application · N26" checklist — only people who **agreed** can be sent; a person still waiting shows on the canvas with the non-printing tag "Waiting for her OK · not sent yet" and is **left out of the exported file**. Privacy line: "Use work contacts, not personal numbers".
- Acceptance test (Playwright): switch Resume → Cover letter → References → Resume; screenshot each and assert the paper's title/blocks match the active doc; edit one field per doc and assert the paper text changes.
- Check: 07, 08.

## Task 7 · Design panel  (golden 09)
- Template grid with filters (All · ATS-safe · 1 column · 2 columns); hover = live preview on the paper with the floating preview pill "Previewing Ivy League · fits on 1 page · Apply · Esc"; click applies. Selected template = tint + check badge (no ring). Pass templates marked before use.
- Page: text size S/M/L, spacing slider, photo switch (off = "Off is safer for ATS"). Note: "Colours come with the template and stay as designed."
- Check: 09.

## Task 8 · Tailor panel  (golden 10)
- Job card (company, role, "Fits 7 of 9"); "What the job asks" list with where each is proven ("Klarna line", "18 interviews", "added, you confirmed", "not in your resume"); suggested changes one at a time with Use it · Edit · Skip; Sage asks first for missing proof. Works on a **copy** ("Copy of Elegant Resume"); the original is untouched ("Tailored copy · Nova Labs" pill on the canvas, "Open original").
- The limit is on the button ("Tailor · 2 of 3 free this month") — take the real number from the entitlements API.
- Check: 10.

## Task 9 · Check + ATS view  (golden 11, 12)
- Check (11): ring "25 of 28 pass · 3 to fix · about 2 min", "Fix next"; To fix list (each: why + one action, e.g. Answer Sage / Show on page / Ignore); Passed groups with counts ("8 of 8"); "Match to a job ad" with its real limit; footer key hints. Rows link to the block on the paper.
- ATS view (12): what an ATS reads from the PDF, field by field, "every part found"; warnings for two-column templates ("May not read well in some ATS" + "Make an ATS copy").
- Check: 11, 12.

## Task 10 · Export + plans  (golden 13–16)
- Export menu (13) from the top-bar Export button: doc chooser (Resume · Cover letter · References), formats with honest labels (PDF, Plain text, Word …), "Before you send" checklist (file matches editor · name · blanks), "Fill 1 blank to export" / "Export without that line". Pre-export check: compare the final PDF page count with the editor; warn if different.
- Pass feature in use (14): honest choice — **Export free** (closest free template, editor unchanged) or the Pass. Never a surprise.
- Plans sheet (15) and done state (16: Downloaded · saved version "Downloaded Dec 13" · next steps: cover letter for N26 / add to tracker / copy share link).
- **Prices, limits and the watermark come from the repo, not from the mock.** Read `lib/billing/*` (features, entitlements, branding) and the pricing page. If the mock text differs from the repo (prices, "no watermark", Free limits for Match / Tailor / Sage words), keep the repo behaviour, show the repo's real values, and **list every difference in your report**. Do not change billing logic or prices without Viana's OK.
- Check: 13–16.

## Task 11 · States, keyboard, accessibility, polish
- States: empty (one sentence + one button, g03), saving, offline (changes kept, "Not saved · Retry"), import error, conflict (keep both versions). Import shows "12 of 14 items read" + "Check these" — nothing silently dropped.
- Undo groups; named versions ("Before tailoring", "Sent to Nova Labs").
- Keyboard: ⌘K jump to section · Enter next item · ⌥↑↓ move · ⌘⌫ delete · Esc close · ⌘J Sage · ⌘Z / ⇧⌘Z · ⌘\ panel. **Every gesture (drag, swipe, hold) also works by keyboard and from the ⋯ menu.**
- WCAG 2.2 AA: text ≥ 4.5:1; small grey text not lighter than `#6B736E` (`--app-ink-3` or darker); targets ≥ 24px (rows 44px); visible focus; `aria-label` on icon buttons.
- Motion: hover 120ms · push/pop 220ms · menus/sheets 250ms spring · lift scale 1.02–1.04. `prefers-reduced-motion` → opacity fades only. Glass fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency`: `--ed-glass-fallback`, no blur.
- Leftover sweep in editor CSS: no `box-shadow: 0 0 0 1px`, no `inset 0 0 0` rings, no `border: 1px solid` on cards/rows/buttons/inputs, no gradients on buttons or active tiles, no dot grid.
- Template test: render the full sample résumé (all sections + one custom section) in **every** template; nothing missing, nothing overflowing, no data loss after switching templates back and forth. Report a table: template × section → native / fallback / broken.
- Final: run the visual check on all 16 golden screens and report the table of diff %.

---

## Words
Use the exact copy in the golden/gallery HTML (buttons, labels, empty states, Sage lines). Don't rephrase. Sample names and numbers (Sara Navid, Klarna, N26…) are demo data only.

## Screen index
golden: 01 write-root · 02 write-sections · 03 write-experience · 04 write-pages · 05 write-contact · 06 write-summary · 07 cover-letter · 08 references · 09 design · 10 tailor · 11 check · 12 check-ats · 13 export · 14 export-pass · 15 plans · 16 export-done
gallery: g01 list · g02 role · g03 empty · g04 add-line · g06 dates · g07 line · g08 edit · g09 hold-drag · g10 role-intro · g11 wide-panel · g12 skills · g13 education · g14 languages · g15 add-section · g16 custom-section
