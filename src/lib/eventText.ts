/**
 * Dates and times of events written the same way on the server and on the reader's phone, so a
 * list drawn by the phone (src/lib/liveEvents.ts) looks like the one the build made.
 */
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const show = (iso: string, opts: Intl.DateTimeFormatOptions) => at(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts });

/** "Fri, 5 Feb" */
export const dayLabel = (iso: string) => show(iso, { weekday: 'short', day: 'numeric', month: 'short' });
/** "5 Feb" */
export const shortDate = (iso: string) => show(iso, { day: 'numeric', month: 'short' });
/** "Friday, 5 February 2027" */
export const longDate = (iso: string) => show(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** "Friday, 5 February" */
export const longDateNoYear = (iso: string) => show(iso, { weekday: 'long', day: 'numeric', month: 'long' });
/** "18:00–20:00", or "18:00" */
export const timeRange = (e: { startTime: string; endTime?: string }) => (e.endTime ? `${e.startTime}–${e.endTime}` : e.startTime);
/** The big number(s) in a calendar's date column: "23", or "15–17" for a range. */
export const dayNumbers = (start: string, end: string) => {
  if (end === start) return show(start, { day: 'numeric' });
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${show(start, { day: 'numeric' })}–${show(end, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })}`;
};
/** The small line under it: "Wed", or "Fri–Sun". */
export const weekdays = (start: string, end: string) =>
  end === start ? show(start, { weekday: 'short' }) : `${show(start, { weekday: 'short' })}–${show(end, { weekday: 'short' })}`;
/** "January 2027", from "2027-01". */
export const monthLabel = (key: string) => at(`${key}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
