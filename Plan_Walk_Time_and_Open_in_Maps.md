# Plan: walk time between places, and "Open in Maps"

Status: built 10 Dec 2026. Later the same day, real routes along the campus streets replaced the straight line (see "Walking routes" below). Written 10 Dec 2026. Read `CLAUDE.md` and the product brief (section 6, map) first.

## Goal

Add two small, light features to the campus map, inspired by an offline walking-route screen in another college's app:

1. **Walk time tool** on `/map/`: pick "From" and "To", see an estimated walking time and distance.
2. **"Open in Maps" link** on every place page and in every map pin popup.

Decided with the builder: yes to both, yes to "Use my location". Turn-by-turn route drawing and offline use are **not** in v1 (the brief already puts offline out of v1). Record both as post-launch items in the brief's section 13 when building.

## Rules for this work

- No new dependencies. MapLibre is already on the map page.
- No content schema change. Places already have `lat` and `lng`.
- All wording goes in `src/i18n/en.json`, not in components or scripts.
- Keep JavaScript small and only on the map page (readers use slow phones).
- Work on a branch, not `main`. Do not commit unless asked. `src/layouts/Base.astro` and `src/styles/global.css` may have unrelated uncommitted changes, so keep these edits separate.
- Run `npm run build` and `npm run check` before calling it done.

## What readers get

### 1. Walk time tool (on `/map/`)
- Under the map: a "From" dropdown and a "To" dropdown, both listing every place.
- "From" also has a **My location** option.
  - The phone asks for permission only when the reader picks it.
  - The position stays in the browser. Never store it or send it anywhere.
  - If permission is denied or GPS fails, show a short message and let the reader pick a place instead.
- Result line, for example: "About 11 min walk, about 800 m".
- Draw a dotted line between the two points on the map. This is not a real route.
- If either place has `pinVerified: false`, show a warning. Reuse the existing "pin not checked" wording (`map.pinNotChecked`).
- Always say it is an estimate.

### 2. "Open in Maps" link
- On each place page and in each map pin popup.
- Opens Google Maps walking directions to the place's coordinates. This sends only coordinates to Google, no user data.
- Alternative if the builder prefers not to link to Google: an OpenStreetMap directions link (clunkier on phones). Ask before switching.

## How the time is worked out

- Straight-line (haversine) distance between the two points.
- Multiply by about 1.3, because real paths are not straight.
- Divide by 80 m per minute (normal walking pace).
- Round: show "about 10 min", not "9.6 min". Under 1 minute shows "less than 1 min".
- Check the result against two or three place pairs whose real walking time the builder knows, and adjust the 1.3 factor if needed. Keep the factor and the speed as named constants in one place.

## Files

| File | Change |
|---|---|
| `src/lib/walk.ts` (new) | `distanceMetres`, `walkMinutes`, and `mapsDirectionsUrl(lat, lng)`. Pure functions, no browser code. |
| `src/pages/map/index.astro` | From/To box, result, dotted line, "Open in Maps" in popups. The page already passes all pins to the script as JSON, so no new data is needed. |
| place page template in `src/pages/places/` | "Open in Maps" link (confirm the exact file name). |
| `src/i18n/en.json` | New wording: From, To, My location, "About {n} min walk", Open in Maps, estimate note, location denied message. |
| `src/styles/global.css` | A few lines for the walk box. |

## Order of work

1. `walk.ts` and a quick check against known place pairs.
2. From/To box and result on the map page.
3. "My location" option, with the denied and failed cases.
4. Dotted line layer, added after the map style has loaded.
5. "Open in Maps" on place pages and in popups.
6. Test in **both** map views (`SITE.mapView` is `'osm'` or `'3d'` in `src/config/site.ts`). Lines look thinner in the distance on a tilted 3D map. Check at phone width.
7. `npm run build` and `npm run check`.
8. Add the post-launch items to the brief's section 13.

## 3D map later

Not a problem. The map already has a 3D mode (`mapView: '3d'`). Distance and minutes use lat/lng only, the form and links sit outside the map canvas, and the pins are normal MapLibre markers.

## Later (post-launch, keep the door open)

Build the From/To box as its own small panel so these can sit beside it:

- **Events this week at a place**, like a festival schedule page: tapping a pin opens a panel (bottom sheet on phones) listing that place's events for the week grouped by day, and each place page gets a "Happening here this week" section. Optionally a Schedule view with day tabs, where tapping an event highlights its place. This uses the existing `event.place` link, so no schema change. Pin popups already list this week's events today.
- **Turn-by-turn directions** ("turn left at…"). Needs street names and paths checked on campus.
- **Offline use** (installable app, cached tiles). Out of v1 per the brief.

## Walking routes (built 10 Dec 2026)

- Streets come from OpenStreetMap, saved in `public/map-data/campus-paths.geojson`. Routes are worked out on the phone in `src/lib/route.ts`, with no new package or outside service.
- Routes prefer the radial and ring roads: small roads count as twice as long. This and the other settings are at the top of `route.ts`.
- When there's no good street route, the box shows the old straight dotted line and says so. That happens for next-door neighbours, and for a few walks to Rajputana Ground.
- The 3D view also draws the streets, without names for now.

## Open questions

- Is the richer events panel a v1 polish item or after launch? (The brief already promises events on pins for v1, and the popup does that.)
- Google Maps link or OpenStreetMap link?
