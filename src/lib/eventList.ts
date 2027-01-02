/**
 * Events that live in the database (approved on /review/), as the server sends them to pages.
 *
 * In plain words: an approved event is no longer saved as a file. The server answers
 * /api/events/public with every approved event, the site's build puts a copy of that answer in
 * each page that lists events, and a small script on the reader's phone asks again for a newer
 * list (src/lib/liveEvents.ts). Event files in src/content/events/ still work, and show next to these.
 *
 * It imports nothing from Astro, so the server and the tests use it too.
 */
import { checkEvent, type EventFields } from './eventFile.ts';

export interface PublicEvent extends EventFields {
  /** The database number, as text. Stays the same when the event is edited or changed. */
  id: string;
  /** A short line shown on the event, like "Moved to LT2". */
  liveNote?: string;
  /** The event file this one replaced (a change sent after it was published as a file). */
  replaces?: string;
}

export interface LiveList {
  events: PublicEvent[];
  /**
   * Event files (by file name, like "2027-01-01-new-year-event-1") that a database event has
   * replaced. Pages leave those files out, so a changed event isn't shown twice.
   */
  replaced: string[];
  /** When the server made this list, in seconds since 1970. */
  at: number;
}

/** The address of a database event's own page. One page shows them all. */
export const liveEventUrl = (id: string) => `/events/live/?id=${encodeURIComponent(id)}`;

const LIVE_NOTE_MAX = 140;
/** An event file's name, as the build gives it. */
const FILE_ID = /^[a-z0-9-]{1,120}$/;

/**
 * Checks a list from the server (or from a phone's saved copy) before anything uses it. Whatever
 * doesn't follow the same rules as an approved event is dropped, so a damaged copy can't break a page.
 */
export function cleanList(raw: unknown): LiveList | null {
  if (!raw || typeof raw !== 'object') return null;
  const { events, replaced, at } = raw as Record<string, unknown>;
  if (!Array.isArray(events) || typeof at !== 'number' || !Number.isFinite(at)) return null;
  const clean: PublicEvent[] = [];
  for (const item of events.slice(0, 1000)) {
    if (!item || typeof item !== 'object') continue;
    const id = String((item as { id?: unknown }).id ?? '');
    if (!/^\d{1,9}$/.test(id)) continue;
    const checked = checkEvent(item);
    if ('field' in checked) continue;
    const { liveNote: note, replaces } = item as { liveNote?: unknown; replaces?: unknown };
    clean.push({
      ...checked.event,
      id,
      ...(typeof note === 'string' && note.trim() && { liveNote: note.trim().slice(0, LIVE_NOTE_MAX) }),
      ...(typeof replaces === 'string' && FILE_ID.test(replaces) && { replaces }),
    });
  }
  const files = Array.isArray(replaced) ? replaced.filter((f): f is string => typeof f === 'string' && FILE_ID.test(f)) : [];
  return { events: clean, replaced: files, at };
}

/** The file name of an event file, from the path the server saved ("src/content/events/x.md" is "x"). */
export const fileIdOfPath = (path: string) => /^src\/content\/events\/([a-z0-9-]{1,120})\.md$/.exec(path)?.[1] ?? '';
