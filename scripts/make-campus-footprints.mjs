/**
 * Draws the faint building-outline pattern used as a background on the home page.
 *
 * Run it again only if public/map-data/campus-buildings.geojson changes:
 *   node scripts/make-campus-footprints.mjs
 *
 * It reads the building outlines (© OpenStreetMap contributors, ODbL) and writes
 * public/campus-footprints.svg: one shape per building, no colour. The site tints
 * it with the theme colours using a CSS mask, so it works in light and dark mode.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../public/map-data/campus-buildings.geojson', import.meta.url);
const out = new URL('../public/campus-footprints.svg', import.meta.url);
const rings = JSON.parse(readFileSync(src, 'utf8')).features.flatMap((f) => {
  const g = f.geometry;
  if (g.type === 'Polygon') return [g.coordinates[0]];
  if (g.type === 'MultiPolygon') return g.coordinates.map((p) => p[0]);
  return [];
});

const lngs = rings.flat().map((c) => c[0]);
const lats = rings.flat().map((c) => c[1]);
const [minLng, maxLng, minLat, maxLat] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
const stretch = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180)); // degrees of longitude are shorter than latitude
const scale = 1000 / ((maxLng - minLng) * stretch);
const width = 1000;
const height = Math.round((maxLat - minLat) * scale);
const r = (n) => Math.round(n); // whole units are plenty for a faint background

const d = rings
  .map((ring) => 'M' + ring.map(([lng, lat]) => `${r((lng - minLng) * stretch * scale)} ${r((maxLat - lat) * scale)}`).join('L') + 'Z')
  .join('');

writeFileSync(
  out,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path d="${d}"/></svg>\n`,
);
console.log(`${rings.length} buildings, ${width}x${height}, ${(d.length / 1024).toFixed(1)} KB`);
