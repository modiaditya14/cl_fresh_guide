# SNTC and club sites: style notes

Collected 2026-12-09 for a possible "over the top" alternate version of Freshers Guide '27. These are observations only. Nothing here is copied code, and logos, photos and the 3D art belong to those clubs. Do not reuse their assets.

## Big picture

Almost every site is **dark, cinematic and motion-heavy**. Each one tries to feel like a product launch page. The only light-mode outlier is the CSI site. This is the opposite of our current calm, text-first guide, so an "over the top" version would be a deliberate second skin, not a tweak.

Brief reminder: our readers use slow phones. Most of these sites are heavy (GSAP, WebGL, big hero images). Anything borrowed has to be applied sparingly or with a reduced-motion fallback.

## SNTC main site (sntciitbhu.co.in)

- React single-page app (Vite). Pages: Home, Clubs, Achievements, Team. Uses GSAP.
- **Background:** near-black navy `rgb(3,1,21)`, with a full-bleed dark 3D-render hero (black tangled fibres with gold highlights).
- **Type:** three fonts. A wide extended display face (`widescreen-ex`) for the hero and headings, Inter for body and UI, and "Press Start 2P" (pixel font) as an accent.
- **Hero:** huge uppercase stacked headline ("IGNITE / INNOVATION / THAT / LASTS"), tiny uppercase eyebrow text ("SCIENCE AND TECHNOLOGY COUNCIL / IIT(BHU) VARANASI"), pixel-style logo wordmark.
- **Nav:** tiny, spaced uppercase links, top right, with a dot under the active page. Logo top left.
- **Tone of copy:** confident and a bit cheeky ("We go the extra mile, and then walk a couple more, just for fun").
- **Clubs page:** a **rotating circular dial** of club names on the left, numbered `01`–`08`, with a bordered gold-outline detail card on the right. The card has a blue mono eyebrow ("CLUB 01 // AEROSPACE"), a short blurb and a white "EXPLORE CLUB" button. Clicking opens the club's own site in a new tab.
- **Achievements page:** a **bento grid** of glassmorphism cards (translucent dark, thin border, blur) laid over event photos. Uppercase card titles, rank callouts in bold white ("4TH RANK OVERALL"), bullet lists with small coloured dots, a coloured highlight on one word in each card label.
- **Team page:** small mono eyebrow ("LEADERSHIP & VISION"), headline mixing bold sans with an **italic serif in light blue** ("The *SNTC Helm*"), faint starfield with a teal glow in the corner, rounded dark cards with a glowing dot beside the section heading.

## Club sites

| Club | URL | Look |
|---|---|---|
| Astronomy | astroiitbhu.co.in | Pure black. Inter headline at 48px, white. 3D astronaut illustration on the right, a **star-shaped custom cursor**, grey pill button. Plain top nav (Home, Yuri's Night, Blogs, Projects…). |
| Programmers (COPS) | copsiitbhu.co.in | `#0A0A0A` with a **dithered / halftone grey texture hero**. Headline in a condensed squared display face (Agency FB) with a typewriter caret in the logo ("Club Of Prog\|"). **Floating frosted-glass pill navbar** with one dark pill CTA ("COPS Week ↗"). Geist Mono for the subtitle. Very restrained and classy. |
| Quant Club | tqciitbhu.org | Black with **neon cyan glow**. Enormous 143px Inter-style headline "THE QUANT CLUB" with a glow, **faint candlestick chart** behind it, JetBrains Mono for everything small, `// ABOUT US` code-comment section labels, stat counters (48+ members, 14+ projects, 3 years, ∞ alpha), a "SCROLL" cue. Outlined and solid-cyan buttons. |
| Robotics | roboticsclubiitbhu.vercel.app | `#0A0A0F` with a **dot-grid backdrop**. Logo has a **blue-to-gold gradient**. Space Grotesk headings (56px), gradient pill primary button next to a dark pill secondary. Burger menu with 10 pages. |
| Business | biz-web-24.vercel.app | **Deep purple/indigo gradient**, large tilted glowing outline rectangles, big soft-white "Business Club" with a glow, purple filled and outlined buttons, uppercase spaced nav. |
| Aero Modelling | amciitbhu.onrender.com | Black with a **retro-pixel / arcade feel**. VT323 terminal font, cyan chrome-lettered logo, "Sky is Not The Limit" tagline, vertical icon dock on the left and social icons on the right. Hosted on a free tier (title is just "frontend", slow cold start). |
| Sustainability & Innovation (CSI) | club-website-iota.vercel.app | The **odd one out: light**. Cream-yellow background, magenta/plum serif "CSI" at 100px, typewriter subtitle, a tiled grid of the logo. Sticky nav with a plum active pill. |
| SAE Collegiate Club | none found | Only an Instagram link is listed. |

No consistent system across clubs: each one picks its own font, accent colour and nav. That is a gap our version could fill.

## Patterns worth borrowing (ranked by value for us)

1. **Eyebrow labels**: tiny uppercase or mono text above a big heading (`LEADERSHIP & VISION`, `// ABOUT US`, `CLUB 01 // AEROSPACE`). Cheap, no JS, instantly feels designed.
2. **Mixed headline**: bold sans plus one italic serif word in an accent colour. Good for section titles ("The *Seniors' Take*").
3. **Floating frosted pill navbar** (COPS). Works on mobile and is CSS only.
4. **Numbered list index** (`01`–`08`) for sections or timeline steps (the dial itself is too heavy, but the numbering and the outlined detail card are easy).
5. **Bento grid of glass cards** for the homepage entry points (Timeline, Subjects, Map, Calendar).
6. **Mono font for metadata** (dates, `lastChecked`, tags). JetBrains Mono or Geist Mono maps nicely onto our frontmatter fields.
7. **Stat counters** (Quant Club) could become "N pages, N subjects, last checked D".
8. **Single glow accent** on near-black. Pick one colour, not three.
9. **Big uppercase stacked hero text.**

## Things to avoid

- Heavy WebGL / 3D hero renders and GSAP scroll-jacking. They hurt on slow phones and our brief says to ship almost no JS.
- Custom cursors (irrelevant on phones).
- Rotating dial navigation (hard to use, bad for accessibility).
- Low-contrast body text on glass cards. Several screenshots show grey text on dark blue that is hard to read; our guide's whole point is readability.
- Free-tier hosts with cold starts (the Aero site) and tiny pixel fonts for body text.
- Fonts needing separate downloads: three display faces on one site is too much for a slow connection. Use one display face plus one mono, self-hosted and subset.

## Draft token sketch for the "over the top" skin

Not decided. For discussion only.

- Background `#030115` (SNTC navy-black), surface `rgba(255,255,255,0.04)` with a 1px `rgba(255,255,255,0.1)` border.
- Text `#EDEDED`, muted `#9AA0B4`.
- One accent: either cyan `#5EEAD4`-ish (Quant) or light blue (SNTC team page). Gold `#E8B84A` as a rare secondary.
- Display: a wide or condensed sans, uppercase. Body: Inter. Meta: JetBrains Mono. Accent word: an italic serif.
- Radius 16–24px cards, pill buttons.
- All motion behind `prefers-reduced-motion`, and CSS only.

## Open questions for you

- Is the alternate version a **separate theme of this site** (same content, toggle or separate build), or a **separate landing page**? That changes how much I touch `src/styles/global.css` and layouts.
- Should it visually match SNTC (as the council's own thing) or stand apart?
- Do you have permission or any link with SNTC for using their style, logo or name? I'd copy none of their assets either way.
