/**
 * The rules for an event, and the Markdown file an approved one becomes.
 * Used by the server (worker/events.ts) and the tests, so it must not import anything from Astro.
 *
 * checkEvent has to be at least as strict as the "events" schema in src/content.config.ts:
 * a file that breaks the schema would stop the whole site from building.
 */
export interface EventFields {
  title: string;
  /** YYYY-MM-DD */
  date: string;
  endDate?: string;
  /** HH:MM, 24-hour */
  startTime: string;
  endTime?: string;
  venue: string;
  /** A map place: "en/" plus the place's file name. */
  place?: string;
  organiser: string;
  /** Shown to every reader, whatever clubs they chose to hide. */
  openToAll?: boolean;
  cancelled?: boolean;
}

/** A real day written as YYYY-MM-DD: 2027-02-30 is refused. */
export const isDay = (text: string) => {
  const time = /^20\d\d-\d\d-\d\d$/.test(text) ? Date.parse(text) : NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
};
export const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

/** One line of text: no control or direction-changing characters, no runs of spaces. */
const line = (value: unknown) =>
  typeof value === 'string'
    ? value.replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';

/** Returns the tidied event, or the name of the field that's wrong. */
export function checkEvent(raw: any): { event: EventFields } | { field: string } {
  const title = line(raw?.title);
  if (title.length < 3 || title.length > 100) return { field: 'title' };
  const venue = line(raw.venue);
  if (venue.length < 2 || venue.length > 80) return { field: 'venue' };
  const organiser = line(raw.organiser);
  if (organiser.length < 2 || organiser.length > 80) return { field: 'organiser' };

  const date = line(raw.date);
  if (!isDay(date)) return { field: 'date' };
  const endDate = line(raw.endDate);
  if (endDate && (!isDay(endDate) || endDate < date)) return { field: 'endDate' };
  const startTime = line(raw.startTime);
  if (!isTime(startTime)) return { field: 'startTime' };
  const endTime = line(raw.endTime);
  // On a one-day event the end must not be before the start.
  if (endTime && (!isTime(endTime) || ((!endDate || endDate === date) && endTime < startTime))) return { field: 'endTime' };
  const place = line(raw.place);
  if (place && !/^en\/[a-z0-9-]+$/.test(place)) return { field: 'place' };

  return {
    event: {
      title,
      date,
      ...(endDate && endDate !== date && { endDate }),
      startTime,
      ...(endTime && { endTime }),
      venue,
      ...(place && { place }),
      organiser,
      ...(raw.openToAll === true && { openToAll: true }),
      ...(raw.cancelled === true && { cancelled: true }),
    },
  };
}

/** e.g. src/content/events/2027-01-15-robotics-meet-7.md. The number keeps two events apart. */
export function eventPath(event: EventFields, id: number) {
  const name = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  return `src/content/events/${event.date}-${name || 'event'}-${id}.md`;
}

/** The whole file. A JSON string is also a valid YAML string, so quotes or colons can't break it. */
export function eventMarkdown(event: EventFields) {
  const order = ['title', 'date', 'endDate', 'startTime', 'endTime', 'venue', 'place', 'organiser'] as const;
  return [
    '---',
    ...order.filter((key) => event[key]).map((key) => `${key}: ${JSON.stringify(event[key])}`),
    // Published, because the editor's approval is the check.
    'status: published',
    ...(event.openToAll ? ['openToAll: true'] : []),
    ...(event.cancelled ? ['cancelled: true'] : []),
    '---',
    '',
  ].join('\n');
}
