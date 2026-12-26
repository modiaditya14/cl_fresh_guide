// @ts-check
import { defineConfig } from 'astro/config';

// Preview builds show draft and in-review content with a "DRAFT" banner.
// Cloudflare's builds set WORKERS_CI_BRANCH (Pages: CF_PAGES_BRANCH); anything
// that isn't the main branch counts as a preview. You can also force it locally with
// `npm run build:preview`.
const branch = process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES_BRANCH;
if (branch && branch !== 'main') process.env.PUBLIC_PREVIEW = 'true';

export default defineConfig({
  // Change this when the public name and address are decided (and SITE.url to match).
  site: 'https://cl-fresh-guide.kalmethical.workers.dev',
  trailingSlash: 'always',
  i18n: {
    // English only for v1. To add a language later: add it here, add
    // src/i18n/<lang>.json and content folders named <lang>/.
    locales: ['en'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
  // Pre-render-friendly prefetch keeps page-to-page taps quick on slow data.
  prefetch: { prefetchAll: false, defaultStrategy: 'tap' },
});
