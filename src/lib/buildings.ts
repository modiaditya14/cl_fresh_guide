/**
 * Which building outlines (public/map-data/campus-buildings.geojson) have a place pin inside them.
 * The 3D map colours those buildings, so a reader can spot "the building I'm looking for".
 * Runs while the site is built; nothing here is sent to the reader's phone except the list of ids.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Ring = [number, number][];
type Building = { properties: { id: number }; geometry: { type: string; coordinates: Ring[] } };

// Is the point inside this ring? (Standard "ray crossing" test.)
function inRing(ring: Ring, lng: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Ids of the buildings that contain at least one of the given points. Pins on grounds or gates match nothing. */
export function buildingsWithPins(points: { lat: number; lng: number }[]): number[] {
  const file = join(process.cwd(), 'public', 'map-data', 'campus-buildings.geojson');
  const buildings = (JSON.parse(readFileSync(file, 'utf8')) as { features: Building[] }).features;
  const ids = new Set<number>();
  for (const b of buildings) {
    if (b.geometry.type !== 'Polygon') continue;
    const [outer, ...holes] = b.geometry.coordinates;
    if (points.some((p) => inRing(outer, p.lng, p.lat) && !holes.some((h) => inRing(h, p.lng, p.lat)))) {
      ids.add(b.properties.id);
    }
  }
  return [...ids];
}
