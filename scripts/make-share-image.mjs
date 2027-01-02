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
  createRequire(import.meta.url).resolve('@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2'),
).toString('base64');
const words = JSON.parse(readFileSync(at('src/i18n/en.json'), 'utf8'));
const dataUrl = (path) => `data:image/svg+xml;base64,${readFileSync(at(path)).toString('base64')}`;

// The colours are the dark theme's, from src/styles/global.css.
const page = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Sans; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 400 700; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #112b4a; color: #e9f0f8; font-family: Sans; padding: 72px 80px; }
  .plan { position: absolute; inset: 0; background: #33557b; opacity: .55;
    -webkit-mask: url(${dataUrl('public/campus-footprints.svg')}) right -260px center / 900px auto no-repeat; }
  .in { position: relative; height: 100%; display: flex; flex-direction: column; }
  .brand { display: flex; align-items: center; gap: 22px; font-size: 52px; font-weight: 700; letter-spacing: -0.035em; }
  .brand img { width: 84px; height: 84px; }
  .brand em { font-style: normal; color: #f7a080; }
  h1 { margin-top: 62px; max-width: 860px; font-size: 82px; line-height: 1.08; letter-spacing: -0.03em; font-weight: 700; }
  p { margin-top: auto; font-size: 30px; color: #b0c3d8; }
  .credit { position: absolute; right: 16px; bottom: 10px; font-size: 14px; color: #b0c3d8; }
</style>
<div class="plan"></div>
<div class="in">
  <div class="brand"><img src="${dataUrl('public/favicon.svg')}" alt=""><span>Fresh<em>Kit</em></span></div>
  <h1>${words['home.title']}</h1>
  <p>${words['share.line']}</p>
</div>
<span class="credit">${words['home.planCredit']} contributors</span>`;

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
