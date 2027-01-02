# Freshers Guide '27

A free, student-written guide (website + PDF) for first-year students at IIT (BHU). CSE students are the first users.
The website is the source of truth. The PDF is generated from the same content.

- **Product decisions:** [Freshers_Guide_27_Product_Brief.md](Freshers_Guide_27_Product_Brief.md)
- **How to write and edit content:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Senior sign-in and reviewing what they send:** [SIGNIN_SETUP.md](SIGNIN_SETUP.md)

## Run it on your computer

Needs Node.js 22.23.4 or newer (the project uses Node 24, per `.node-version`).

```sh
npm install
npm run dev            # http://localhost:4321 (drafts visible)
npm run build          # live-site build: published pages only
npm run build:preview  # preview build: drafts visible, plus /tracker/
npm run pdf            # the PDF edition, saved to pdf/ (see CONTRIBUTING.md)
```

## Where things live

| What | Where |
|---|---|
| Guide pages | `src/content/guide/en/<section>/<page>.md` |
| Subject explorer | `src/content/subjects/en/<code>.md` |
| Pick-one course lists, one per batch | `src/content/offerings.yaml` |
| Seniors' experiences (approved) | `src/content/experiences/en/<name>.md` |
| Sign-in and submissions server | `worker/index.ts` |
| Map places | `src/content/places/en/<place>.md` |
| Class timetable (the CR's file) | `src/content/timetable.csv` |
| Events (one file each) | `src/content/events/<yyyy-mm-dd>-<name>.md` |
| Official academic dates | `src/content/academic-calendar.yaml` |
| Clubs and their groups (calendar filter) | `src/config/clubs.ts` |
| Branches (map's "Your branch") | `src/config/branches.ts` |
| The rules each file must follow | `src/content.config.ts` |
| Sections and timeline | `src/config/sections.ts` |
| Launch switches (indexing, feedback form, analytics) | `src/config/site.ts` |
| Interface text (buttons, labels) | `src/i18n/en.json` |

## How it's built (and why)

- **Astro** turns Markdown files into a fast static site that ships almost no JavaScript, which suits slow phones.
- **Content schemas** (`src/content.config.ts`) make the build fail if a page is missing its owner, last-checked date and so on, so gaps never reach readers.
- **Draft → in-review → published:** the live site shows only published pages. Preview builds show everything, with a banner.
- **Hosting:** Cloudflare Pages (free). Every branch gets its own preview link, which is where seniors review.
- **Second language later:** content sits in `en/` folders, and interface text in `src/i18n/en.json`.

## Status

Phase 1 (foundations) of the build, over winter break 2026. The site skeleton, content schemas, calendar, tracker and starter pages are in place. Content is still being drafted, and the site is not public yet. Launch is targeted for early July 2027.

## Licence and ownership

Not final. The suggested licences are CC BY-SA 4.0 for the content and MIT for the code. The repo is on a personal account for now and will move to a shared organisation before launch.

## For AI assistants

`CLAUDE.md` holds the working rules for Claude Code, including the non-negotiable content rules.
