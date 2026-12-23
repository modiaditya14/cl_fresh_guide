/**
 * What "this week" means across the site: today plus the next 7 days, in India time.
 *
 * This runs in the reader's browser (not at build time), so "this week" stays
 * correct without rebuilding the site every day. Used by the "This week" block
 * and by the map popups.
 *
 * Dates are compared as "yyyy-mm-dd" text, which sorts the same way as the dates.
 */
export function weekWindow(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  const weekEnd = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10);
  return { today, weekEnd };
}

type Window = ReturnType<typeof weekWindow>;

/** Does an event running from `start` to `end` overlap this week? */
export const isThisWeek = (start: string, end: string, w: Window) => start <= w.weekEnd && end >= w.today;

/** Is the event on today (or, for multi-day events, running today)? */
export const isToday = (start: string, end: string, w: Window) => start <= w.today && end >= w.today;

/** The day and time in India right now, e.g. { day: 'mon', time: '09:05' }. Used by the class timetable. */
export function indiaNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { day: get('weekday').toLowerCase(), time: `${get('hour')}:${get('minute')}` };
}
