/**
 * The list of pages, for search engines: /sitemap.xml
 * Only pages meant to be found are here: no sign-in, review or offline pages.
 * Search engines stay blocked (robots.txt.ts) until SITE.indexable is switched on.
 */
import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { HIDDEN_SECTIONS, VISIBLE_SECTIONS } from '../config/sections';
import { getEvents, getGuidePages, getPlaces, getSubjects, guideUrl, placeUrl, subjectUrl, eventUrl } from '../lib/content';

export const GET: APIRoute = async () => {
  const paths = [
    '/',
    '/seniors/',
    '/about/',
    '/map/',
    '/events/',
    '/subjects/',
    // /events/ is the calendar, listed above.
    ...VISIBLE_SECTIONS.filter((s) => s.id !== 'events').map((s) => `/${s.id}/`),
    ...(await getGuidePages()).filter((p) => !HIDDEN_SECTIONS.includes(p.data.section)).map(guideUrl),
    ...(await getSubjects()).map(subjectUrl),
    ...(await getPlaces()).map(placeUrl),
    ...(await getEvents()).map(eventUrl),
  ];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, SITE.url).href}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
