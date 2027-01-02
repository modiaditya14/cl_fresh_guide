/**
 * What the server needs to make the calendar feed (/events.ics) without reading the site's files:
 * the site's name and address, the published event files and the official dates.
 * Read only by worker/index.ts, which adds the events from the database.
 */
import type { APIRoute } from 'astro';
import { getEvents, getAcademicDates, isoDay, eventUrl } from '../lib/content';
import { SITE } from '../config/site';

export const GET: APIRoute = async () => {
  const files = (await getEvents()).filter((e) => e.data.status === 'published');
  const official = await getAcademicDates();
  const base = {
    site: { name: SITE.name, shortName: SITE.shortName, url: SITE.url },
    events: files.map((e) => ({
      uid: e.id, title: e.data.title, date: isoDay(e.data.date), endDate: e.data.endDate && isoDay(e.data.endDate),
      startTime: e.data.startTime, endTime: e.data.endTime, venue: e.data.venue, organiser: e.data.organiser,
      url: eventUrl(e), cancelled: e.data.cancelled,
    })),
    dates: official.map((o) => ({ uid: o.id, title: o.data.title, date: isoDay(o.data.date), endDate: o.data.endDate && isoDay(o.data.endDate), source: o.data.source })),
  };
  return new Response(JSON.stringify(base), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
