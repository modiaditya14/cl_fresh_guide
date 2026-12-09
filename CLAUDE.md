# CLAUDE.md

Guidance for Claude Code working in this repo. Read this first, then `Freshers_Guide_27_Product_Brief.md` for product decisions.

## What this project is

Freshers Guide '27: a free, student-written website (and later a PDF generated from the same content) for first-year B.Tech CSE students at IIT (BHU) Varanasi. The builder is a first-year student who is still learning to code. Keep things simple to maintain, and explain technical choices in plain words.

The product brief is the source of truth for **what** to build and **why**. Do not make product decisions that the brief leaves open. Flag them instead.

## Commands

```sh
npm install            # first time, or after package.json changes
npm run dev            # dev server at http://localhost:4321 (drafts visible)
npm run build          # live-site build: published pages only
npm run build:preview  # preview build: drafts visible, banner, /tracker/ page
npm run check          # type and content checks (astro check)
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
  - `academic-calendar.yaml`: official academic dates
- **Schemas** live in `src/content.config.ts`. They are the rules every content file must follow. Change them only with a reason, and say so in the PR.
- **Config**:
  - `src/config/sections.ts`: section ids, timeline ids, place categories. **Never rename a section id once pages are live**, because it is part of the URL.
  - `src/config/site.ts`: launch switches (`indexable`, `feedbackFormUrl`, `goatcounterCode`, `staleAfterDays`).
  - `src/i18n/en.json`: interface text (buttons, labels). Put UI wording here, not hard-coded in components.
- **Layouts and components**: `src/layouts/`, `src/components/`. Styles in `src/styles/global.css` (all colours are tokens at the top of that file; light and dark are two blocks of the same tokens).
- **Look (Dec 2026 redesign)**: graphite and sandstone red on cool paper, white raised cards, Rethink Sans (self-hosted via `@fontsource-variable/rethink-sans`), motion in CSS only and switched off for reduced motion. No monospace labels, no terminal styling. Older looks are saved in `theme-backups/`.
- **Homepage map and photos**: `src/lib/plan.ts` draws the campus plan at build time from `public/map-data/campus-buildings.geojson` and `map-data/campus-roads.json` (refresh with `node map-data/fetch-roads.mjs`). `src/lib/photos.ts` lists the campus photographs and their credits; the files are in `src/assets/photos/` (licences in the README there). Keep the credit visible next to each photo.
- **Draft / preview / live**: the live build shows only `status: published` pages. `IS_PREVIEW` (`PUBLIC_PREVIEW=true` or dev mode) shows everything, adds a DRAFT banner, `noindex`, and the `/tracker/` page. Cloudflare Pages sets `CF_PAGES_BRANCH`, and any non-`main` branch becomes a preview.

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
