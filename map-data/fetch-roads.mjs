/**
 * Downloads roads, green areas and water for the campus from OpenFreeMap's free
 * vector tiles (OpenStreetMap data) and saves them as one small JSON file:
 * map-data/campus-roads.json
 *
 * Run it by hand, once, only when the map needs refreshing:
 *   node map-data/fetch-roads.mjs
 *
 * It fetches 4 tiles in total. The site reads the saved file, never the tiles.
 * Data: © OpenStreetMap contributors (ODbL 1.0), served by OpenFreeMap.
 */
import { gunzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const Z = 14;
const X = [11968, 11969];
const Y = [7002, 7003];
// Campus box, with a little margin (lng/lat).
const BOX = { minLng: 82.976, maxLng: 82.9995, minLat: 25.2545, maxLat: 25.2765 };

const meta = await (await fetch('https://tiles.openfreemap.org/planet')).json();
const template = meta.tiles[0];

/* ---- a tiny Mapbox Vector Tile reader ---- */
function reader(buf) {
  let p = 0;
  const varint = () => { let r = 0, s = 0, b; do { b = buf[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return r; };
  return { get pos() { return p; }, set pos(v) { p = v; }, varint, bytes: (n) => { const o = buf.subarray(p, p + n); p += n; return o; }, get done() { return p >= buf.length; } };
}
function fields(buf, fn) {
  const r = reader(buf);
  while (!r.done) {
    const tag = r.varint(), f = tag >> 3, w = tag & 7;
    if (w === 0) fn(f, r.varint());
    else if (w === 2) fn(f, r.bytes(r.varint()));
    else if (w === 1) r.pos += 8;
    else if (w === 5) r.pos += 4;
  }
}
const str = (b) => Buffer.from(b).toString('utf8');
function decodeValue(buf) { let v; fields(buf, (f, x) => { v = f === 1 ? str(x) : x; }); return v; }
function packed(buf) { const out = [], r = reader(buf); while (!r.done) out.push(r.varint()); return out; }

function decodeTile(buf) {
  const layers = {};
  fields(buf, (f, lb) => {
    if (f !== 3) return;
    const layer = { name: '', keys: [], values: [], features: [], extent: 4096 };
    fields(lb, (lf, x) => {
      if (lf === 1) layer.name = str(x);
      else if (lf === 2) layer.features.push(x);
      else if (lf === 3) layer.keys.push(str(x));
      else if (lf === 4) layer.values.push(decodeValue(x));
      else if (lf === 5) layer.extent = x;
    });
    layers[layer.name] = layer.features.map((fb) => {
      const feat = { tags: {}, type: 0, geom: [] };
      fields(fb, (ff, x) => {
        if (ff === 2) { const t = packed(x); for (let i = 0; i < t.length; i += 2) feat.tags[layer.keys[t[i]]] = layer.values[t[i + 1]]; }
        else if (ff === 3) feat.type = x;
        else if (ff === 4) feat.geom = packed(x);
      });
      const rings = []; let cur = [], x = 0, y = 0, i = 0;
      const g = feat.geom;
      while (i < g.length) {
        const cmd = g[i] & 7, count = g[i] >> 3; i++;
        for (let k = 0; k < count; k++) {
          if (cmd === 7) { if (cur.length) { cur.push(cur[0]); rings.push(cur); cur = []; } continue; }
          const dx = g[i++], dy = g[i++];
          x += (dx >> 1) ^ -(dx & 1); y += (dy >> 1) ^ -(dy & 1);
          if (cmd === 1 && cur.length) { rings.push(cur); cur = []; }
          cur.push([x, y]);
        }
      }
      if (cur.length) rings.push(cur);
      return { tags: feat.tags, type: feat.type, rings, extent: layer.extent };
    });
  });
  return layers;
}

const n = 2 ** Z;
const toLngLat = (tx, ty, [px, py], ext) => [
  +(((tx + px / ext) / n) * 360 - 180).toFixed(5),
  +((Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + py / ext)) / n))) * 180) / Math.PI).toFixed(5),
];
const inBox = (pts) => pts.some(([lng, lat]) => lng >= BOX.minLng && lng <= BOX.maxLng && lat >= BOX.minLat && lat <= BOX.maxLat);

const out = { roads: [], green: [], water: [] };
const seen = new Set();
for (let tx = X[0]; tx <= X[1]; tx++) {
  for (let ty = Y[0]; ty <= Y[1]; ty++) {
    const res = await fetch(template.replace('{z}', Z).replace('{x}', tx).replace('{y}', ty));
    let buf = Buffer.from(await res.arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = gunzipSync(buf);
    const L = decodeTile(buf);
    const conv = (f) => f.rings.map((r) => r.map((pt) => toLngLat(tx, ty, pt, f.extent)));
    for (const f of L.transportation ?? []) {
      if (f.type !== 2 || ['rail', 'transit', 'ferry'].includes(f.tags.class)) continue;
      for (const pts of conv(f)) if (inBox(pts)) out.roads.push({ c: f.tags.class, p: pts });
    }
    for (const f of L.waterway ?? []) { if (f.type === 2) for (const pts of conv(f)) if (inBox(pts)) out.water.push({ line: true, p: pts }); }
    for (const f of L.water ?? []) { if (f.type === 3) for (const pts of conv(f)) if (inBox(pts)) out.water.push({ p: pts }); }
    for (const name of ['landcover', 'park', 'landuse']) {
      for (const f of L[name] ?? []) {
        const cls = f.tags.class;
        if (f.type !== 3) continue;
        if (name === 'landuse' && !['pitch', 'playground', 'stadium', 'track', 'cemetery', 'garden', 'recreation_ground'].includes(cls)) continue;
        if (name === 'landcover' && !['grass', 'wood', 'farmland', 'wetland'].includes(cls)) continue;
        for (const pts of conv(f)) if (inBox(pts)) out.green.push({ c: cls ?? name, p: pts });
      }
    }
  }
}
// Tiles overlap at the edges, so drop exact duplicates.
const dedupe = (arr) => arr.filter((o) => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; });
out.roads = dedupe(out.roads); out.green = dedupe(out.green); out.water = dedupe(out.water);
writeFileSync(new URL('../map-data/campus-roads.json', import.meta.url), JSON.stringify(out));
const byClass = {}; for (const r of out.roads) byClass[r.c] = (byClass[r.c] ?? 0) + 1;
console.log('roads', out.roads.length, byClass, '· green', out.green.length, '· water', out.water.length);
