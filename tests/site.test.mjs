// Checks for the walking routes, the map search and the "not finished yet" labels. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The site's code imports files without their endings (`./walk`) and imports en.json directly,
// which Astro allows but plain Node doesn't. This teaches Node to do the same.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('.')) throw error;
      for (const ending of ['.ts', '/index.ts']) {
        try {
          return next(specifier + ending, context);
        } catch {}
      }
      throw error;
    }
  },
  load(url, context, next) {
    if (!url.endsWith('.json')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: `export default ${readFileSync(new URL(url), 'utf8')}` };
  },
});

const root = new URL('..', import.meta.url);
const walk = await import(new URL('src/lib/walk.ts', root));
const { buildStreets, findRoute } = await import(new URL('src/lib/route.ts', root));
const { markFlags, hideGaps, hideTodos } = await import(new URL('src/lib/flags.ts', root));
const { searchPlaces } = await import(new URL('src/lib/placeSearch.ts', root));
const { pdfBody, pdfHref, spreadPins, mapBox, inBox } = await import(new URL('src/lib/pdf.ts', root));

let checks = 0;
const check = (name, fn) => {
  fn();
  checks++;
  console.log('ok', name);
};

// ---- distance and time ----

check('distance between two points is in metres', () => {
  const metres = walk.distanceMetres({ lat: 25.26, lng: 82.99 }, { lat: 25.261, lng: 82.99 });
  assert.ok(Math.abs(metres - 111.2) < 0.5, `got ${metres}`);
});

check('walking time is whole minutes, and 0 means under a minute', () => {
  assert.equal(walk.walkMinutes(79), 0);
  assert.equal(walk.walkMinutes(80), 1);
  assert.equal(walk.walkMinutes(800), 10);
});

check('distances are rounded for reading', () => {
  assert.deepEqual(walk.roundDistance(1), { value: 10, unit: 'm' });
  assert.deepEqual(walk.roundDistance(243), { value: 240, unit: 'm' });
  assert.deepEqual(walk.roundDistance(996), { value: 1, unit: 'km' });
  assert.deepEqual(walk.roundDistance(1493), { value: 1.5, unit: 'km' });
  assert.deepEqual(walk.roundDistance(683_400), { value: 683, unit: 'km' });
});

check('a "My location" route never puts the reader\'s position in the link', () => {
  const to = { lat: 25.26, lng: 82.99 };
  assert.ok(!walk.mapsRouteUrl(to).includes('origin'));
  assert.ok(walk.mapsRouteUrl(to, { lat: 25.25, lng: 82.98 }).includes('origin=25.25,82.98'));
});

// ---- routes, on made-up streets ----

const street = (kind, ...coordinates) => ({ properties: { kind }, geometry: { coordinates } });
const at = (lng, lat) => ({ lng, lat });

check('a route follows the streets round a corner and says which way to turn', () => {
  const streets = buildStreets({ features: [street('main', [82.99, 25.26], [82.992, 25.26], [82.992, 25.262])] });
  const route = findRoute(streets, at(82.99, 25.2599), at(82.9921, 25.262));
  assert.ok(route);
  assert.deepEqual(route.steps.map((s) => s.turn), ['start', 'left']);
  assert.ok(route.metres > 420 && route.metres < 460, `got ${route.metres}`);
});

check('a longer main road beats a shorter footpath', () => {
  const streets = buildStreets({
    features: [
      street('path', [82.99, 25.26], [82.992, 25.26]),
      street('main', [82.99, 25.26], [82.99, 25.26036], [82.992, 25.26036], [82.992, 25.26]),
    ],
  });
  const route = findRoute(streets, at(82.9899, 25.26), at(82.9921, 25.26));
  assert.ok(route);
  assert.ok(route.path.some(([, lat]) => lat === 25.26036), 'should go along the main road');
});

check('no route is guessed when we should not trust one', () => {
  const straight = buildStreets({ features: [street('main', [82.99, 25.26], [82.992, 25.26])] });
  // Too far from every street.
  assert.equal(findRoute(straight, at(82.99, 25.263), at(82.992, 25.26)), null);
  // Next-door neighbours.
  assert.equal(findRoute(straight, at(82.99, 25.2601), at(82.99005, 25.2601)), null);
  // Two streets that never meet.
  const apart = buildStreets({
    features: [street('main', [82.99, 25.26], [82.991, 25.26]), street('main', [82.995, 25.26], [82.996, 25.26])],
  });
  assert.equal(findRoute(apart, at(82.99, 25.26), at(82.996, 25.26)), null);
});

// ---- map search ----

// The real places, with the group names the map page gives them.
const words = JSON.parse(readFileSync(new URL('src/i18n/en.json', root), 'utf8'));
const { LECTURE_THEATRES } = await import(new URL('src/config/sections.ts', root));
const placeFolder = new URL('src/content/places/en/', root);
const field = (text, name) => text.match(new RegExp(`^${name}: *"?(.*?)"? *$`, 'm'))?.[1] ?? '';
const places = readdirSync(placeFolder).map((file) => {
  const text = readFileSync(new URL(file, placeFolder), 'utf8');
  const slug = file.replace(/\.md$/, '');
  const group = words[`map.group.${LECTURE_THEATRES.includes(slug) ? 'lecture' : field(text, 'category')}`];
  return { slug, title: field(text, 'title'), url: `/places/${slug}/`, group, summary: field(text, 'summary'), events: [] };
});
const today = '2027-01-10';
const find = (input, list = places) => searchPlaces(list, input, today).map((r) => r.place.slug);

check('correct spellings and short names work', () => {
  for (const input of ['LT1', 'lt 1', 'lt-1']) assert.equal(find(input)[0], 'lt-1', input);
  assert.equal(find('SAC')[0], 'student-activity-centre');
  assert.equal(find('TPO')[0], 'training-and-placement-office');
  assert.equal(find('library')[0], 'main-library');
});

check('spelling mistakes still find the place', () => {
  for (const [input, slug] of [
    ['libary', 'main-library'],
    ['libar', 'main-library'],
    ['gimkana', 'gymkhana'],
    ['hydrabad gate', 'hyderabad-gate'],
    ['limdi', 'limbdi-corner'],
    ['rajputna', 'rajputana-ground'],
    ['swatantrata bhawan', 'swatantrata-bhavan'],
    ['mechnical', 'mechanical-department'],
    ['studnt helth', 'student-health-centre'],
  ]) {
    assert.equal(find(input)[0], slug, `${input} -> ${find(input)}`);
  }
});

check('a number is never guessed', () => {
  assert.deepEqual(find('lecture theater 2'), ['lt-2']);
  assert.deepEqual(find('lt4'), []);
  assert.deepEqual(find('g12'), []);
});

check('unrelated words find nothing', () => {
  for (const input of ['temple', 'xyzzy', 'airport']) assert.deepEqual(find(input), [], input);
  assert.ok(!find('hospital').some((slug) => slug.endsWith('hostel')), `hospital -> ${find('hospital')}`);
  assert.deepEqual(find('  '), []);
  assert.deepEqual(find('?!'), []);
});

check('a misspelt upcoming event is found, a finished one is not', () => {
  const withEvent = (end) => [{ ...places[0], events: [{ title: 'Robowars', organiser: 'Robotics Club', end }] }];
  assert.equal(searchPlaces(withEvent('2027-01-12'), 'robowras', today)[0]?.event, 'Robowars');
  assert.deepEqual(searchPlaces(withEvent('2027-01-09'), 'robowras', today), []);
});

// ---- "not finished yet" labels ----

check('unfinished text is labelled, and hidden notes never reach the page', () => {
  const html = markFlags('<!-- secret --><p>Opens at 9 (unconfirmed), room [[ number ]].</p><p>TODO: ask a senior</p>');
  assert.ok(!html.includes('secret'));
  assert.ok(html.includes('class="flag flag-unconfirmed"'));
  assert.ok(html.includes('class="flag flag-gap"') && html.includes('number</span>'));
  assert.ok(html.includes('<p class="flag-todo">TODO'));
});

check('a web address containing (unconfirmed) is left alone', () => {
  const link = '<a href="https://example.test/(unconfirmed)">x</a>';
  assert.equal(markFlags(link), link);
});

check("senior's tips become callouts, from a paragraph or a quote", () => {
  for (const html of ['<p><strong>Tip:</strong> go early.</p>', '<blockquote>\n<p><strong>Senior’s tip:</strong> go early.</p>\n</blockquote>']) {
    const out = markFlags(html);
    assert.ok(out.startsWith('<aside class="tip">') && out.includes('</aside>'), out);
    assert.ok(!out.includes('blockquote') && !out.includes('<strong>'), out);
  }
});

check('a tip is only called a senior\'s when the writer says so', () => {
  assert.ok(markFlags('<p><strong>Tip:</strong> go.</p>').includes('<span class="tip-label">Tip</span>'));
  assert.ok(markFlags('<p><strong>Senior\'s tip:</strong> go.</p>').includes('<span class="tip-label">Senior\'s tip</span>'));
});

check('place pages leave gaps out instead of showing them', () => {
  assert.equal(hideGaps('<p>Open daily [[ hours ]].</p><p>TODO: check</p><p> [[ x ]] </p>'), '<p>Open daily.</p>');
});

check('the live site leaves TODO notes out and says where that empties a section', () => {
  const note = '<p>Not written yet.</p>';
  assert.equal(hideTodos('<h2 id="a">A</h2>\n<p>Text</p>\n<p>TODO: ask,\nthen add</p>'), '<h2 id="a">A</h2>\n<p>Text</p>\n');
  assert.equal(hideTodos('<h2>A</h2>\n<p>TODO: x</p>\n<h2>B</h2>\n<p>TODO: y</p>'), `<h2>A</h2>${note}\n\n<h2>B</h2>${note}\n`);
  // a heading whose content sits under smaller headings isn't empty
  assert.equal(hideTodos('<h2>A</h2>\n<h3>B</h3>\n<p>b</p>'), '<h2>A</h2>\n<h3>B</h3>\n<p>b</p>');
  assert.equal(hideTodos('<h3>B</h3>\n<!-- x -->\n<p>TODO: y</p>\n<h2>C</h2>\n<p>c</p>'), `<h3>B</h3>${note}\n\n\n<h2>C</h2>\n<p>c</p>`);
  assert.ok(hideTodos('<p>Room [[ n ]]</p>').includes('[[ n ]]'));
});

check('the sign-in pages name every domain that may sign in', () => {
  const config = readFileSync(new URL('wrangler.jsonc', root), 'utf8');
  const domains = /"ALLOWED_EMAIL_DOMAINS": "([^"]*)"/.exec(config)[1].split(',').filter(Boolean);
  const text = JSON.parse(readFileSync(new URL('src/i18n/en.json', root), 'utf8'));
  for (const domain of domains) {
    for (const key of ['account.useAccount', 'account.errorDomain']) assert.ok(text[key].includes(`@${domain.trim()}`), `${key} leaves out ${domain}`);
  }
});

// ---- the PDF ----

const pdfLinks = {
  chapters: new Map([['/academics/attendance/', 'attendance']]),
  siteUrl: 'https://example.test',
  pins: new Map([['/places/lt-1/', 4]]),
};

check('PDF links stay inside the PDF where they can, and go to the site where they cannot', () => {
  assert.equal(pdfHref('/academics/attendance/', 'mess', pdfLinks), '#c-attendance');
  assert.equal(pdfHref('/academics/attendance/#the-rule', 'mess', pdfLinks), '#c-attendance--the-rule');
  assert.equal(pdfHref('#fees', 'mess', pdfLinks), '#c-mess--fees');
  assert.equal(pdfHref('/map/', 'mess', pdfLinks), '#campus-map');
  assert.equal(pdfHref('/subjects/cso-101/', 'mess', pdfLinks), 'https://example.test/subjects/cso-101/');
  assert.equal(pdfHref('https://iitbhu.ac.in/x', 'mess', pdfLinks), 'https://iitbhu.ac.in/x');
  assert.equal(pdfHref('mailto:a@b.c', 'mess', pdfLinks), 'mailto:a@b.c');
});

check('PDF pages get their own heading anchors and the map number after a place', () => {
  const html = pdfBody('<h2 id="fees">Fees</h2><p><a href="/places/lt-1/">LT-1</a></p>', 'mess', pdfLinks);
  assert.equal(html, '<h2 id="c-mess--fees">Fees</h2><p><span class="nowrap"><a href="https://example.test/places/lt-1/">LT-1</a><sup class="pin-ref">4</sup></span></p>');
});

check('map pins that would overlap are pushed apart and stay on the map', () => {
  const pins = spreadPins([{ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 52, y: 50 }, { x: 1, y: 1 }], 10, 100, 100);
  for (let i = 0; i < pins.length; i++) {
    assert.ok(pins[i].x >= 5 && pins[i].x <= 95 && pins[i].y >= 5 && pins[i].y <= 95, `pin ${i} left the map`);
    for (let j = i + 1; j < pins.length; j++) assert.ok(Math.hypot(pins[i].x - pins[j].x, pins[i].y - pins[j].y) > 9.9, `pins ${i} and ${j} overlap`);
  }
});

check('a map box holds all its places and has the shape asked for', () => {
  const places = [{ lat: 25.26, lng: 82.98 }, { lat: 25.27, lng: 82.99 }];
  const box = mapBox(places, 50, 1.25);
  assert.ok(places.every((p) => inBox(p, box)));
  const metres = walk.distanceMetres({ lat: box.minLat, lng: box.minLng }, { lat: box.minLat, lng: box.maxLng });
  const tall = walk.distanceMetres({ lat: box.minLat, lng: box.minLng }, { lat: box.maxLat, lng: box.minLng });
  assert.ok(Math.abs(metres / tall - 1.25) < 0.01, `shape is ${metres / tall}`);
});

console.log(`\n${checks} checks passed`);
