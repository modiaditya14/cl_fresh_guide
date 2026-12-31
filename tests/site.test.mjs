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
const { markFlags, hideGaps } = await import(new URL('src/lib/flags.ts', root));
const { searchPlaces } = await import(new URL('src/lib/placeSearch.ts', root));
const { summarise, courseStatus } = await import(new URL('src/lib/offerings.ts', root));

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

check('place pages leave gaps out instead of showing them', () => {
  assert.equal(hideGaps('<p>Open daily [[ hours ]].</p><p>TODO: check</p><p> [[ x ]] </p>'), '<p>Open daily.</p>');
});

// ---- pick-one lists that change every year ----

const list = (batch, courses, complete = true) => ({ batch, semester: 2, choice: 'humanities', complete, courses });
const logic = { code: 'HS-242', title: 'Formal Logic' };
const gandhi = { code: 'HS-241', title: 'Gandhian Philosophy' };
const language = { title: 'Language and Communication' };
const page = (code, title, otherCodes = []) => ({ code, title, otherCodes });

check('a course missing from the newest full list is removed, with its last batch', () => {
  const offerings = [list(2024, [language]), list(2026, [logic]), list(2025, [logic, language])];
  const { latest, removed } = summarise(offerings, 'humanities');
  assert.equal(latest.batch, 2026);
  assert.deepEqual(removed, [{ course: language, lastBatch: 2025 }]);
  assert.deepEqual(courseStatus(offerings, page('LLG-306', 'Language and Communication')), { state: 'removed', batch: 2026, lastBatch: 2025 });
  assert.deepEqual(courseStatus(offerings, page('HS-242', 'Formal Logic')), { state: 'listed', batch: 2026 });
  assert.equal(courseStatus(offerings, page('MA-101', 'Engineering Mathematics-I')), undefined);
});

check('a half-known newest list never marks a course as removed', () => {
  const offerings = [list(2026, [logic, gandhi]), list(2027, [logic], false)];
  assert.deepEqual(summarise(offerings, 'humanities').removed, []);
  assert.deepEqual(courseStatus(offerings, page('HS-241', 'Gandhian Philosophy')), { state: 'unsure', lastBatch: 2026 });
});

check('a new code is still the same course, and a shared name is not the same page', () => {
  const offerings = [list(2026, [logic]), list(2027, [{ code: 'HLM-242', title: 'Formal Logic' }])];
  assert.deepEqual(summarise(offerings, 'humanities').removed, []);
  assert.deepEqual(courseStatus(offerings, page('HLM-242', 'Formal Logic', ['HS-242'])), { state: 'listed', batch: 2027 });
  assert.equal(courseStatus(offerings, page('HID-999', 'Formal Logic')), undefined);
});

console.log(`\n${checks} checks passed`);
