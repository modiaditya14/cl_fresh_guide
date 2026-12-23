/**
 * Walking routes along the campus streets.
 *
 * The streets come from public/map-data/campus-paths.geojson (saved by scripts/get-campus-paths.mjs).
 * Everything is worked out on the reader's phone, so their location is never sent anywhere.
 *
 * Routes prefer the radial and ring roads, because those are the easiest to follow.
 * To tune how they behave, change the numbers below.
 */
import { distanceMetres, type Point } from './walk';

/** Small roads and footpaths count as this many times longer than they are, so routes prefer main roads. */
const SMALL_STREET_FACTOR = 2;
/** Walking off the street, from a building to the road, counts as this many times longer, so routes don't cut through buildings. */
const OFF_STREET_FACTOR = 3;
/** A place can join any street within this many metres, not only the very nearest one. */
const JOIN_WITHIN_METRES = 60;
/** Further than this from every street (say, out of campus), we don't guess a route. */
const TOO_FAR_METRES = 150;
/** A route longer than this many straight lines probably means a path is missing from the map data. */
const MAX_DETOUR = 2.5;
/** Less street than this means the two places are side by side, so there's no real route to show. */
const MIN_STREET_METRES = 10;

type LngLat = [number, number];
type Street = { properties: { kind: 'main' | 'road' | 'path' }; geometry: { coordinates: LngLat[] } };
export type StreetFile = { features: Street[] };

/** One straight bit of street between two corners. */
type Piece = { a: number; b: number; metres: number; factor: number };
export type Streets = { corners: Point[]; pieces: Piece[]; piecesAt: Piece[][] };

/** A spot where a place can step onto a street. `along` is how far it is from a to b (0 to 1). */
type Join = { piece: Piece; along: number; spot: Point; walkOn: number };

/** `path` is the part along the streets. `metres` is the whole walk, including getting to and from the street. */
export type Route = { path: LngLat[]; metres: number };

/** Turns the saved street file into corners joined by pieces. Two streets meet where they share a corner. */
export function buildStreets(file: StreetFile): Streets {
  const streets: Streets = { corners: [], pieces: [], piecesAt: [] };
  const numberOf = new Map<string, number>();

  const cornerNumber = ([lng, lat]: LngLat) => {
    const key = `${lng},${lat}`;
    let n = numberOf.get(key);
    if (n === undefined) {
      n = streets.corners.push({ lat, lng }) - 1;
      streets.piecesAt.push([]);
      numberOf.set(key, n);
    }
    return n;
  };

  for (const { properties, geometry } of file.features) {
    const numbers = geometry.coordinates.map(cornerNumber);
    for (let i = 1; i < numbers.length; i++) {
      const [a, b] = [numbers[i - 1], numbers[i]];
      const metres = distanceMetres(streets.corners[a], streets.corners[b]);
      const piece = { a, b, metres, factor: properties.kind === 'main' ? 1 : SMALL_STREET_FACTOR };
      streets.pieces.push(piece);
      streets.piecesAt[a].push(piece);
      streets.piecesAt[b].push(piece);
    }
  }
  return streets;
}

/** The streets a place could step onto: the nearest, plus any others close by. */
function findJoins({ corners, pieces }: Streets, place: Point): Join[] {
  // Over a few hundred metres the ground is flat enough for plain x/y geometry.
  const squash = Math.cos((place.lat * Math.PI) / 180);
  const joins = pieces.map((piece) => {
    const [a, b] = [corners[piece.a], corners[piece.b]];
    const [ax, ay] = [(a.lng - place.lng) * squash, a.lat - place.lat];
    const [dx, dy] = [(b.lng - a.lng) * squash, b.lat - a.lat];
    const lengthSquared = dx * dx + dy * dy;
    const along = lengthSquared ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSquared)) : 0;
    const spot = { lat: a.lat + along * (b.lat - a.lat), lng: a.lng + along * (b.lng - a.lng) };
    return { piece, along, spot, walkOn: distanceMetres(place, spot) };
  });
  const nearest = Math.min(...joins.map((j) => j.walkOn));
  if (nearest > TOO_FAR_METRES) return [];
  return joins.filter((j) => j.walkOn === nearest || j.walkOn <= JOIN_WITHIN_METRES);
}

/** The best walk between two points, or null if we don't have one we trust. */
export function findRoute(streets: Streets, from: Point, to: Point): Route | null {
  const { corners, piecesAt } = streets;
  const starts = findJoins(streets, from);
  const ends = findJoins(streets, to);
  if (!starts.length || !ends.length) return null;

  const joinCost = (j: Join) => j.walkOn * OFF_STREET_FACTOR;
  const pieceCost = (p: Piece, part = 1) => p.metres * p.factor * part;

  // Dijkstra's method: keep taking the cheapest corner we haven't settled yet,
  // and see whether going through it makes its neighbours cheaper to reach.
  const cost = new Array<number>(corners.length).fill(Infinity);
  const cameFrom = new Array<number>(corners.length).fill(-1); // the corner before this one
  const startedAt = new Array<Join | null>(corners.length).fill(null); // or the spot, if this corner is the first
  const settled = new Array<boolean>(corners.length).fill(false);

  for (const join of starts) {
    const { piece, along } = join;
    for (const [corner, part] of [[piece.a, along], [piece.b, 1 - along]]) {
      const c = joinCost(join) + pieceCost(piece, part);
      if (c < cost[corner]) {
        cost[corner] = c;
        startedAt[corner] = join;
      }
    }
  }
  for (;;) {
    let here = -1;
    for (let i = 0; i < cost.length; i++) {
      if (!settled[i] && cost[i] < (here === -1 ? Infinity : cost[here])) here = i;
    }
    if (here === -1) break; // nothing left that we can reach
    settled[here] = true;
    for (const piece of piecesAt[here]) {
      const next = piece.a === here ? piece.b : piece.a;
      const c = cost[here] + pieceCost(piece);
      if (c < cost[next]) {
        cost[next] = c;
        cameFrom[next] = here;
        startedAt[next] = null;
      }
    }
  }

  // Pick the cheapest way to finish.
  let bestCost = Infinity;
  let best: Point[] = [];
  for (const end of ends) {
    for (const [corner, part] of [[end.piece.a, end.along], [end.piece.b, 1 - end.along]]) {
      const c = cost[corner] + pieceCost(end.piece, part) + joinCost(end);
      if (c >= bestCost) continue;
      bestCost = c;
      best = [end.spot];
      let at = corner;
      for (; at !== -1; at = cameFrom[at]) {
        best.unshift(corners[at]);
        if (startedAt[at]) {
          best.unshift(startedAt[at]!.spot);
          break;
        }
      }
    }
    // Both places on the same bit of street: no corner in between.
    for (const start of starts) {
      if (start.piece !== end.piece) continue;
      const c = joinCost(start) + pieceCost(end.piece, Math.abs(end.along - start.along)) + joinCost(end);
      if (c < bestCost) {
        bestCost = c;
        best = [start.spot, end.spot];
      }
    }
  }
  if (!best.length) return null;

  let onStreet = 0;
  for (let i = 1; i < best.length; i++) onStreet += distanceMetres(best[i - 1], best[i]);
  if (onStreet < MIN_STREET_METRES) return null;
  const metres = distanceMetres(from, best[0]) + onStreet + distanceMetres(best[best.length - 1], to);
  if (metres > distanceMetres(from, to) * MAX_DETOUR) return null;

  return { path: best.map(({ lng, lat }): LngLat => [lng, lat]), metres };
}
