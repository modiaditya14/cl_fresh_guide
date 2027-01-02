import type { APIRoute } from 'astro';
import { SITE, IS_PREVIEW } from '../config/site';

/** Blocks all crawlers until SITE.indexable is switched on at launch. */
export const GET: APIRoute = () =>
  new Response(
    SITE.indexable && !IS_PREVIEW ? `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', SITE.url)}\n` : 'User-agent: *\nDisallow: /\n',
    { headers: { 'Content-Type': 'text/plain' } },
  );
