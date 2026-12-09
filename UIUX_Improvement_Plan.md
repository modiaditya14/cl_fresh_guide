# UI/UX improvement plan (v1 site)

## Status, 10 Dec 2026 (branch `uiux-fixes`, not committed)

**Done:** items 1, 2, 4, 5/5a (suggested order step 1) and 6, 7, 12, 13 (step 3). **Not done:** item 3 (source links, needs the owner's decision) and Priority 2 and 4 items 8-11, 14-19.

Corrections found while fixing:
- Item 1 root cause: component CSS (`display: flex`) overrode the `hidden` attribute, so the "This week" script hid nothing. Fixed with one global `[hidden]` rule. The same bug would have shown past dates on the calendar once the "Show past dates" box was unchecked.
- Item 4: the intro sentence on the calendar is fine (I misread the link split). Only the legend was fixed.
- Item 5a: my brightness claim was wrong. Body text and bold use the same colour; what I measured as "dim body text" was the lede. The real issue is very high contrast in both themes (about 16:1), which causes glare, especially in dark mode.
- Item 13: the focus ring already works (2px orange ring on keyboard focus). My first reading came from scripted focus. No change needed beyond bigger tap areas.
- Item 2: the "All places on the map" list under the map already existed.


Audited 2026-12-09 on https://cl-fresh-guide.kalmethical.workers.dev/ in the built-in browser pane (Claude in Chrome was not connected). Pages looked at: home, one guide page, map, subjects list, calendar. Mobile (375px) for all, desktop for the guide page, dark and light theme.

**Not audited yet:** the section index pages, individual subject pages, place pages, the safety page, tablet widths, a real slow-phone speed test, and screen reader testing. Items marked *(verify)* are suspected but not confirmed.

## What already works (keep it)

- Dark and light themes both pass a quick text-contrast check (no text under 4.5:1 found on the calendar page).
- Homepage is light: 6 requests, about 49 KB, two small scripts. No horizontal scroll on any page tested.
- Good bones: a skip link, one `h1` per page, breadcrumbs on guide pages, "Last checked" and draft badges, honest "unconfirmed" tags, clear mobile hero, subject cards that read well.
- The map page works on a phone, with a sensible hint line and zoom buttons.

## Priority 1: fix first (real problems)

1. **"This week" box lists the whole semester.** On the homepage it shows all 14 official dates (23 Dec to 21 May), about 1,500px tall on a phone, and the "Nothing listed for this week yet" message is also on the page. The box is mislabeled and pushes the Map, Subjects and topic sections far down. Fix: show only the next 3–5 upcoming items, with "Full calendar →" for the rest, and test the empty state. *(Check `ThisWeek.astro` and its script.)*
2. **Map pins are not accessible.** All 14 pins are announced as "Map marker" with no place name, so a screen reader user can't tell them apart. Fix: label each pin with the place name. Also add a plain list of places under the map (helps no-JS, slow connections and screen readers).
3. **Calendar still shows "source" links** while the project decision is that source links are no longer shown on pages. Fix: confirm whether the live deploy is stale or the events page was missed, then make them consistent. This is a product decision, so check with the owner first.
4. **Calendar legend is confusing.** On mobile "Official date (always check the source)" sits on its own line with no marker, and the dashed circle next to "Club / student event" looks like a loading spinner. Fix: one marker per label, side by side, and explain the dashed vs solid bar once. Also fix the sentence "Official academic dates and club events, merged. so it stays up to date." (stray full stop, unclear meaning).
5. **Page text size.** Corrected 10 Dec: body text is 17px with a 1.65 line height, which is fine. The 12.8px I measured earlier was a caption. Small text is only in tables (15px), the mono metadata and table headers (12px) and the chips; check those stay readable.
5a. **Reading comfort (friend reported eye strain, 10 Dec).** Measured on the first-week page:
   - **Dark theme text is uneven.** Normal text is `#B3A99D` (8.2:1 on the background) but bold text is `#F3EDE4` (16.3:1) and headings are brighter still. The page has 38 bold phrases in about 1,000 words (3.8 per 100 words), so the bright bold bits flicker against the dimmer body text. Fix: make body text a little brighter (aim for about 11–13:1, not pure white) and use bold much less (or give bold only a weight change, not a brighter colour).
   - **Light theme is the opposite:** near-black text on cream is 16.4:1, very high contrast. Soften to a dark brown-grey (about 11–12:1).
   - **Lines are long on desktop:** about 86 characters per line (728px wide at 17px). Aim for 60–75, so set a `max-width` of about 65ch on paragraphs and lists.
   - **Very heavy, tight headings:** H1 is weight 800 with -2px letter spacing, H2 weight 750 with -0.6px. Relax the tracking and drop to 700 or lower.
   - **Lots of small monospace text** (17 mono elements on one page: eyebrow labels, dates, table headers, chips, `# ` heading markers). Mono at 12px with wide letter spacing is tiring to read; keep it for labels only and not for anything people need to read.
   - **Inline interruptions:** the "unconfirmed" and "gap" chips and the TODO callouts sit inside sentences with dashed borders. Those are honest but break reading rhythm; move them to the end of the line or into one "help us check" box.
   - **Ask the friend** which theme, which device (phone or laptop), and which page. "The way it's written" may also mean the writing itself (short punchy fragments, lots of bold) and not only the styling, so ask for one example sentence.

## Priority 2: reading experience

6. **Long guide pages have no table of contents or jump links.** The "Arriving and your first week" page is about 7,100px tall on mobile with eight sections. Add a short "On this page" list at the top (collapsed on mobile), plus a "back to top" link.
7. **No previous/next navigation** at the bottom of guide pages. Pages are meant to be read in timeline order, so add "Next: <page>" using the timeline order.
8. **Draft state is noisy.** Every timeline row on the homepage carries a "draft" chip, and every page has TODO notes and "unconfirmed" tags. That is honest and correct for now, but it makes the site feel unfinished. Before launch: hide the chip once pages are reviewed (controlled by `SITE.showDrafts` and `status`), and group the TODO notes into one "Help us check this" box per page instead of scattered callouts.
9. **Page list truncation on mobile.** Timeline links wrap onto two lines with the draft chip squeezed to the right. Fine, but let the chip drop under the title on narrow screens so titles get the full width.
10. **Tables on mobile.** The "Getting to Varanasi" table fits but is tight (three columns, wrapped bold text). Consider stacking each row as a small card under 480px for tables with long cells. *(Check the other table and the subject pages.)*
11. **Homepage hero.** The terminal-style tag and the typing cursor look good. Consider a single "Start here" path for someone who is lost (a clear first-week link above the fold already exists, so low priority).

## Priority 3: touch targets and keyboard

12. **Small tap targets.** Measured heights: header links "map / calendar / subjects" about 31px, timeline page links about 29px, "Full calendar →" about 23px, the logo about 36px. Aim for at least 44px tall on touch (padding, not bigger text). Fix timeline rows and the "Full calendar" link first.
13. **Focus ring.** A test focus on the first link reported no outline *(verify by tabbing with a real keyboard, since scripted focus may not show `:focus-visible`)*. Make sure every link, button, the theme toggle and the menu have a visible focus ring in both themes.
14. **Menu button.** The hamburger opens a sections list. Check that it closes on Escape and on link click, and that focus returns to the button. *(verify)*

## Priority 4: polish

15. **Theme toggle** icon shows a moon in both themes; show the sun when in dark mode, and remember the choice. *(verify the second part)*
16. **Page titles and descriptions.** Tab titles look good ("Arriving and your first week · FreshKit"). Add a social sharing image and short descriptions, since students will share links on WhatsApp.
17. **Footer / feedback.** The feedback link and a visible "last updated" for the whole site should be easy to find from every page. *(Footer not checked yet.)*
18. **Working name.** "FreshKit" is still a working name; check the logo and name aren't baked into more places than needed so a rename is easy.
19. **Print/PDF.** The brief wants a PDF later. Add a basic print stylesheet (hide nav, show link URLs) so "Print to PDF" is already decent.

## How to do it (keep it beginner-friendly)

- Work on a branch such as `uiux-fixes`. Do Priority 1 as one small PR so it can be reviewed fast.
- Most items are changes to `src/styles/global.css`, `src/components/ThisWeek.astro`, the map page, the events page and `src/layouts/Article.astro`. Any new wording goes in `src/i18n/en.json`.
- No new dependencies. Keep the page weight where it is now (about 49 KB on the homepage).
- After each change: `npm run build`, `npm run build:preview` and `npm run check`, then look at it in the browser at 375px and 1280px in both themes.

## Suggested order

1. Items 1, 2, 4, 5 (home box, map labels, calendar legend, font size).
2. Item 3 after the owner decides on source links.
3. Items 6, 7, 12, 13 (table of contents, prev/next, tap targets, focus).
4. Item 8 when pages get reviewed.
5. Items 9–11, 14–19 as time allows. The v2 showcase page is a separate plan: see `V2_Alternate_Landing_Plan.md`.

## Open questions for the owner

- Source links: show them again, or keep them hidden everywhere including the calendar?
- Should "This week" show the next few upcoming dates, or only the current week and a friendly "nothing this week" message otherwise?
- When should the draft chips and TODO callouts disappear (after reviewer sign-off, or at launch)?
