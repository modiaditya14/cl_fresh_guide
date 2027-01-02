/**
 * Draws the picture that WhatsApp and others show beside a link to the site: public/share.png
 *
 * Run it again only if the name, the headline or the colours change:
 *   node scripts/make-share-image.mjs
 * (Needs the same one-time `npx playwright install chromium` as the PDF.)
 */
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const font = readFileSync(
  createRequire(import.meta.url).resolve('@fontsource-variable/instrument-sans/files/instrument-sans-latin-standard-normal.woff2'),
).toString('base64');
const words = JSON.parse(readFileSync(at('src/i18n/en.json'), 'utf8'));
// The logo is the favicon, recoloured to the dark theme.
const logo = readFileSync(at('public/favicon.svg'), 'utf8')
  .replaceAll('#12395f', '#11264a')
  .replaceAll('#e9f0f8', '#e4f0fc')
  .replaceAll('#f7a080', '#ec917a');
// The rings from the top right corner of the site.
const rings = [140, 230, 320, 410, 500, 590].map((r) => `<circle r="${r}"/>`).join('')
  + Array.from({ length: 12 }, (_, i) => {
    const [x, y] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)];
    return `<line x1="${x * 140}" y1="${y * 140}" x2="${x * 590}" y2="${y * 590}"/>`;
  }).join('');

// The colours are the dark theme's, from src/styles/global.css.
const page = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Sans; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 400 700; font-stretch: 75% 100%; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #091a33; color: #e4f0fc; font-family: Sans; padding: 72px 80px; }
  .ruler { position: absolute; left: 0; right: 0; top: 0; height: 18px; opacity: .25; background: repeating-linear-gradient(90deg, #e4f0fc 0 2px, transparent 2px 24px); }
  .rings { position: absolute; right: -600px; top: -420px; width: 1200px; height: 1200px; fill: none; stroke: #e4f0fc; stroke-width: 2; opacity: .09; }
  .in { position: relative; height: 100%; display: flex; flex-direction: column; }
  .brand { display: flex; align-items: center; gap: 22px; font-size: 58px; font-weight: 700; font-stretch: 80%; }
  .brand svg { width: 84px; height: 84px; }
  .brand em { font-style: normal; color: #ec917a; }
  h1 { margin-top: 62px; max-width: 880px; font-size: 100px; line-height: 1.06; font-weight: 700; font-stretch: 80%; }
  p { margin-top: auto; font-size: 30px; color: #9fb9d6; }
</style>
<div class="ruler"></div>
<svg class="rings" viewBox="-600 -600 1200 1200">${rings}</svg>
<div class="in">
  <div class="brand">${logo}<span>Fresh<em>Kit</em></span></div>
  <h1>${words['home.title']}</h1>
  <p>${words['share.line']}</p>
</div>`;

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await tab.setContent(page, { waitUntil: 'load' });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: at('public/share.png') });
} finally {
  await browser.close();
}
console.log(`Made public/share.png, ${Math.round(statSync(at('public/share.png')).size / 1024)} KB.`);
