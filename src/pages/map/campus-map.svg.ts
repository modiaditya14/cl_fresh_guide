/**
 * The campus map as one picture to keep on a phone or print: /map/campus-map.svg
 * Made when the site is built, from the same files as the live map, so it is never
 * behind the place pages. The map page turns it into a PNG when it is downloaded.
 *
 * It is light in both themes (it may be printed) and uses the device's own font,
 * because a picture can't load the site's.
 */
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { SITE } from '../../config/site';
import { LECTURE_THEATRES } from '../../config/sections';
import { formatDate, getPlaces, splitId } from '../../lib/content';
import { inBox, mapBox, projector, spreadPins, type Box } from '../../lib/pdf';
import { t } from '../../i18n';

const WIDTH = 1600;
const MARGIN = 40;
const INNER = WIDTH - 2 * MARGIN;
const KEY_COLUMNS = 2;
const KEY_ROW = 42;

type Place = { n: number; title: string; lat: number; lng: number; verified: boolean };

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (file: string) => JSON.parse(readFileSync(`public/map-data/${file}`, 'utf8')).features;

const text = (x: number, y: number, size: number, words: string, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(words)}</text>`;

/** One map with its numbered pins, INNER wide, with its top edge at `top`. */
function drawMap(box: Box, places: Place[], top: number, detail?: Box) {
  const map = projector(box);
  const unit = map.width / INNER; // metres in one pixel of the picture
  const height = Math.round(map.height / unit);
  const line = (ring: number[][]) =>
    ring.map(([lng, lat], i) => {
      const p = map.point(lng, lat);
      return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }).join('');
  const buildings = read('campus-buildings.geojson').map((f: any) => `${line(f.geometry.coordinates[0])}Z`).join('');
  const ways = read('campus-paths.geojson');
  const streets = (kind: string, width: number, colour: string) =>
    `<path d="${ways.filter((f: any) => f.properties.kind === kind).map((f: any) => line(f.geometry.coordinates)).join('')}" fill="none" stroke="${colour}" stroke-width="${width * unit}" stroke-linecap="round" stroke-linejoin="round"/>`;

  const radius = 19 * unit;
  const real = places.map((p) => map.point(p.lng, p.lat));
  const pins = spreadPins(real, radius * 2.15, map.width, map.height);
  const dots = places.map((place, i) => {
    const moved = Math.hypot(pins[i].x - real[i].x, pins[i].y - real[i].y) > radius * 0.6;
    const leader = moved
      ? `<line x1="${real[i].x}" y1="${real[i].y}" x2="${pins[i].x}" y2="${pins[i].y}" stroke="#17304f" stroke-width="${2 * unit}"/><circle cx="${real[i].x}" cy="${real[i].y}" r="${4 * unit}" fill="#17304f"/>`
      : '';
    return `${leader}<circle cx="${pins[i].x}" cy="${pins[i].y}" r="${radius}" fill="#a83812" stroke="#fff" stroke-width="${3 * unit}"/>`
      + text(pins[i].x, pins[i].y, 21 * unit, String(place.n), 'fill="#fff" font-weight="700" text-anchor="middle" dominant-baseline="central"');
  }).join('');

  let outline = '';
  if (detail) {
    const from = map.point(detail.minLng, detail.maxLat);
    const to = map.point(detail.maxLng, detail.minLat);
    outline = `<rect x="${from.x}" y="${from.y}" width="${to.x - from.x}" height="${to.y - from.y}" fill="none" stroke="#a83812" stroke-width="${4 * unit}" stroke-dasharray="${14 * unit} ${9 * unit}"/>`
      + text((from.x + to.x) / 2, (from.y + to.y) / 2, 26 * unit, t('map.sheet.closer'), `fill="#17304f" font-weight="700" text-anchor="middle" stroke="#fff" stroke-width="${7 * unit}" paint-order="stroke"`);
  }
  const bar = map.width > 900 ? 200 : 100; // metres
  const scale = `<line x1="${24 * unit}" y1="${map.height - 24 * unit}" x2="${24 * unit + bar}" y2="${map.height - 24 * unit}" stroke="#17304f" stroke-width="${5 * unit}"/>`
    + text(24 * unit + bar / 2, map.height - 36 * unit, 20 * unit, `${bar} m`, `fill="#17304f" font-weight="700" text-anchor="middle" stroke="#fff" stroke-width="${6 * unit}" paint-order="stroke"`);

  const svg = `<svg x="${MARGIN}" y="${top}" width="${INNER}" height="${height}" viewBox="0 0 ${map.width.toFixed(0)} ${map.height.toFixed(0)}">`
    + `<rect width="100%" height="100%" fill="#f4f8fc"/><path d="${buildings}" fill="#d5e2f1"/>`
    + streets('path', 2, '#a9bdd6') + streets('road', 6, '#a9bdd6') + streets('main', 11, '#7794b5')
    + outline + dots + scale + '</svg>'
    + `<rect x="${MARGIN}" y="${top}" width="${INNER}" height="${height}" fill="none" stroke="#7794b5" stroke-width="2"/>`;
  return { svg, height };
}

export const GET: APIRoute = async () => {
  const places = (await getPlaces()).map((p) => ({
    slug: splitId(p.id).slug,
    title: p.data.title,
    category: p.data.category,
    lat: p.data.lat,
    lng: p.data.lng,
    verified: p.data.pinVerified,
  }));
  // The same two areas as the PDF: the whole campus, and a closer look at where classes are.
  const teaching = places.filter((p) => p.category === 'academic' || LECTURE_THEATRES.includes(p.slug));
  const near = mapBox(teaching, 60, 1.25);
  const far = mapBox(places, 90, 1);
  const byName = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);
  const outside = places.filter((p) => !inBox(p, near)).sort(byName).map((p, i) => ({ ...p, n: i + 1 }));
  const inside = places.filter((p) => inBox(p, near)).sort(byName).map((p, i) => ({ ...p, n: outside.length + i + 1 }));

  const parts: string[] = [];
  let y = 0;
  const heading = (words: string) => {
    parts.push(text(MARGIN, y + 66, 38, words, 'fill="#17304f" font-weight="700"'));
    y += 90;
  };
  const key = (list: Place[]) => {
    const rows = Math.ceil(list.length / KEY_COLUMNS);
    list.forEach((p, i) => {
      const x = MARGIN + Math.floor(i / rows) * (INNER / KEY_COLUMNS);
      const rowY = y + 44 + (i % rows) * KEY_ROW;
      parts.push(text(x, rowY, 28, String(p.n), 'fill="#a83812" font-weight="700"'));
      parts.push(text(x + 52, rowY, 28, p.title, 'fill="#17304f"'));
    });
    y += 44 + rows * KEY_ROW;
  };
  const map = (box: Box, list: Place[], detail?: Box) => {
    const drawn = drawMap(box, list, y, detail);
    parts.push(drawn.svg);
    y += drawn.height;
  };

  heading(`${SITE.name}: ${t('map.title')}`);
  map(far, outside, near);
  key(outside);
  heading(t('map.sheet.near'));
  map(near, inside);
  key(inside);

  const madeOn = formatDate(new Date(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const notes = [
    places.some((p) => !p.verified) && t('map.sheet.unchecked'),
    t('footer.independent'),
    `${t('map.sheet.made').replace('{date}', madeOn)} ${new URL('/map/', SITE.url).href}`,
    t('pdf.mapCredit'),
  ].filter(Boolean) as string[];
  y += 30;
  for (const note of notes) {
    y += 34;
    parts.push(text(MARGIN, y, 24, note, 'fill="#435973"'));
  }
  y += MARGIN;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${y}" viewBox="0 0 ${WIDTH} ${y}" font-family="system-ui, -apple-system, Roboto, 'Segoe UI', sans-serif">`
    + `<rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
