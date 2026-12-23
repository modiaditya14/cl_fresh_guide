/**
 * Downloads the campus streets from OpenStreetMap and saves them for the map page.
 *
 * Run it again only when the streets on OpenStreetMap have changed:
 *   node scripts/get-campus-paths.mjs
 *
 * It writes public/map-data/campus-paths.geojson (© OpenStreetMap contributors, ODbL).
 * The website only ever reads that saved file; it never contacts this download server.
 */
import { writeFileSync } from 'node:fs';

const BOX = '25.2560,82.9780,25.2755,83.0010'; // south, west, north, east
const CAMPUS_BOUNDARY = 26681638; // the outline of BHU on OpenStreetMap
const out = new URL('../public/map-data/campus-paths.geojson', import.meta.url);

const query = `[out:json][timeout:60];(way["highway"](${BOX});way(${CAMPUS_BOUNDARY}););out body geom;`;
const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'campus-map-build/1.0' },
  body: new URLSearchParams({ data: query }),
});
if (!response.ok) throw new Error(`The download failed (${response.status}). Wait a few minutes and try again.`);
const ways = (await response.json()).elements;

const boundary = ways.find((w) => w.id === CAMPUS_BOUNDARY)?.geometry;
if (!boundary) throw new Error('The campus outline is missing from the download, so nothing was saved.');

// Is the point inside the campus outline? (Standard "ray crossing" test.)
function onCampus({ lon, lat }) {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const a = boundary[i];
    const b = boundary[j];
    if (a.lat > lat !== b.lat > lat && lon < ((b.lon - a.lon) * (lat - a.lat)) / (b.lat - a.lat) + a.lon) inside = !inside;
  }
  return inside;
}

// "main" = the radial and ring (semi-circle) roads, which walking routes prefer.
const MAIN_ROAD = /^\s*(semi\s+circle|radial)\s+(road|rd)\b/i;
const FOOTPATHS = ['footway', 'path', 'cycleway', 'pedestrian', 'track', 'steps'];
const NOT_STREETS = ['rest_area', 'construction', 'proposed', 'motorway', 'trunk'];
function kindOf(tags) {
  if (MAIN_ROAD.test(tags.name ?? '')) return 'main';
  return FOOTPATHS.includes(tags.highway) ? 'path' : 'road';
}

const round = (n) => Math.round(n * 1e5) / 1e5; // about 1 metre, plenty for a map
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Cut away the parts outside campus, so routes never wander into city lanes.
const lines = [];
for (const way of ways) {
  const tags = way.tags ?? {};
  if (!tags.highway || NOT_STREETS.includes(tags.highway)) continue;
  if (tags.access === 'no' || tags.foot === 'no') continue;
  const kind = kindOf(tags);
  let points = [];
  const finish = () => {
    if (points.length > 1) lines.push({ kind, points });
    points = [];
  };
  way.geometry.forEach((node, i) => {
    const before = way.geometry[i - 1];
    if (before && !onCampus(before) && !onCampus(node)) finish();
    const point = [round(node.lon), round(node.lat)];
    if (!points.length || !same(points.at(-1), point)) points.push(point);
  });
  finish();
}

// Keep only the streets that join up with each other: the biggest connected group.
// (A path that touches nothing else can't be part of a route.)
const key = (p) => p.join(',');
const linesAt = new Map();
lines.forEach((line, i) => line.points.forEach((p) => linesAt.set(key(p), [...(linesAt.get(key(p)) ?? []), i])));
const group = new Array(lines.length).fill(-1);
let groups = 0;
lines.forEach((_, first) => {
  if (group[first] !== -1) return;
  const todo = [first];
  group[first] = groups;
  while (todo.length) {
    for (const p of lines[todo.pop()].points) {
      for (const other of linesAt.get(key(p))) {
        if (group[other] === -1) {
          group[other] = groups;
          todo.push(other);
        }
      }
    }
  }
  groups++;
});
const sizes = new Array(groups).fill(0);
group.forEach((g, i) => (sizes[g] += lines[i].points.length));
const biggest = sizes.indexOf(Math.max(...sizes));
const kept = lines.filter((_, i) => group[i] === biggest);

const geojson = {
  type: 'FeatureCollection',
  attribution: `© OpenStreetMap contributors (ODbL). Downloaded once via Overpass API, ${new Date().toISOString().slice(0, 10)}.`,
  features: kept.map(({ kind, points }) => ({
    type: 'Feature',
    properties: { kind },
    geometry: { type: 'LineString', coordinates: points },
  })),
};
const json = JSON.stringify(geojson) + '\n';
writeFileSync(out, json);
const count = (kind) => kept.filter((l) => l.kind === kind).length;
console.log(`${kept.length} streets saved (${count('main')} main, ${count('road')} small roads, ${count('path')} footpaths), ${Math.round(json.length / 1024)} KB`);
