# Freshers Guide '27

A free, student-written guide (website + PDF) for first-year B.Tech CSE students at IIT (BHU).
The website is the source of truth. The PDF is generated from the same content.

- **Product decisions:** [Freshers_Guide_27_Product_Brief.md](Freshers_Guide_27_Product_Brief.md)
- **How to write and edit content:** [CONTRIBUTING.md](CONTRIBUTING.md)

## Run it on your computer

Needs Node.js 22.23 or newer.

```sh
npm install
npm run dev            # http://localhost:4321 (drafts visible)
npm run build          # live-site build: published pages only
npm run build:preview  # preview build: drafts visible, plus /tracker/
```

## Where things live

| What | Where |
|---|---|
| Guide pages | `src/content/guide/en/<section>/<page>.md` |
| Subject explorer | `src/content/subjects/en/<code>.md` |
| Map places | `src/content/places/en/<place>.md` |
| Events (one file each) | `src/content/events/<yyyy-mm-dd>-<name>.md` |
| Official academic dates | `src/content/academic-calendar.yaml` |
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
