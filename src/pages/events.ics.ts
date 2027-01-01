/**
 * Calendar feed: readers subscribe once and new events appear on their
 * phone automatically. Only published events and official dates are included.
 */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../config/site';

const esc = (s: string) => s.replace(/[\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
const nextDay = (d: Date) => day(new Date(d.getTime() + 86_400_000));
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

export const GET: APIRoute = async () => {
  const events = await getCollection('events', (e) => e.data.status === 'published' && !e.data.cancelled);
  const official = await getCollection('academicDates');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${SITE.shortName}//Calendar//EN`, 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(SITE.name)}`, 'X-WR-TIMEZONE:Asia/Kolkata',
    // Asks the calendar app to look again every hour. Some ignore it, Google Calendar's schedule included.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
  ];
  for (const e of events) {
    const d = e.data;
    const date = day(d.date);
    const [sh, sm] = d.startTime.split(':');
    const end = d.endTime ?? `${String(Math.min(23, Number(sh) + 1)).padStart(2, '0')}:${sm}`;
    lines.push(
      'BEGIN:VEVENT', `UID:${e.id}@${new URL(SITE.url).host}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${date}T${d.startTime.replace(':', '')}00`,
      `DTEND;TZID=Asia/Kolkata:${day(d.endDate ?? d.date)}T${end.replace(':', '')}00`,
      `SUMMARY:${esc(d.title)}`, `LOCATION:${esc(d.venue)}`,
      `DESCRIPTION:${esc(`Organised by ${d.organiser}`)}`, `URL:${SITE.url}/events/${e.id}/`, 'END:VEVENT',
    );
  }
  for (const o of official) {
    lines.push(
      'BEGIN:VEVENT', `UID:official-${o.id}@${new URL(SITE.url).host}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(o.data.date)}`, `DTEND;VALUE=DATE:${nextDay(o.data.endDate ?? o.data.date)}`,
      `SUMMARY:${esc(o.data.title)}`, `URL:${o.data.source}`, 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
};
