/**
 * Draws the campus plan on the homepage.
 *
 * It turns the building outlines (public/map-data/campus-buildings.geojson) and the
 * roads, green areas and water (map-data/campus-roads.json), all from OpenStreetMap,
 * into a few flat SVG paths at build time. No map library and no JavaScript on the
 * reader's phone. Pins are placed as percentages, so they can be real links.
 */
import fs from 'node:fs';
import path from 'node:path';

type Pt = [number, number];
type Feature = { geometry: { type: string; coordinates: Pt[][] } };
type Roads = {
  roads: { c: string; p: Pt[] }[];
  green: { c: string; p: Pt[] }[];
  water: { line?: boolean; p: Pt[] }[];
};

const ROOT = process.cwd();
let buildings: Pt[][] | undefined;
let roadData: Roads | undefined;

function loadBuildings(): Pt[][] {
  if (buildings) return buildings;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/map-data/campus-buildings.geojson'), 'utf8')) as { features: Feature[] };
  buildings = data.features.filter((f) => f.geometry.type === 'Polygon').map((f) => f.geometry.coordinates[0]);
  return buildings;
}
function loadRoads(): Roads {
  if (roadData) return roadData;
  roadData = JSON.parse(fs.readFileSync(path.join(ROOT, 'map-data/campus-roads.json'), 'utf8')) as Roads;
  return roadData;
}

export function buildPlan(points: { lat: number; lng: number }[], width = 1000) {
  const all = loadBuildings();
  const lngs = [...all.flat().map((c) => c[0]), ...points.map((p) => p.lng)];
  const lats = [...all.flat().map((c) => c[1]), ...points.map((p) => p.lat)];
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const midLat = (minLat + maxLat) / 2;
  const stretch = Math.cos((midLat * Math.PI) / 180); // a degree of longitude is shorter than one of latitude
  const pad = 0.04;
  const spanX = (maxLng - minLng) * stretch;
  const spanY = maxLat - minLat;
  const k = width / (spanX * (1 + 2 * pad));
  const height = Math.round(spanY * (1 + 2 * pad) * k);
  const x = (lng: number) => ((lng - minLng) * stretch + spanX * pad) * k;
  const y = (lat: number) => ((maxLat - lat) + spanY * pad) * k;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const inside = (px: number, py: number) => px > -40 && px < width + 40 && py > -40 && py < height + 40;

  /** One ring or line to path text, dropping points that are almost on top of the last one. */
  const trace = (pts: Pt[], close: boolean) => {
    const out: string[] = [];
    let lx = -1e9, ly = -1e9, anyInside = false;
    pts.forEach(([lng, lat], i) => {
      const px = r1(x(lng)), py = r1(y(lat));
      if (inside(px, py)) anyInside = true;
      const last = i === pts.length - 1;
      if (!last && Math.hypot(px - lx, py - ly) < 1.2) return;
      out.push(`${px} ${py}`);
      lx = px; ly = py;
    });
    if (!anyInside || out.length < 2) return '';
    return `M${out.join('L')}${close ? 'Z' : ''}`;
  };

  const rd = loadRoads();
  const roadClass = (c: string) => (c === 'path' || c === 'track' ? 'paths' : 'roads');
  const layers = {
    buildings: all.map((ring) => trace(ring, true)).join(''),
    roads: rd.roads.filter((r) => roadClass(r.c) === 'roads').map((r) => trace(r.p, false)).join(''),
    paths: rd.roads.filter((r) => roadClass(r.c) === 'paths').map((r) => trace(r.p, false)).join(''),
    green: rd.green.map((g) => trace(g.p, true)).join(''),
    water: rd.water.filter((w) => !w.line).map((w) => trace(w.p, true)).join(''),
    streams: rd.water.filter((w) => w.line).map((w) => trace(w.p, false)).join(''),
  };

  return {
    width,
    height,
    layers,
    /** Metres on the ground for one drawing unit, so a scale bar can be drawn true. */
    metersPerUnit: 111_000 / k,
    /** A point in drawing units (for text and shapes inside the SVG). */
    xy: (lat: number, lng: number) => ({ x: r1(x(lng)), y: r1(y(lat)) }),
    at: (lat: number, lng: number) => ({
      left: `${((x(lng) / width) * 100).toFixed(2)}%`,
      top: `${((y(lat) / height) * 100).toFixed(2)}%`,
    }),
  };
}
