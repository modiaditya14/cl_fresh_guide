/**
 * The calendar feed (/events.ics) that readers add to their phone's calendar.
 *
 * Built twice from the same code: as a file when the site is built (src/pages/events.ics.ts,
 * event files and official dates only), and by the server on every request
 * (worker/index.ts), which adds the events from the database. If the server can't, the built file is served.
 *
 * It imports nothing from Astro, so the server and the tests use it too.
 */
export interface FeedEvent {
  /** Unique and lasting: the file name, or "db-" and the database number. */
  uid: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  endDate?: string;
  startTime: string;
  endTime?: string;
  venue: string;
  organiser: string;
  url: string;
  cancelled?: boolean;
}
export interface FeedDate { uid: string; title: string; date: string; endDate?: string; source: string }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, '\\n');
const day = (iso: string) => iso.replace(/-/g, '');
const nextDay = (iso: string) => day(new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10));

export function calendarFeed(site: { name: string; shortName: string; url: string }, events: FeedEvent[], dates: FeedDate[], made = new Date()) {
  const host = new URL(site.url).host;
  const stamp = made.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${site.shortName}//Calendar//EN`, 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(site.name)}`, 'X-WR-TIMEZONE:Asia/Kolkata',
    // Asks the calendar app to look again every hour. Some ignore it, Google Calendar's schedule included.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
  ];
  for (const e of events) {
    if (e.cancelled) continue;
    const [sh, sm] = e.startTime.split(':');
    const end = e.endTime ?? `${String(Math.min(23, Number(sh) + 1)).padStart(2, '0')}:${sm}`;
    lines.push(
      'BEGIN:VEVENT', `UID:${e.uid}@${host}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${day(e.date)}T${e.startTime.replace(':', '')}00`,
      `DTEND;TZID=Asia/Kolkata:${day(e.endDate ?? e.date)}T${end.replace(':', '')}00`,
      `SUMMARY:${esc(e.title)}`, `LOCATION:${esc(e.venue)}`,
      `DESCRIPTION:${esc(`Organised by ${e.organiser}`)}`, `URL:${site.url}${e.url}`, 'END:VEVENT',
    );
  }
  for (const o of dates) {
    lines.push(
      'BEGIN:VEVENT', `UID:official-${o.uid}@${host}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(o.date)}`, `DTEND;VALUE=DATE:${nextDay(o.endDate ?? o.date)}`,
      `SUMMARY:${esc(o.title)}`, `URL:${o.source}`, 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
