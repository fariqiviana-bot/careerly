# FARNAVI · Dashboard rebuild · coding-agent brief

You are implementing the approved FARNAVI dashboard (Home) in the `careerly` repo.
Design is final. Your job is to match it exactly, with real data, and keep the app working.

Read this whole file before writing code. Then do the tasks **in order**, one commit per task.
After each task: run `npm run build` (must pass) and the visual check (Task 0 explains it).
Stop and report after each task with: what changed (file list), build result, diff %, and anything you could not match.

---

## 0. Setup

1. Branch: work on `feat/app-ui-v5` (current head `31d7243`). Create `feat/dashboard-v8` from it.
2. Copy this kit into the repo as `design/dashboard-kit/` (folders: `golden/`, `gallery/`, `overlays/`, `tokens/`, `scripts/`). Commit it alone: `chore(design): add dashboard kit v8`.
3. Install the Playwright browser once: `npx playwright install chromium`.
4. Visual check, with `npm run dev` running:
   `node design/dashboard-kit/scripts/compare-dashboard.mjs http://localhost:3000/dashboard`
   It writes `design-check/` (add `design-check/` to `.gitignore`). Open `design-check/compare.html`. Red = differs from golden.
   Target: **under 4% pixels differ** at the end (text from real data will differ a little; layout, spacing, colours, radii, shadows must not).

### Source of truth, in this order
1. `golden/dashboard-v8.html` — the full page. **Open it in a browser and read its CSS.** Every size, colour, radius, shadow and gap is there. Copy values; do not eyeball the PNG.
2. `gallery/gal-dash-N-*.html` — every component in every state (hover, focus, pressed, loading, empty, error) and the behaviour notes. If golden and a gallery disagree, the **gallery wins for states**, golden wins for the default layout.
3. `overlays/dashboard-v7-ctx|pal|nc.html` — context menu, ⌘K palette, notification sheet.
4. This file.

---

## HARD RULES (from AGENTS.md — breaking these breaks the app)

- NEVER run `npx shadcn init`. NEVER `shadcn add` for: button, dialog, sheet, dropdown-menu, tooltip, drawer, select, tabs, accordion, checkbox, radio-group, switch, slider, progress, avatar, scroll-area, command, sonner. Edit/wrap the existing files in `components/ui/` instead.
- NEVER use `next/font/google`. Fonts are self-hosted (see Task 1).
- Do NOT create `app/page.tsx`. On this branch the dashboard is `app/(app)/dashboard/page.tsx`. Keep that route.
- Colours: add new tokens to `app/globals.css :root` only (Task 1). Do NOT change or delete any existing variable there. No hex values in components or page files — use `var(--app-*)`. (Exception allowed: existing `lib/catalog.ts` STATUS classes — leave them.)
- Template colours are immutable (`public/templates/{id}/meta.json`). The dashboard never recolours a resume thumbnail.
- UX rules: one name per status everywhere · empty state ≠ loading · no hidden paywalls (the limit is written on the button) · every number has a denominator or a time range · disabled buttons say why · placeholder is never a label.
- Icons: `lucide-react` only, stroke 1.7, line icons, never emoji. Mapping table in section 5.
- No new heavy dependencies. Allowed: `@fontsource/fraunces`, `@fontsource/jetbrains-mono` (or copy the woff2 files from `design/dashboard-kit/golden/fonts/` into `public/fonts/`). `cmdk` is already installed — use it for ⌘K.

---

## Task 1 · Tokens and fonts

- Paste the contents of `tokens/app-tokens.css` at the END of the `:root { }` block in `app/globals.css`.
- Fonts: self-host Fraunces (400, 500), Inter (400, 500, 600 — already in `public/fonts/Inter`), JetBrains Mono (500) with `@font-face` + `font-display: swap`. Point `--app-font-serif/sans/mono` at them.
- Create `app/app-ui.css` (imported once in `app/(app)/layout.tsx`, after `farnavi-ds.css`). All dashboard component styles go there or in CSS modules, using only `var(--app-*)`.
- Page background (scoped to `.app-v5`): `--app-bg` + the two soft washes + faint dot grid, exactly as in golden `body`.
- Glass helper class `.app-glass`: `background: var(--app-glass); backdrop-filter: blur(var(--app-glass-blur)) saturate(var(--app-glass-sat)); box-shadow: var(--app-glass-edge)`. Fallback: `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)` → `background: var(--app-glass-fallback)`, no blur.
- **Glass only on the functional layer** (top bar, sidebar, menus, sheets, live pill, hover action bars). Never on content islands, cards, or text blocks.
- Acceptance: build passes; no visual change yet except fonts; `grep -rn "#[0-9a-fA-F]\{6\}" app/app-ui.css` returns nothing.

## Task 2 · App shell: sidebar (gallery 1) + top bar (gallery 2)

File: `components/app-shell.tsx` (keep its routing/store logic; replace the markup/styles).

**Sidebar** — edge-to-edge, full height, `position: sticky; top: 0; height: 100vh`, width `--app-sidebar-w` (244px), glass, right hairline only, no radius.
- Top: logo mark (30px obsidian tile, leaf line icon) + "Farnavi" in serif 18/500 + collapse icon.
- Nav, exactly these 6, in this order: Home · Documents (count) · Find jobs · Job tracker (count) · Interviews · Sage (hint `⌘J`). Row 38px, radius 10, icon 16px in a 28px slot.
- Active row = light **sage tinted glass tile** (gradient + 1px forest-18% ring + inner top highlight), text forest 600. Inactive = flat, ink-2. Hover = `--app-fill-1`. No coloured icons when inactive.
- Bottom: Help · "Go Pro" card (white 70%, hairline, "8 more templates and unlimited checks", secondary button "See plans") · user row (avatar initials, name, plan, settings icon).
- Counts come from the store (`docs.length`, `tracker.length`). Hide a count when it is 0.
- Behaviours (gallery 1): stays fixed while page scrolls; `⌘\` collapses to a 76px icon rail with tooltips; right-click a nav item → small glass menu (Open in new tab, Pin/Unpin); keyboard ↑/↓ inside nav.

**Top bar** — 54px, glass, radius 16, sits at the top of the main column with 12px outer gap.
- Left: breadcrumb "Home" 13/500.
- Center: **live pill** (light glass capsule 34px). Shows only while a background job runs. States (gallery 2): neutral running (ring progress), sage done (check, auto-hides after 4s), gold needs you, red stopped. Ring = conic-gradient with radial mask, 3px stroke, starts at 12 o'clock. Text: "Sage is checking {doc} · 18 of 28" + "View" chip. Click → expands into a glass sheet with the steps.
- Right: Search field 240×36 ("Search", `⌘K` key hint, opens palette) · bell (heather dot when unread) · primary button "New document".
- Buttons (approved): **primary** = capsule (radius 999), `--app-btn-primary` background, `--app-btn-primary-ink` text, `--app-btn-primary-shadow`, soft diagonal sheen `::before`, **no halo/glow ring**. **Secondary** = white glass capsule (`--app-btn-secondary` + its shadow). Height 36 (32 small). Make these variants on the existing `components/ui/button.tsx` (add `variant="app-primary" | "app-secondary"`), do not regenerate the file.
- Acceptance: sidebar + top bar match golden within the diff; keyboard focus ring visible (2px white + 2px forest).

## Task 3 · Hero island (gallery 3)

Island: radius 22, `--app-island`, 1px white border, `--app-shadow-island`. Grid `1fr 380px`.
- Left: date ("Saturday, December 12", ink-3 12.5) · greeting serif 34/400 "Good afternoon, {firstName}" (morning <12, afternoon <18, evening) · **Ask Sage** field 46px (heather tinted tile with spark icon, placeholder "Ask Sage, or describe the job you want…", `⌘J` hint, forest circle send button) · 4 suggestion chips (New resume, Tailor to a job, Cover letter, Check a resume) · hairline · **one Next step** row (gold tile + title + one line + one primary button).
- Next-step priority (first that applies): no resume → "Make your first resume" · resume has failing checks → "Fix N issues in {doc}" · interview within 3 days → "Prepare for {company}" · has a passing resume, nothing tailored → "Tailor {doc} to a job" (button "Paste a job ad") · otherwise "All set" (quiet, no button).
- Right art: green→heather gradient, the user's real resume first page as thumbnail (use existing `LiveDocThumb`), slight rotation, second sheet behind, glass badge bottom-left "28 of 28 checks · 2h ago".
- Ask Sage submit opens the existing `AiAssistantDrawer` with the text.

## Task 4 · Your progress (gallery 4)

Header: serif 21 "Your progress" + range text "this week · Mon 7 – Sun 13 Dec" (clickable: This week / Last week / Last 30 days, always shows the dates) + segmented tabs Resume / Job search / Interviews (white sliding thumb, 220ms spring, ←/→).
KPI strip: 4 cells, `--app-fill-1`, hairline separators, radius 16. Each: label 12.5 ink-3 · value Inter 600 26 tabular + small "of N" · one sub line or a forest text link.
- **Resume tab**: Checks passed · {doc} `28 of 28` (+ thin forest bar) · Resumes `3` "2 edited this week" · Tailored this week `0` "None yet · Tailor one" · Cover letters `0` "None yet · Write one".
- **Job search tab**: Applications sent `2 of 5 goal` · Saved jobs `4` "1 closes in 3 days" · Replies `1 of 2 sent` · Interviews booked `1` "Tue, Dec 15 · Prepare".
- **Interviews tab**: Upcoming `1` · Questions prepared `6 of 10` · Practice sessions `0` "None yet · Practise with Sage" · Past interviews `0`.
- Rules: zero is shown with its one action; no goal → no bar, "Set a weekly goal"; bar never past full; comparison vs last week is neutral grey text, never red/green arrows; hover = whole cell is a link (lifts to white, says where it goes); label tooltip says how it is counted (500ms delay). Digits roll 260ms when values change; reduced motion = fade.
- Data: derive from store (`docs`, `tracker`, `interviews`). If a number has no real source yet, render the **empty** version of that cell, never a fake number.

## Task 5 · Recent documents (gallery 5)

Header "Recent documents" + "{n} documents" + "All documents →". Grid 4 columns gap 14: newest 3 documents + "New document" tile.
- Card: thumbnail 168px, radius 14, `--app-thumb-bg`, real first page 118×160 centered (LiveDocThumb). Glass badge top-left: green dot "28 of 28" · gold dot "25 of 28 · 3 to fix" · ring "Checking 18 of 28" · grey "Not checked". Name 13.5/500, meta 12 ink-3 "Resume · edited 2h ago" (relative <24h, then date). Tailored copies show gold "Tailored" tag and company in the name; cover letters use a letter-layout thumb.
- Hover (desktop only): lift 2px 120ms, glass action bar at bottom: Open (forest), Tailor, PDF. Press scale .98.
- Keyboard: Tab between cards, ↵ opens, **Space = Quick Look** (large preview sheet, ←/→ next, Space/Esc close), ↵ on focused name = rename (Finder style, name pre-selected, Esc cancels).
- Right-click / long-press 350ms → card lifts 1.04, page dims + 2.5px blur, glass capsule above (Tailor, PDF, Ask Sage) and glass menu below: Open ↵ · Open in new tab · Rename · Tailor ⌘T · Write cover letter · Run checks · Duplicate ⌘D · Download PDF · Change template · Move to Trash ⌘⌫ (red). See `overlays/dashboard-v7-ctx.html`.
- Delete: **no confirm dialog**; Telegram-style undo bar bottom-center with 8s countdown ring, ⌘Z works; item goes to Trash for 30 days. (Use existing `sonner`.)
- Select mode: ⌘-click, header turns into an action bar "2 selected · Download PDFs · Move to Trash · Cancel"; ⌘A all; Esc leaves.
- Free plan at limit: New document tile says "New document · 3 of 3 used" + "See plans" (no hidden wall).

## Task 6 · Job matches (gallery 6) — left island of the bottom row

Bottom row grid: `1.1fr 1fr`, gap 14.
- Header "Job matches" + "Product Designer · last 7 days · 4 new" + "Find jobs →".
- Up to 4 rows: 40px company monogram tile · title 14/500 + tag (New sage / Closes in N days gold, only ≤3 days / Saved grey / Applied sage) · meta line "Company · City · Mode · Salary · age" · right: "Fits **7 of 9**" + 9 small bars (gold bars when under 5). **Never show a percent.** New-since-last-visit = small forest dot left of the row.
- Hover: fit counter swaps for actions (bookmark, Tailor secondary, View primary). ↑/↓ rows, ↵ open, S save, T tailor.
- Long-press / force click = peek card (what you meet ✓ and what is missing). Swipe right = Save, left = Hide (with Undo). Pull-to-refresh on touch; "Updated 12 min ago · checks every 6 hours".
- Footer credit line exactly: "From public job boards. Board list: StoreSignal, CC BY 4.0."
- Data: `jobs` from store. "Fits N of 9" must come from a real requirement check; until that exists show the **empty state** from gallery 6 ("No matches yet. Save a job or paste an ad, and Sage shows how well you fit." + Paste a job ad / Find jobs). Do not invent fit numbers.

## Task 7 · Coming up · Next 7 days (gallery 7) — right island

Replaces the old "This week" block completely (it repeated Progress numbers).
- Header serif "Coming up" + "Next 7 days · Sat 12 – Fri 18 Dec" + ←/→ week arrows. "Back to today" (T) appears only when not on the current week.
- Day strip: 7 tiles 58px; today = forest tile white text; dots under days: mist = interview, gold = deadline, sage = follow-up. Click a day filters; click again/Esc clears.
- List: max 3 items sorted by time: when (bold day + time) · 3px colour bar · title + meta · one action (Prepare primary / Apply secondary / Draft secondary with spark). Overdue = gold, pinned top, **never red**. Done = struck through until day ends.
- Footer: "Job tracker · 6 jobs · Open tracker →" + stage bar + legend with counts. Stage names must match Job tracker exactly: **Recommended, Saved, Ready to apply, Applied, Interviewing**. → In `lib/catalog.ts` change only the `shortlist` **label** from "Shortlist" to "Saved" (keep the id) so the name is the same everywhere.
- Empty: "Nothing in the next 7 days. Interviews, deadlines and follow-ups show up here by themselves." No fake tasks.
- Data: interviews + tracker items with dates. Relative times update live ("in 45 min"); in the last 5 minutes the item moves into the live pill.

## Task 8 · Overlays (gallery 8)

- **Context menu** (shared component, glass, radius 14, items 32px, shortcut hints in mono, separators, destructive item red): built on existing `components/ui/dropdown-menu.tsx` (Radix ContextMenu may be added as `components/ui/context-menu.tsx` by hand — do not use the shadcn CLI).
- **⌘K palette**: `cmdk` inside the existing `dialog.tsx`. Width 680, glass, filter chips ⌘1 All · ⌘2 Documents · ⌘3 Jobs · ⌘4 Actions, recent items, quick keys footer (↵ open, ⌘↵ new tab, Tab filter, Esc close), footer note "Hidden pages show here too". See `overlays/dashboard-v7-pal.html`.
- **Notification sheet** (bell): glass sheet from the top-right, groups Now / Today / Earlier, stacked groups "+1 more from Job tracker", inline actions, "Mark all read". See `overlays/dashboard-v7-nc.html`.
- Shared: open = spring 250ms (`--app-spring`) with tiny overshoot; close 150ms ease-out; backdrop `--app-dim` + 2.5px blur; Esc closes; focus trapped and returned; touch long-press 350ms; `prefers-reduced-motion` → fade only.

## Task 9 · Page states (gallery 9)

- First visit (no documents): "Welcome, {name}", one next step "Make your first resume" (New resume + Import a PDF), empty sections are **hidden**, pencil-leaf line illustration.
- Loading: skeleton in the real layout, shown only after 300ms, shimmer 1.4s; use existing `components/ui/skeleton.tsx`. Never a centered spinner.
- Offline (`navigator.onLine` + fetch failures): live pill gold "Waiting for network…", cached page stays, Ask Sage disabled with reason, edits queue with clock icon → tick when synced.
- One section failed: error stays inside its island ("Couldn't load job matches. The job boards didn't answer. Trying again in 20 s." + Try now). Retry 20s → 1min → 5min → stop.
- Everything failed: use `app/error.tsx` styling: leaf, "Farnavi isn't loading right now", "This is on our side, not yours. Your documents are safe.", Try again / Status page, mono error code small.
- Free plan limit: gold "You've used 3 of 3 checks this month · Resets Jan 1, 2027" with "See plans"; everything that still works keeps working.

## Task 10 · Polish + final check

- Responsive: ≥1280 as golden; 1024–1279 hero art column 300px, docs 3 columns; <1024 sidebar collapses to rail; <768 is out of scope (mobile comes later) but nothing may overflow.
- Accessibility: all icon buttons have `aria-label`; contrast AA; focus visible everywhere; menus/palette fully keyboard usable.
- Performance: max 6 simultaneous `backdrop-filter` elements on screen; no blur on scrolling content.
- Run the visual check. Report final diff %, and paste `design-check/compare.html` screenshots of the 3 biggest red areas with a one-line reason each.

---

## 5. Icon mapping (design symbol → lucide-react)
home→House · file→FileText · search→Search · kanban→SquareKanban · chat→MessagesSquare · spark→Sparkles · help→CircleHelp · crown→Crown · gear→Settings · side→PanelLeft · leaf→Leaf · plus→Plus · bell→Bell · arrow→ArrowRight · target→Target · mail→Mail · scan→ScanSearch · check→Check · cal→CalendarDays · dl→Download · brief→BriefcaseBusiness · bm→Bookmark (filled when saved) · rf→RefreshCw · more→Ellipsis · undo→Undo2 · ext→ExternalLink · eye→Eye · hide→EyeOff · pen→PenLine · users→Users

## 6. Motion reference
hover 120ms · tab/tile slide 220ms spring · menu/sheet open 250ms spring (stiffness 380, damping 30, slight overshoot) · close 150ms ease-out · lift scale 1.04 · digits roll 260ms · page dim 12% + 2.5px blur · reduced motion → opacity fades only.

## 7. Words (exact copy — do not rephrase)
"Good afternoon, {name}" · "Ask Sage, or describe the job you want…" · "Next: tailor {doc} to a job" · "It passes all 28 checks. Sage asks before adding anything." · "28 of 28" (never "28/28") · "25 of 28 · 3 to fix" · "Fits 7 of 9" (never %) · "Coming up" · "Waiting for network…" · "Moved to Trash" + "Undo".

When unsure, open the gallery HTML for that part and copy it. Do not invent UI that is not in the kit; ask instead.
