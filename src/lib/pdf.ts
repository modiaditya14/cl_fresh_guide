/**
 * The two jobs the PDF needs that the website doesn't: making links work inside
 * a single document, and drawing map pins that don't sit on top of each other.
 * The PDF page itself is src/pages/pdf/[edition].astro.
 */

export interface PdfLinks {
  /** Address of each page that is inside the PDF, e.g. "/academics/attendance/" -> "attendance". */
  chapters: Map<string, string>;
  /** The live site, for everything the PDF doesn't contain. */
  siteUrl: string;
  /** Number of each place on the PDF's maps, e.g. "/places/lt-1/" -> 4. */
  pins: Map<string, number>;
}

/** The anchor of a chapter, and of a heading inside it. */
export const chapterId = (slug: string) => `c-${slug}`;
const headingId = (slug: string, id: string) => `${chapterId(slug)}--${id}`;

/** Where a link written for the website should point from inside the PDF. */
export function pdfHref(href: string, slug: string, links: PdfLinks): string {
  if (href.startsWith('#')) return `#${headingId(slug, href.slice(1))}`;
  // Full web and email addresses already work.
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const [path, hash] = href.split('#');
  const chapter = links.chapters.get(path);
  if (chapter) return `#${hash ? headingId(chapter, hash) : chapterId(chapter)}`;
  if (href === '/map/') return '#campus-map';
  return new URL(href, links.siteUrl).href;
}

/**
 * Prepares one page's HTML for the PDF: heading anchors are made unique (two pages
 * may both have "What you pay"), links are redirected, and a link to a place gets
 * that place's number on the map, so it can be found without opening the website.
 */
export function pdfBody(html: string, slug: string, links: PdfLinks): string {
  return html
    .replace(/(<h[2-6]\b[^>]*?\bid=")([^"]+)"/g, (_, start: string, id: string) => `${start}${headingId(slug, id)}"`)
    .replace(/(<a\b[^>]*?\bhref=")([^"]*)("[^>]*>)([\s\S]*?)<\/a>/g, (_, start: string, href: string, end: string, text: string) => {
      const pin = links.pins.get(href.split('#')[0]);
      const link = `${start}${pdfHref(href, slug, links)}${end}${text}</a>${pin ? `<sup class="pin-ref">${pin}</sup>` : ''}`;
      // Stops a short name such as "LT-3" breaking at its hyphen.
      return text.length <= 8 ? `<span class="nowrap">${link}</span>` : link;
    });
}

export interface Point { x: number; y: number }

/**
 * Nudges pins apart until none overlaps another, keeping them inside the map.
 * Returns new positions in the same order; the map draws a short line back to
 * the real spot for any pin that had to move.
 */
export function spreadPins(points: Point[], gap: number, width: number, height: number): Point[] {
  const margin = gap / 2;
  const clamp = (value: number, max: number) => Math.min(Math.max(value, margin), max - margin);
  const out = points.map((p) => ({ x: clamp(p.x, width), y: clamp(p.y, height) }));
  for (let round = 0; round < 300; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let dx = out[j].x - out[i].x;
        let dy = out[j].y - out[i].y;
        let distance = Math.hypot(dx, dy);
        if (distance >= gap - 0.01) continue;
        // Two pins on exactly the same spot: pick a direction from their order.
        if (distance === 0) [dx, dy, distance] = [Math.cos(i + j), Math.sin(i + j), 1];
        const push = (gap - distance) / 2 / distance;
        out[i] = { x: clamp(out[i].x - dx * push, width), y: clamp(out[i].y - dy * push, height) };
        out[j] = { x: clamp(out[j].x + dx * push, width), y: clamp(out[j].y + dy * push, height) };
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

export interface Box { minLat: number; maxLat: number; minLng: number; maxLng: number }

const M_PER_LAT = 110_900;
const mPerLng = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** A box round some places, with room to spare, widened or heightened to the shape the page wants. */
export function mapBox(places: { lat: number; lng: number }[], paddingMetres: number, widthOverHeight: number): Box {
  const lats = places.map((p) => p.lat);
  const lngs = places.map((p) => p.lng);
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  let width = (Math.max(...lngs) - Math.min(...lngs)) * mPerLng(lat) + 2 * paddingMetres;
  let height = (Math.max(...lats) - Math.min(...lats)) * M_PER_LAT + 2 * paddingMetres;
  if (width / height < widthOverHeight) width = height * widthOverHeight;
  else height = width / widthOverHeight;
  return {
    minLat: lat - height / 2 / M_PER_LAT,
    maxLat: lat + height / 2 / M_PER_LAT,
    minLng: lng - width / 2 / mPerLng(lat),
    maxLng: lng + width / 2 / mPerLng(lat),
  };
}

export const inBox = (p: { lat: number; lng: number }, box: Box) =>
  p.lat >= box.minLat && p.lat <= box.maxLat && p.lng >= box.minLng && p.lng <= box.maxLng;

/** Turns latitude and longitude into flat coordinates in metres, north up, inside a box. */
export function projector(box: Box) {
  const perLng = mPerLng((box.minLat + box.maxLat) / 2);
  return {
    width: (box.maxLng - box.minLng) * perLng,
    height: (box.maxLat - box.minLat) * M_PER_LAT,
    point: (lng: number, lat: number): Point => ({ x: (lng - box.minLng) * perLng, y: (box.maxLat - lat) * M_PER_LAT }),
  };
}
