/**
 * Helpers for reading content. Pages should go through these rather than
 * calling getCollection() directly, so the draft filter is never forgotten.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { IS_PREVIEW, SITE } from '../config/site';
import { TIMELINE_IDS } from '../config/sections';
import { DAYS, parseTimetable, plain, timetableTerm } from './timetable';
import timetableCsv from '../content/timetable.csv?raw';
import offeringsYaml from '../content/offerings.yaml?raw';
import type { Offering } from './offerings';

export type Status = 'draft' | 'in-review' | 'published';

/** Preview, dev, or SITE.showDrafts: everything (except guide pages marked `hidden`). Otherwise published only. */
export const isVisible = (status: Status) => IS_PREVIEW || SITE.showDrafts || status === 'published';

/** "en/academics/grading" → { lang: "en", slug: "grading" } */
export function splitId(id: string) {
  const parts = id.split('/');
  const lang = parts.length > 1 ? parts[0] : 'en';
  return { lang, slug: parts[parts.length - 1] };
}

export const byOrderThenTitle = <T extends { data: { order?: number; title: string } }>(a: T, b: T) =>
  (a.data.order ?? 100) - (b.data.order ?? 100) || a.data.title.localeCompare(b.data.title);

export async function getGuidePages(lang = 'en') {
  const all = await getCollection('guide', (e) => !e.data.hidden && isVisible(e.data.status) && splitId(e.id).lang === lang);
  return all.sort(byOrderThenTitle);
}

/**
 * The page before and after this one, in the same order as the homepage timeline
 * (first week, first month, rest of the year). Used for "Previous / Next" links.
 */
export async function getPrevNext(page: CollectionEntry<'guide'>) {
  const rank = (p: CollectionEntry<'guide'>) => TIMELINE_IDS.indexOf(p.data.timeline);
  const ordered = [...(await getGuidePages())].sort((a, b) => rank(a) - rank(b) || byOrderThenTitle(a, b));
  const i = ordered.findIndex((p) => p.id === page.id);
  const link = (p?: CollectionEntry<'guide'>) => (p ? { title: p.data.title, href: guideUrl(p) } : undefined);
  return { prev: i > 0 ? link(ordered[i - 1]) : undefined, next: i >= 0 ? link(ordered[i + 1]) : undefined };
}

export async function getSubjects(lang = 'en') {
  const all = await getCollection('subjects', (e) => isVisible(e.data.status) && splitId(e.id).lang === lang);
  return all.sort((a, b) => a.data.semester - b.data.semester || a.data.code.localeCompare(b.data.code));
}

/** The pick-one lists. Stops the build if the file is broken, rather than quietly showing fewer courses. */
export async function getOfferings(): Promise<Offering[]> {
  const all = (await getCollection('offerings')).map((e) => e.data);
  // A collection only logs a YAML mistake or a repeated id and carries on, so count the blocks ourselves.
  const written = offeringsYaml.match(/^- id:/gm)?.length ?? 0;
  if (all.length !== written || written === 0) {
    throw new Error(`offerings.yaml: found ${written} blocks but could read ${all.length}. Check for a YAML mistake or two blocks with the same id. Every block starts with "- id:".`);
  }
  const seen = new Set<string>();
  for (const o of all) {
    const key = `${o.batch} ${o.choice}`;
    if (seen.has(key)) throw new Error(`offerings.yaml: there are two ${o.choice} lists for the ${o.batch} batch.`);
    seen.add(key);
  }
  return all;
}

/** Approved experiences for one subject, newest batch first. */
export async function getExperiences(subjectId: string) {
  const all = await getCollection('experiences');
  const known = new Set((await getCollection('subjects')).map((s) => s.id));
  for (const e of all) {
    // Stop the build on a typo, or the entry would silently never appear.
    if (!known.has(e.data.subject.id)) throw new Error(`experiences/${e.id}: there is no subject "${e.data.subject.id}".`);
  }
  return all
    .filter((e) => e.data.approved && e.data.subject.id === subjectId)
    .sort((a, b) => b.data.batch - a.data.batch || a.id.localeCompare(b.id));
}

export async function getPlaces(lang = 'en') {
  const all = await getCollection('places', (e) => isVisible(e.data.status) && splitId(e.id).lang === lang);
  return all.sort((a, b) => a.data.title.localeCompare(b.data.title));
}

export async function getEvents() {
  const all = await getCollection('events', (e) => isVisible(e.data.status));
  return all.sort((a, b) => a.data.date.getTime() - b.data.date.getTime() || a.data.startTime.localeCompare(b.data.startTime));
}

export async function getAcademicDates() {
  const all = await getCollection('academicDates');
  return all.sort((a, b) => a.data.date.getTime() - b.data.date.getTime());
}

/** The semester named in the timetable file, or '' if it names none. */
export const getTimetableTerm = () => timetableTerm(timetableCsv);

/**
 * The class timetable, day by day, from src/content/timetable.csv. Monday to Friday always; weekends only if they have classes.
 * Each class's place is matched to a place on the map by its file name or title ("LT1", "lt-1" and "LT 1" all work).
 */
export async function getTimetable() {
  // Read here rather than as a content collection: a collection only logs a broken file and carries on,
  // but a mistake in the timetable should stop the build.
  const classes = parseTimetable(timetableCsv);
  const allPlaces = await getCollection('places', (e) => splitId(e.id).lang === 'en');
  const findPlace = (name: string, row: number) => {
    if (!name) return undefined;
    const found = allPlaces.find((p) => [splitId(p.id).slug, p.data.title].some((n) => plain(n) === plain(name)));
    if (!found) {
      const known = allPlaces.map((p) => splitId(p.id).slug).sort().join(', ');
      throw new Error(`timetable.csv, row ${row}: "${name}" isn't a place on the map. Leave the place empty and put the room in the note, or use one of: ${known}.`);
    }
    return isVisible(found.data.status) ? { slug: splitId(found.id).slug, title: found.data.title, url: placeUrl(found) } : undefined;
  };
  return DAYS.map((day) => ({
    day,
    classes: classes
      .filter((c) => c.day === day)
      .sort((a, b) => a.start.localeCompare(b.start))
      // placeText: what the CR typed, shown if that place's page isn't public yet.
      .map((c) => ({ ...c, placeText: c.place, place: findPlace(c.place, c.row) })),
  })).filter(({ day, classes }) => classes.length > 0 || !['sat', 'sun'].includes(day));
}

/** False for placeholder text ("TODO: ..." or "[[ ... ]]"), so a page can leave it out. */
export const isWritten = (text?: string) => !!text && !/^\s*(TODO\b|\[\[)/.test(text);

export const guideUrl = (e: CollectionEntry<'guide'>) => `/${e.data.section}/${splitId(e.id).slug}/`;
export const subjectUrl = (e: CollectionEntry<'subjects'>) => `/subjects/${splitId(e.id).slug}/`;
export const placeUrl = (e: CollectionEntry<'places'>) => `/places/${splitId(e.id).slug}/`;
export const eventUrl = (e: CollectionEntry<'events'>) => `/events/${e.id}/`;

export function daysSince(d: Date, now = new Date()) {
  return Math.floor((now.getTime() - d.getTime()) / 86_400_000);
}
export const isStale = (d: Date) => daysSince(d) > SITE.staleAfterDays;

/** Dates are written in IST and shown the same way regardless of server timezone. */
const TZ = 'Asia/Kolkata';
export const formatDate = (d: Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d.toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts });
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export { TZ };
