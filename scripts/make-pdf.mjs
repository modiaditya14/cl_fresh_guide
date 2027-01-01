/**
 * Makes the PDF edition of the guide: npm run pdf
 *
 * 1. Builds the site with the PDF page included (into .pdf-build/, not the live dist/).
 * 2. Opens that page in a headless Chrome and prints it to pdf/.
 *
 * The first time on a computer, Chrome for this has to be downloaded once:
 *   npx playwright install chromium
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const built = join(root, '.pdf-build');
const out = join(root, 'pdf', 'FreshKit-guide.pdf');

const build = spawnSync('npx', ['astro', 'build', '--outDir', '.pdf-build'], {
  cwd: root,
  stdio: 'inherit',
  // Not a preview build: the PDF follows the same rules as the live site.
  env: { ...process.env, PUBLIC_PDF: 'true', PUBLIC_PREVIEW: 'false' },
});
if (build.status !== 0) process.exit(build.status ?? 1);

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // Serve the built files straight from disk, so no web server is needed.
  await page.route('http://pdf.local/**', (route) => {
    let path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(built, path);
    if (!file.startsWith(built) || !existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: file, contentType: TYPES[extname(file)] });
  });
  const missing = [];
  page.on('response', (r) => r.status() >= 400 && missing.push(r.url()));
  await page.emulateMedia({ media: 'print' });
  await page.goto('http://pdf.local/pdf/guide/', { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  if (missing.length) throw new Error(`The PDF page couldn't load: ${missing.join(', ')}`);

  const options = { preferCSSPageSize: true, printBackground: true };
  const pageCount = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;

  // Chrome can't write page numbers into a contents list, so each part is printed
  // on its own first to count its pages. Every part starts on a new page.
  const parts = await page.$$eval('[data-part]', (els) => els.map((el) => el.dataset.part));
  const showOnly = (name) =>
    page.$$eval('[data-part]', (els, name) => els.forEach((el) => (el.style.display = !name || el.dataset.part === name ? '' : 'none')), name);
  const startsOn = {};
  let next = 1;
  for (const part of parts) {
    await showOnly(part);
    startsOn[part] = next;
    next += pageCount(await page.pdf(options));
  }
  await showOnly(null);
  await page.$$eval('[data-page-of]', (els, startsOn) => els.forEach((el) => (el.textContent = startsOn[el.dataset.pageOf])), startsOn);

  const pdf = await page.pdf({ ...options, tagged: true, outline: true });
  const total = pageCount(pdf);
  if (total !== next - 1) throw new Error(`The contents page would be wrong: the parts add up to ${next - 1} pages, the whole PDF has ${total}.`);
  mkdirSync(join(root, 'pdf'), { recursive: true });
  writeFileSync(out, pdf);
  console.log(`\nMade pdf/FreshKit-guide.pdf: ${total} pages, ${Math.round(statSync(out).size / 1024)} KB.`);
} finally {
  await browser.close();
}
