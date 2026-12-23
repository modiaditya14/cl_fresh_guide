/**
 * Walking distance and time between two points, plus the "Open in Maps" link.
 *
 * The distance normally comes from a route along the campus streets (see route.ts).
 * When there is no such route, we measure the straight line between the two points
 * and add a bit, because real paths bend. To tune it, change the two numbers below.
 */

/** Real paths are about this many times longer than a straight line. */
export const DETOUR_FACTOR = 1.3;
/** Normal walking pace, in metres per minute. */
export const WALK_METRES_PER_MIN = 80;

/** The middle of campus. The map opens here. */
export const CAMPUS_CENTRE = { lat: 25.2625, lng: 82.9895 };
/** Further than this from the middle of campus, a walking time makes no sense. */
export const FAR_FROM_CAMPUS_METRES = 5000;

export type Point = { lat: number; lng: number };

const EARTH_RADIUS_METRES = 6_371_000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance in metres (the "haversine" formula, which allows for the Earth being round). */
export function distanceMetres(a: Point, b: Point): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(h));
}

/** Roughly how far you actually walk, in metres. */
export const walkMetres = (a: Point, b: Point) => distanceMetres(a, b) * DETOUR_FACTOR;

/** Whole minutes to walk that far. 0 means "less than a minute". */
export function walkMinutes(metres: number): number {
  const minutes = metres / WALK_METRES_PER_MIN;
  return minutes < 1 ? 0 : Math.round(minutes);
}

/** Rounds a distance for showing: 243 -> 240 m, 1493 -> 1.5 km, 683400 -> 683 km. */
export function roundDistance(metres: number): { value: number; unit: 'm' | 'km' } {
  const toTen = Math.round(metres / 10) * 10;
  if (toTen < 1000) return { value: Math.max(toTen, 10), unit: 'm' };
  const km = metres / 1000;
  return { value: km < 10 ? Math.round(km * 10) / 10 : Math.round(km), unit: 'km' };
}

/** Google Maps walking directions to a place. Sends only the place's coordinates. */
export const mapsDirectionsUrl = ({ lat, lng }: Point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;

/**
 * Google Maps walking route between two places, for turn-by-turn directions.
 * Leave `from` out for "My location": Google then starts from the reader's own position,
 * so we never put their coordinates in a link.
 */
export const mapsRouteUrl = (to: Point, from?: Point) =>
  `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${to.lat},${to.lng}&travelmode=walking`;
