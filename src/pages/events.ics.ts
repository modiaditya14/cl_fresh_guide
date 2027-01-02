/**
 * Calendar feed: readers subscribe once and new events appear on their phone automatically.
 * Only published events and official dates are included.
 *
 * The server (worker/index.ts) answers /events.ics itself, adding the events from the database as
 * they are now. This built copy is what it falls back to if it can't: event files, official dates,
 * and the database's events as of this build.
 */
import type { APIRoute } from 'astro';
import { getAllEvents, getAcademicDates, isoDay } from '../lib/content';
import { SITE } from '../config/site';
import { calendarFeed } from '../lib/ics';

export const GET: APIRoute = async () => {
  const events = (await getAllEvents()).filter((e) => !e.draft);
  const official = await getAcademicDates();
  const feed = calendarFeed(
    SITE,
    events.map((e) => ({
      uid: e.live ? `db-${e.id}` : e.id, title: e.title, date: isoDay(e.date), endDate: e.endDate && isoDay(e.endDate),
      startTime: e.startTime, endTime: e.endTime, venue: e.venue, organiser: e.organiser, url: e.url, cancelled: e.cancelled,
    })),
    official.map((o) => ({ uid: o.id, title: o.data.title, date: isoDay(o.data.date), endDate: o.data.endDate && isoDay(o.data.endDate), source: o.data.source })),
  );
  return new Response(feed, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
};
