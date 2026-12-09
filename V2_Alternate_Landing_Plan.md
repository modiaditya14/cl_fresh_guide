# V2 plan: alternate "over the top" landing page

Status: **planned, not started.** Saved 2026-12-09. Do not build before v1 is review-ready (target 30 Dec 2026).

Decision made: this is a **separate page**, not a theme of the whole site. Style research is in `SNTC_Style_Notes.md`.

## Goal

One showy landing page that sells the guide to first-years (and shares well on Instagram or WhatsApp). The normal pages stay calm, fast and text-first. The alternate page is the "wow" front door that links into them.

## Shape

- A new page at its own URL (suggested `/launch/`, name still open). The current homepage `src/pages/index.astro` is **not changed**.
- Its own layout file (e.g. `src/layouts/Showcase.astro`) and its own stylesheet (e.g. `src/styles/showcase.css`). This keeps it from touching `global.css`, so nothing on the existing pages can break.
- All interface text goes in `src/i18n/en.json` under a new `showcase` key (per CLAUDE.md, no hard-coded English).
- No new dependencies, no JS animation libraries. CSS only, plus at most a few lines of JS if really needed.
- All motion wrapped in `prefers-reduced-motion`.

## Sections (top to bottom)

1. **Hero:** near-black background, one glow accent colour, huge uppercase stacked headline, small mono eyebrow line. Placeholder copy until the public name is decided.
2. **Stat strip:** counters filled **from the content collections at build time** (number of guide pages, subjects, places, last updated date). No fake numbers.
3. **Bento grid of glass cards:** Timeline, Subjects, Map, Calendar, This week. Each card links to the real page.
4. **Numbered "first 30 days" strip:** `01`–`05` steps with an outlined detail card, pulled from existing timeline ids in `src/config/sections.ts`.
5. **"Written by seniors" block:** mono eyebrow plus an italic-serif accent word. Only shows reviewer information that already exists in content. Never invent names.
6. **Footer CTA:** link to the normal guide and the feedback form (`feedbackFormUrl` in `site.ts`).

## Style tokens (draft, from the notes)

- Background `#030115`, surface `rgba(255,255,255,0.04)`, border `rgba(255,255,255,0.1)`.
- Text `#EDEDED`, muted `#9AA0B4`. **Check contrast** (WCAG AA at least) on every text and card combination.
- One accent (cyan or light blue), gold as a rare second.
- Fonts: one display face plus one mono, self-hosted and subset. Body stays the system or existing font stack. No third-party font CDN.
- Radius 16–24px cards, pill buttons.

## Rules carried over

- Do not copy SNTC or club assets, logos, photos, 3D art or code. Style ideas only.
- Content rules in CLAUDE.md still apply: no named professors, no real student names or photos without consent, no invented dates or contacts.
- Page counts as a draft/preview page until a senior has checked it. Do not set `status: published` style flags or invent a reviewer.
- Mobile first. Target a small page weight and test on a throttled slow connection.

## Open decisions (need the user, per brief section 13)

- Public name (currently "FreshKit" as a working name) and the page URL.
- Whether it should visually echo SNTC or stand apart.
- Whether to ask SNTC for any link or endorsement before using their name or look.
- Whether the live build should include the page, or keep it preview-only until after launch.

## Steps when work starts

1. Branch off `main`, e.g. `v2-showcase-page`.
2. Create layout, stylesheet and i18n keys, plus a static version of the page with placeholder copy.
3. Wire the stat strip and cards to content collections.
4. Check contrast, reduced-motion and mobile widths.
5. `npm run build`, `npm run build:preview` and `npm run check`.
6. Show the user screenshots in the preview build before anything is linked from the live homepage.

## Done means

- The page builds in both live and preview mode with no schema or type errors.
- It works with JavaScript off.
- Nothing on the existing homepage or guide pages changed.
- Page weight and Lighthouse mobile scores are noted in the PR.
