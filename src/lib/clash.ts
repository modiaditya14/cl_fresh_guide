/**
 * Does a new event clash with others? Used by /events/add/ (for the club sending it) and by
 * /review/ (for the editor), and tested in tests/site.test.mjs.
 *
 * Two kinds of clash:
 * - "room": the same venue (or map place) at the same time. Both can't happen.
 * - "time": another event at the same time somewhere else. Both can happen, but first-years
 *   have to pick one, so the club may want to move.
 * An event with no start time blocks its whole day, so anything that day is a "day" clash.
 *
 * It imports nothing, so the server and the tests can use it too.
 */

export interface Slot {
  title: string;
  /** YYYY-MM-DD */
  date: string;
  endDate?: string;
  /** HH:MM, 24-hour. Without it the event takes the whole day. */
  startTime?: string;
  endTime?: string;
  venue?: string;
  /** A map place, "en/" plus the place's file name. */
  place?: string;
  organiser?: string;
  cancelled?: boolean;
  /** Sent in but not approved yet. */
  waiting?: boolean;
}

export type ClashKind = 'room' | 'time' | 'day';
export interface Clash { kind: ClashKind; other: Slot }

/** How long an event with no end time is taken to last. */
export const ASSUMED_MINUTES = 120;

const DAY_MINUTES = 24 * 60;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Minutes since 1970, start and end, India time not needed: both sides use the same clock. */
function span(slot: Slot): [number, number] | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(slot.date)) return null;
  const first = dayNumber(slot.date) * DAY_MINUTES;
  const lastDay = dayNumber(slot.endDate && slot.endDate > slot.date ? slot.endDate : slot.date) * DAY_MINUTES;
  if (!slot.startTime) return [first, lastDay + DAY_MINUTES];
  const start = first + minutesOf(slot.startTime);
  let end = slot.endTime ? lastDay + minutesOf(slot.endTime) : start + ASSUMED_MINUTES;
  if (slot.endDate && slot.endDate > slot.date && !slot.endTime) end = lastDay + DAY_MINUTES;
  if (end <= start) end = start + ASSUMED_MINUTES;
  return [start, end];
}

/** "Swatantrata Bhavan", "swatantrata  bhavan." and "SWATANTRATA-BHAVAN" are one venue. */
export const sameVenue = (a: Slot, b: Slot) => {
  if (a.place && b.place) return a.place === b.place;
  const plain = (s = '') => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return !!plain(a.venue) && plain(a.venue) === plain(b.venue);
};

/** Every event that clashes with `event`, room clashes first, then by start. Cancelled ones never count. */
export function findClashes(event: Slot, others: Slot[]): Clash[] {
  const mine = span(event);
  if (!mine) return [];
  const found: Clash[] = [];
  for (const other of others) {
    if (other.cancelled || other === event) continue;
    const theirs = span(other);
    if (!theirs || theirs[0] >= mine[1] || mine[0] >= theirs[1]) continue;
    const kind: ClashKind = !event.startTime || !other.startTime ? 'day' : sameVenue(event, other) ? 'room' : 'time';
    found.push({ kind, other });
  }
  const order: Record<ClashKind, number> = { room: 0, time: 1, day: 2 };
  return found.sort((a, b) => order[a.kind] - order[b.kind] || (span(a.other)![0] - span(b.other)![0]));
}

/**
 * Start times on `date` when nothing else is on, for an event of `minutes` length.
 * Looks between `from` and `to` (HH:MM), every `step` minutes. Events with no start time
 * block the whole day, so on such a day nothing is free.
 */
export function freeStarts(date: string, others: Slot[], { from = '17:00', to = '22:00', step = 30, minutes = ASSUMED_MINUTES } = {}): string[] {
  const free: string[] = [];
  for (let at = minutesOf(from); at + minutes <= minutesOf(to); at += step) {
    const time = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
    const endAt = at + minutes;
    const endTime = endAt >= DAY_MINUTES ? undefined : `${String(Math.floor(endAt / 60)).padStart(2, '0')}:${String(endAt % 60).padStart(2, '0')}`;
    if (!findClashes({ title: '', date, startTime: time, endTime }, others).length) free.push(time);
  }
  return free;
}
