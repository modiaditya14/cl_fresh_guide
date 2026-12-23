# Campus map data

Downloaded once on 9 Dec 2026 from OpenStreetMap (Overpass API), for the IIT (BHU) campus box
lat 25.2570–25.2745, lng 82.9790–82.9965. Do not re-download on every page load: the site should
read these files.

- `campus-buildings.geojson`: building outlines with name and height guess (for the 3D view).
- `campus-targets.geojson`: one point per place we need first (LT1–3, Mechanical, Civil,
  PC Ray Hostel, Swatantrata Bhavan, plus one unclear ABLT-4 point). Points are the centre of
  each outline. They are NOT verified on campus yet.

Licence: © OpenStreetMap contributors, ODbL 1.0. Credit OpenStreetMap wherever the map shows.
Any published copy of this data must stay under ODbL.

Open items: no "LT4" found by name; two "Civil" entries (check which is the right building).

## Streets (added 10 Dec 2026)

- `campus-paths.geojson` (in `public/map-data/`): campus streets and footpaths, for the 3D view and
  the walking routes. Saved from OpenStreetMap by `node scripts/get-campus-paths.mjs`. Run that again
  only when the streets on OpenStreetMap change. Each line is `main` (radial and ring roads),
  `road` or `path`. City lanes outside BHU and paths that join nothing are left out.
  Not checked on campus.
