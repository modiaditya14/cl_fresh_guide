// Checks for the walking routes, the map search and the "not finished yet" labels. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { runInNewContext } from 'node:vm';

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

// The script at the top of every page (layouts/Base.astro), run here as a browser would run it on
// one page load, with a pretend device. Returns whether it marked the reader as returning.
const headScript = /<script is:inline>([\s\S]*?)<\/script>/.exec(readFileSync(new URL('src/layouts/Base.astro', root), 'utf8'))[1];
const loadPage = (storage, minutes) => {
  const dataset = {};
  runInNewContext(headScript, {
    document: { cookie: '', documentElement: { dataset }, querySelector: () => null },
    location: { hash: '', pathname: '/', search: '' },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)) },
    Date: { now: () => Date.UTC(2027, 0, 1) + minutes * 60_000 },
  });
  return 'returning' in dataset;
};
const walk = await import(new URL('src/lib/walk.ts', root));
const { buildStreets, findRoute } = await import(new URL('src/lib/route.ts', root));
const { markFlags, hideGaps, hideTodos } = await import(new URL('src/lib/flags.ts', root));
const { searchPlaces } = await import(new URL('src/lib/placeSearch.ts', root));
const { parseTimetable, timetableTerm } = await import(new URL('src/lib/timetable.ts', root));
const { summarise, courseStatus } = await import(new URL('src/lib/offerings.ts', root));
const { pdfBody, pdfHref, spreadPins, mapBox, inBox } = await import(new URL('src/lib/pdf.ts', root));

let checks = 0;
const check = (name, fn) => {
  fn();
  checks++;
  console.log('ok', name);
};

// ---- visits ----

check('the home introduction goes from the third visit, not with refreshes or page changes', () => {
  const device = new Map();
  // First visit: several pages, each less than 30 minutes after the one before, well over 30 in all.
  for (const minutes of [0, 0, 1, 20, 45, 70]) assert.equal(loadPage(device, minutes), false, `first visit, ${minutes}`);
  // Second visit.
  for (const minutes of [200, 201, 225]) assert.equal(loadPage(device, minutes), false, `second visit, ${minutes}`);
  // Third, on every page of it, and for good.
  for (const minutes of [400, 401, 100_000]) assert.equal(loadPage(device, minutes), true, `later, ${minutes}`);
});

check('30 minutes away is still the same visit; longer is a new one', () => {
  const device = new Map();
  for (const minutes of [0, 30, 60, 90]) assert.equal(loadPage(device, minutes), false);
  assert.equal(loadPage(device, 121), false); // second
  assert.equal(loadPage(device, 152), true); // third
});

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

const { firstSemesterOver, fresherEnding } = await import(new URL('src/lib/fresher.ts', root));
check('the fresher batch follows the date, and changes each July', () => {
  for (const [date, ending] of [['2026-12-31', '27'], ['2027-07-25', '27'], ['2028-06-30', '27'], ['2028-07-01', '28'], ['2029-01-15', '28'], ['2029-07-01', '29']]) {
    assert.equal(fresherEnding(new Date(date)), ending, date);
  }
});

check('the first semester ends after the November exams', () => {
  for (const [date, over] of [['2026-12-31', false], ['2027-11-30', false], ['2027-12-01', true], ['2028-06-30', true], ['2028-07-01', false], ['2028-12-01', true]]) {
    assert.equal(firstSemesterOver(new Date(date)), over, date);
  }
});

check('the timetable can name its semester, and the site file reads', () => {
  const columns = 'day,start,end,subject,place,note';
  assert.equal(timetableTerm(`term,"CSE, 2nd semester",,,,\n${columns}`), 'CSE, 2nd semester');
  assert.equal(timetableTerm(columns), '');
  assert.equal(parseTimetable(`term,x\n${columns}\nMon,09:00,10:00,A,,`)[0].row, 3);
  assert.equal(parseTimetable(`${columns}\nMon,09:00,10:00,A,,`)[0].row, 2);
  assert.ok(parseTimetable(readFileSync(new URL('src/content/timetable.csv', root), 'utf8')).length > 0);
});

// ---- choosing which events to see ----

const { OFFICIAL, organiserKey, hiddenKeys, saveHiddenKeys, isHidden, groupKey, clubGroup, filterData, ALL_GROUP_KEYS } = await import(new URL('src/lib/eventFilter.ts', root));

check('one club is one choice however its name is spaced, and can never pose as the official dates', () => {
  assert.equal(organiserKey('  Dance   Club '), organiserKey('dance club'));
  assert.notEqual(organiserKey('@official'), OFFICIAL);
});

check('everything shows unless the reader has hidden it, even if storage is damaged or blocked', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.deepEqual([...hiddenKeys()], []);
  saveHiddenKeys(new Set(['dance club']));
  assert.deepEqual([...hiddenKeys()], ['dance club']);
  for (const key of store.keys()) store.set(key, '{not json');
  assert.deepEqual([...hiddenKeys()], []);
  globalThis.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual([...hiddenKeys()], []);
  saveHiddenKeys(new Set(['x']));
  delete globalThis.localStorage;
});

check('hiding a group hides its clubs, "official only" keeps official dates, and open events always show', () => {
  // A listed club has its group; one that isn't listed is in "other".
  assert.equal(clubGroup(' robotics  CLUB'), 'technical');
  assert.equal(clubGroup('Chess Society'), 'other');
  const robo = { org: organiserKey('Chess Society'), group: 'other' };
  assert.equal(isHidden(new Set(), robo), false);
  assert.equal(isHidden(new Set([groupKey('other')]), robo), true);
  assert.equal(isHidden(new Set([groupKey('sports')]), robo), false);
  assert.equal(isHidden(new Set([robo.org]), robo), true);
  assert.equal(isHidden(new Set(ALL_GROUP_KEYS), { org: OFFICIAL }), false);
  assert.equal(isHidden(new Set([OFFICIAL]), { org: OFFICIAL }), true);
  // "Open to all", from an element's dataset ('') or an object (true).
  assert.equal(isHidden(new Set([robo.org, ...ALL_GROUP_KEYS]), { ...robo, open: '' }), false);
  assert.equal(isHidden(new Set([robo.org]), { ...robo, open: true }), false);
  assert.equal(isHidden(new Set([robo.org]), { ...robo, open: false }), true);
  assert.deepEqual(filterData(' Chess  Society', true), { 'data-org': 'chess society', 'data-group': 'other', 'data-open': '' });
  assert.ok(!('data-open' in filterData('Chess Society')));
});

// ---- the reader's branch on the map ----

const { isMine, isOthers } = await import(new URL('src/lib/branch.ts', root));

check("a branch's places come first in search; places for everyone are nobody's and never left out", () => {
  const lab = (slug, branches) => ({ slug, title: `${slug} lab`, url: '', group: 'Labs', summary: '', events: [], branches });
  const labs = [lab('civil', ['CIV']), lab('computer', ['CSE', 'MnC']), lab('common', [])];
  const order = (branch) => searchPlaces(labs, 'lab', today, branch).map((r) => r.place.slug);
  assert.deepEqual(order(''), ['civil', 'common', 'computer']);
  assert.deepEqual(order('CSE'), ['computer', 'civil', 'common']);
  assert.deepEqual(order('MnC')[0], 'computer');
  assert.deepEqual([isMine(['CSE'], 'CSE'), isMine([], 'CSE'), isMine(['CSE'], '')], [true, false, false]);
  assert.deepEqual([isOthers(['CIV'], 'CSE'), isOthers([], 'CSE'), isOthers(['CIV'], ''), isOthers(['CSE'], 'CSE')], [true, false, false, false]);
});

// ---- the clash check ----

const { findClashes, freeStarts, sameVenue } = await import(new URL('src/lib/clash.ts', root));

check('a clash is the same time; the same place makes it a room clash; cancelled events never count', () => {
  const quiz = { title: 'Quiz', date: '2027-02-05', startTime: '18:00', endTime: '20:00', venue: 'LT1' };
  const talk = { title: 'Talk', date: '2027-02-05', startTime: '19:30', venue: 'Swatantrata Bhavan' };
  const late = { title: 'Late', date: '2027-02-05', startTime: '20:00', venue: 'LT1' };
  const gone = { ...quiz, title: 'Gone', cancelled: true };
  const found = findClashes({ title: 'New', date: '2027-02-05', startTime: '18:30', venue: 'lt-1' }, [talk, quiz, late, gone]);
  // No end time: taken as 2 hours, so 18:30 to 20:30 meets all three.
  assert.deepEqual(found.map((c) => [c.kind, c.other.title]), [['room', 'Quiz'], ['room', 'Late'], ['time', 'Talk']]);
  // Ending exactly when another starts is not a clash.
  assert.deepEqual(findClashes({ title: 'Early', date: '2027-02-05', startTime: '16:00', endTime: '18:00', venue: 'LT1' }, [quiz]), []);
  assert.deepEqual(findClashes({ title: 'Other day', date: '2027-02-06', startTime: '18:00', venue: 'LT1' }, [quiz]), []);
});

check('no start time means the whole day; fests over several days clash on every day', () => {
  const fest = { title: 'Fest', date: '2027-02-10', endDate: '2027-02-12', startTime: '10:00', venue: 'Rajputana Ground' };
  assert.deepEqual(findClashes({ title: 'x', date: '2027-02-11', startTime: '18:00', venue: 'LT1' }, [fest]).map((c) => c.kind), ['time']);
  assert.deepEqual(findClashes({ title: 'x', date: '2027-02-11', venue: 'LT1' }, [fest]).map((c) => c.kind), ['day']);
  assert.deepEqual(findClashes({ title: 'x', date: '2027-02-13', startTime: '18:00' }, [fest]), []);
});

check('the same map place is the same venue, whatever it is called', () => {
  assert.ok(sameVenue({ venue: 'SB', place: 'en/swatantrata-bhavan' }, { venue: 'Swatantrata Bhawan', place: 'en/swatantrata-bhavan' }));
  assert.ok(!sameVenue({ venue: 'LT1', place: 'en/lt-1' }, { venue: 'LT1', place: 'en/lt-2' }));
  assert.ok(sameVenue({ venue: 'Swatantrata  Bhavan.' }, { venue: 'swatantrata-bhavan' }));
  assert.ok(!sameVenue({ venue: '' }, { venue: '' }));
});

check('free start times skip whatever is on, and a whole-day event leaves nothing free', () => {
  const quiz = { title: 'Quiz', date: '2027-02-05', startTime: '18:00', endTime: '20:00', venue: 'LT1' };
  assert.deepEqual(freeStarts('2027-02-05', [quiz], { from: '17:00', to: '22:00', step: 60, minutes: 60 }), ['17:00', '20:00', '21:00']);
  assert.deepEqual(freeStarts('2027-02-05', [{ title: 'All day', date: '2027-02-05' }]), []);
  assert.equal(freeStarts('2027-02-06', [quiz]).length, 7);
});

// ---- events from the database ----

const { cleanList, liveEventUrl, fileIdOfPath } = await import(new URL('src/lib/eventList.ts', root));
const { calendarFeed } = await import(new URL('src/lib/ics.ts', root));
const { dayNumbers, weekdays, dayLabel, monthLabel, timeRange } = await import(new URL('src/lib/eventText.ts', root));

check('a list from the server or a phone is checked, and anything odd in it is dropped', () => {
  const good = { id: '12', title: 'Quiz night', date: '2027-02-05', startTime: '18:00', venue: 'LT1', organiser: 'Quiz Club', liveNote: ' Moved to LT2 ', replaces: '2027-01-01-quiz-4' };
  const list = cleanList({ at: 5, replaced: ['2027-01-01-quiz-4', '../x', 7], events: [
    good,
    { ...good, id: 'x1' },
    { ...good, id: '13', date: '2027-02-30' },
    { ...good, id: '14', title: 'a' },
    { ...good, id: '15', place: '../../secret' },
    { ...good, id: '16', replaces: 'Not/A/File', liveNote: 7, openToAll: 'yes' },
    null,
  ] });
  assert.deepEqual(list.events.map((e) => e.id), ['12', '16']);
  assert.equal(list.events[0].liveNote, 'Moved to LT2');
  assert.equal(list.events[0].replaces, '2027-01-01-quiz-4');
  assert.deepEqual([list.events[1].replaces, list.events[1].liveNote, list.events[1].openToAll], [undefined, undefined, undefined]);
  assert.deepEqual(list.replaced, ['2027-01-01-quiz-4']);
  for (const bad of [null, 'x', {}, { events: [], at: 'now' }, { events: 'x', at: 1 }]) assert.equal(cleanList(bad), null);
  assert.equal(liveEventUrl('12'), '/events/live/?id=12');
  assert.equal(fileIdOfPath('src/content/events/2027-01-01-new-year-event-1.md'), '2027-01-01-new-year-event-1');
  assert.equal(fileIdOfPath('src/content/guide/x.md'), '');
});

check('the calendar feed leaves out cancelled events, and no text can break a line or a field', () => {
  const feed = calendarFeed({ name: 'FreshKit', shortName: 'FreshKit', url: 'https://site.test' }, [
    { uid: 'db-1', title: 'Quiz; night, with\nnew line', date: '2027-02-05', startTime: '18:00', venue: 'LT1', organiser: 'Quiz Club', url: '/events/live/?id=1' },
    { uid: 'db-2', title: 'Called off', date: '2027-02-06', startTime: '18:00', venue: 'LT1', organiser: 'Quiz Club', url: '/x', cancelled: true },
  ], [{ uid: 'exams', title: 'Exams', date: '2027-02-28', source: 'https://example.test' }], new Date(Date.UTC(2027, 0, 2)));
  assert.ok(feed.includes('SUMMARY:Quiz\\; night\\, with\\nnew line'));
  assert.ok(feed.includes('DTSTART;TZID=Asia/Kolkata:20270205T180000') && feed.includes('DTEND;TZID=Asia/Kolkata:20270205T190000'));
  assert.ok(feed.includes('URL:https://site.test/events/live/?id=1'));
  assert.ok(!feed.includes('Called off'));
  // The day after 28 February 2027 is 1 March.
  assert.ok(feed.includes('DTEND;VALUE=DATE:20270301'));
  assert.ok(!feed.split('\r\n').some((line) => line.includes('\n')));
});

check('dates and times are written the same on the phone as in the build', () => {
  assert.equal(dayNumbers('2027-02-05', '2027-02-05'), '5');
  assert.equal(dayNumbers('2027-02-27', '2027-03-02'), '27–2 Mar');
  assert.equal(weekdays('2027-02-05', '2027-02-07'), 'Fri–Sun');
  assert.equal(dayLabel('2027-02-05'), 'Fri, 5 Feb');
  assert.equal(monthLabel('2027-02'), 'February 2027');
  assert.equal(timeRange({ startTime: '18:00', endTime: '20:00' }), '18:00–20:00');
});

// ---- things shared to the app from another app ----

const { sharedMessage, takeShared } = await import(new URL('src/lib/shared.ts', root));

check('a shared message is put together without saying anything twice', () => {
  assert.equal(sharedMessage({ text: 'Dance night, 6 pm https://example.test', url: 'https://example.test' }), 'Dance night, 6 pm https://example.test');
  assert.equal(sharedMessage({ title: 'Dance night', text: null, url: ' https://example.test ' }), 'Dance night\nhttps://example.test');
  assert.equal(sharedMessage({}), '');
});

// The service worker, run with a pretend phone: share to it, then read it back as the form does.
const stores = new Map();
globalThis.caches = {
  open: async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return { put: async (key, value) => void store.set(key, value), match: async (key) => store.get(key)?.clone() };
  },
  delete: async (name) => stores.delete(name),
};
const listeners = {};
runInNewContext(readFileSync(new URL('public/sw.js', root), 'utf8'), {
  self: { location: { origin: 'https://example.test' }, addEventListener: (type, fn) => (listeners[type] = fn) },
  caches: globalThis.caches, URL, Response,
});
const share = async (form) => {
  let reply;
  listeners.fetch({ request: new Request('https://example.test/share', { method: 'POST', body: form }), respondWith: (r) => (reply = r) });
  return reply;
};

const form = new FormData();
form.set('text', 'Robowars on Friday');
form.set('poster', new File(['not really a picture'], 'p.png', { type: 'image/png' }));
const reply = await share(form);
const shared = await takeShared();
const again = await takeShared();
await share(form);
const late = await takeShared(Date.now() + 2 * 60 * 60 * 1000);

check('a shared message and poster reach the form once, and are forgotten if left for hours', () => {
  assert.equal(reply.status, 303);
  assert.equal(reply.headers.get('location'), 'https://example.test/events/add/');
  assert.equal(shared.message, 'Robowars on Friday');
  assert.equal(shared.poster.type, 'image/png');
  assert.equal(again, null);
  assert.equal(late, null);
});
delete globalThis.caches;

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

// ---- what an institute email says ----

const { fromEmail } = await import(new URL('src/lib/fromEmail.ts', root));
const now = new Date('2027-01-01');

check('the year comes from every batch email, the branch only from listed codes', () => {
  for (const [email, batch, branch] of [
    ['a.b.cse25@college.test', '2025', 'CSE'], ['A.EEE26+tag@college.test', '2026', 'EEE'], ['a.mat24@college.test', '2024', 'MnC'],
    ['a.zzz25@college.test', '2025', ''], ['a.constructor25@college.test', '2025', ''], ['a25@college.test', '2025', ''],
    ['a.cse2005@college.test', '', ''], ['a.cse99@college.test', '', ''], ['a.cse25x@college.test', '', ''], ['a@college.test', '', ''],
  ]) assert.deepEqual(fromEmail(email, now), { batch, branch }, email);
});

const { semestersDone, pastFirst } = await import(new URL('src/lib/semesters.ts', root));
check('a batch has finished one semester each December and May, and those come first', () => {
  for (const [date, done] of [['2026-08-01', 0], ['2026-12-01', 1], ['2027-01-02', 1], ['2027-05-01', 2], ['2027-12-01', 3], ['2035-01-01', 8]]) {
    assert.equal(semestersDone(2026, new Date(date)), done, date);
  }
  assert.deepEqual(pastFirst([1, 2, 3, 4, 5], 3), [3, 2, 1, 4, 5]);
  assert.deepEqual(pastFirst([2, 1], 0), [1, 2]);
});

const { matchesSubject } = await import(new URL('src/lib/subjectSearch.ts', root));
check('a subject is found by part of its name or by its code, however the code is typed', () => {
  for (const query of ['', 'csc101', 'CSC-101', 'csc 101', 'data struct', 'struct data']) assert.ok(matchesSubject(query, 'CSC-101', 'Data Structures'), query);
  for (const query of ['csc102', 'data mining']) assert.ok(!matchesSubject(query, 'CSC-101', 'Data Structures'), query);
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
