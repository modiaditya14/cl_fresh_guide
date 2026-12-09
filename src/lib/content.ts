/**
 * Helpers for reading content. Pages should go through these rather than
 * calling getCollection() directly, so the draft filter is never forgotten.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { IS_PREVIEW, SITE } from '../config/site';
import { TIMELINE_IDS } from '../config/sections';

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
