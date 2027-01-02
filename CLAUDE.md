# CLAUDE.md

Guidance for Claude Code working in this repo. Read this first, then `Freshers_Guide_27_Product_Brief.md` for product decisions.

## Compulsory rules

- **Do not check how the site looks.** Don't open it in a browser to look, take screenshots, or test screen sizes or light and dark mode. The user will say if something is broken. `npm run build` and `npm run check` are still required.

## What this project is

Freshers Guide '27: a free, student-written website (and later a PDF generated from the same content) for first-year students at IIT (BHU) Varanasi. CSE students are the first users. The builder is a first-year student who is still learning to code. Keep things simple to maintain, and explain technical choices in plain words.

The product brief is the source of truth for **what** to build and **why**. Do not make product decisions that the brief leaves open. Flag them instead.

## Commands

```sh
npm install            # first time, or after package.json changes
npm run dev            # dev server at http://localhost:4321 (drafts visible)
npm run build          # live-site build: published pages only
npm run build:preview  # preview build: drafts visible, banner, /tracker/ page
npm run check          # type and content checks (astro check)
npm run pdf            # PDF edition to pdf/ (not committed); needs `npx playwright install chromium` once
npm test               # server, events, route, map search and label tests; run after changing worker/ or src/lib/
```

Node 22.23.4 or newer is required (`package.json` engines). `.node-version` says 24, so use 24 when in doubt.

Run `npm run build` and `npm run check` before saying a content or code change is done. A content file that breaks a schema rule will fail the build, and that is intended.

## Architecture (short version)

- **Astro** static site, English only for v1 (`i18n.locales: ['en']`). Ships almost no JavaScript on purpose: readers use slow phones.
- **Content** is Markdown with YAML frontmatter, in `src/content/`:
  - `guide/en/<section>/<page>.md`: guide pages
  - `subjects/en/<code>.md`: subject explorer pages
  - `places/en/<place>.md`: map places
  - `events/<yyyy-mm-dd>-<name>.md`: one event per file
  - `experiences/en/<name>.md`: seniors' own experiences, shown only with `approved: true`
  - `offerings.yaml`: pick-one courses (humanities, Creative Practices) offered to each batch. Add a block each year, never edit old ones; rules in `src/lib/offerings.ts`, steps in CONTRIBUTING.md
  - `academic-calendar.yaml`: official academic dates
- **Schemas** live in `src/content.config.ts`. They are the rules every content file must follow. Change them only with a reason, and say so in the PR.
- **Config**:
  - `src/config/sections.ts`: section ids, timeline ids, place categories. **Never rename a section id once pages are live**, because it is part of the URL.
  - `src/config/site.ts`: launch switches (`indexable`, `feedbackFormUrl`, `goatcounterCode`, `staleAfterDays`).
  - `src/i18n/en.json`: interface text (buttons, labels). Put UI wording here, not hard-coded in components.
- **Senior sign-in**: `worker/index.ts` answers `/api/*` only (Google sign-in, submissions and their files in Cloudflare D1). Pages: `/contribute/` and `/review/`. Setup: `SIGNIN_SETUP.md`. Nothing from the database is shown on the site. `open` in `src/config/contributions.ts` is the one switch: it shows the buttons and lets the server accept entries. Files are never published automatically. Subjects are listed only with `listed: true`; others are found by search.
- **Events from clubs**: `/events/add/` takes a pasted message and/or poster (`worker/events.ts`, same database). An event editor (`EVENT_EDITOR_EMAILS` or an admin) types the details on `/review/`; approving saves the event in the database, and `/api/events/public` (no sign-in, cached a minute) lists every approved one. Pages get events through `getAllEvents()` in `src/lib/content.ts` (event files plus the database's list as of the build, baked in by `LiveEventsData.astro`) and the phone swaps in the newest list (`src/lib/liveEvents.ts`). Any new list of events needs both. A database event's page is `/events/live/?id=N`. `/events.ics` is made by the server (`src/lib/ics.ts`). The message, poster and email never reach a page. Rules shared with the server are in `src/lib/eventFile.ts` and `src/lib/eventList.ts`: keep them at least as strict as the `events` schema. Switch: `open` in `src/config/events.ts`; how long events are kept: `KEEP_DAYS` there.
- **Choosing which events to see**: `src/lib/eventFilter.ts`. Readers hide clubs, whole groups of clubs (`src/config/clubs.ts`) or the official dates on `/events/`; the choice is saved in their browser only. An event with `openToAll: true` always shows. Any new list of events needs `{...filterData(organiser, openToAll)}` (or `officialData`) on each item and `withHiddenKeys` + `isHidden`, or it will ignore the choice. The calendar feed (`/events.ics`) is not filtered.
- **Clash check**: `src/lib/clash.ts`, used on `/events/add/` (with `/api/events/busy` for events still waiting) and on `/review/`. Settings in `src/config/events.ts`.
- **Reader's branch on the map**: `src/lib/branch.ts`. Places list `branches:` (codes from `src/config/branches.ts`; empty means everyone's). The choice shows only once some place lists branches, and is saved in the browser only.
- **Sharing into the app** (Android only): `share_target` in `public/manifest.webmanifest`, received by `public/sw.js`, filled into `/events/add/` by `src/lib/shared.ts`.
- **Fresher and senior views**: `/` and `/seniors/`, switched by `src/components/AudienceSwitch.astro`. Both share `HomeTop.astro` and `ToolCards.astro`. The switch is only navigation, not a check of who someone is. `/seniors/` is always built; its links to `/contribute/` follow `SHOW_CONTRIBUTE`.
- **Layouts and components**: `src/layouts/`, `src/components/`. Styles in `src/styles/global.css`.
- **PDF**: `src/pages/pdf/[edition].astro` builds the whole booklet (A6, light so it prints well; cover, two maps, contents, guide pages for the stages in `src/config/pdf.ts` unless `inPdf: false`, QR back page) and `scripts/make-pdf.mjs` prints it. The page exists only in `npm run dev` and `npm run pdf`, never in the live build. Styles: `src/styles/pdf.css`; link and map logic: `src/lib/pdf.ts`.
- **Draft / preview / live**: `SITE.showDrafts` (in `site.ts`) is currently `true`, so the live build also shows drafts; set it to `false` once pages are reviewed, and the live build shows only `status: published` pages. Source links are no longer shown on pages (the unofficial-guide decision). `IS_PREVIEW` (`PUBLIC_PREVIEW=true` or dev mode) shows everything, adds a DRAFT banner, `noindex`, and the `/tracker/` page. Cloudflare's builds set `WORKERS_CI_BRANCH` (Pages: `CF_PAGES_BRANCH`), and any non-`main` branch becomes a preview.

## Content rules (non-negotiable)

These come from the brief (section 3) and CONTRIBUTING.md. Apply them to every page you write or edit, including drafts.

1. **No named or rated professors.** Describe course-level patterns instead.
2. **No identifiable photos without consent.** Credit photos with `credits`.
3. **Factual criticism only.**
4. **Tag opinions:** set `opinion: true` on mostly personal-experience pages.
5. **Facts that change** (fees, rules, dates, contacts): add official `sources` and keep `lastChecked` current. Do not invent a date or contact. Leave a `TODO` instead.
6. **Official anti-ragging and wellbeing contacts** must be verified. Never fill them in from memory.
7. **Published pages need a reviewer.** Do not set `status: published` or add a reviewer name unless the user says a senior has checked the page. Never invent a reviewer.

### Page format

Every guide page needs `title`, `section`, `timeline`, `owner`, `lastChecked`, `status`. Subject pages always use these four headings, in this order: *What the course covers*, *Common mistakes, and how to avoid each*, *How it's assessed*, *Where to get help*. Copy an existing subject file to start a new one.

Gaps are written as `TODO` or `[[ like this ]]`. The tracker counts them, so never delete a gap just to make a page look finished.

### Things to avoid

- Do not commit or publish anything from `references/`. It is gitignored because it is copyrighted material, not ours to publish.
- Do not use official campus maps or drawings without permission (brief section 6).
- Do not add real student names, photos or contact details to content unless the user has provided them with consent.

## Working on this repo

- **Plan before big changes.** For anything touching more than a few files, outline the plan first and check it with the user.
- **Keep the stack as is.** Do not add frameworks, services or dependencies without asking. The brief requires cheap or free hosting, fast load on slow phones, and maintainability by a beginner.
- **Be beginner-friendly.** Batchmates who are not developers should be able to edit Markdown without breaking the build. Keep the content folders simple.
- **Keep the second language possible.** Put content under `en/` folders and interface text in `src/i18n/`. Do not hard-code English text in components.
- **Generated folders are not source.** Do not edit `dist/` or `.astro/`. Both are gitignored.
- **Git:** work on a branch, not `main`. Commit and push only when asked.

## Open decisions

Check the brief's section 13 before assuming. Current open items include: the public name, the licence (suggested CC BY-SA 4.0 for content and MIT for code), the subject list beyond the four pilot subjects, and the scope survey. If a task depends on one of these, ask before building around it.
