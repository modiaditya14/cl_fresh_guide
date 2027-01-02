/**
 * The reader's phone side of events from the database (see src/lib/eventList.ts).
 *
 * Each page that lists events is built with a copy of the list as it was then
 * (src/components/LiveEventsData.astro). This file:
 * 1. shows the newest copy it has straight away: the page's own, or the one saved on this phone;
 * 2. asks the server for the current list (Cloudflare keeps that answer for a minute);
 * 3. if it changed, saves it on the phone and shows it.
 * Offline, or if the server doesn't answer, the copy it has stays, and pages can say how old it is.
 *
 * Nothing about the reader is sent: it only asks for the public list.
 */
import { cleanList, type LiveList } from './eventList';

const KEY = 'freshkit-live-events';

/** The copy built into this page, or null. */
export function bakedList(): LiveList | null {
  const el = document.querySelector<HTMLScriptElement>('script[data-live-events]');
  if (!el?.textContent) return null;
  try {
    return cleanList(JSON.parse(el.textContent));
  } catch {
    return null;
  }
}

function savedList(): LiveList | null {
  try {
    return cleanList(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}

function save(list: LiveList) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: the phone just asks again next time.
  }
}

const newest = (a: LiveList | null, b: LiveList | null) => (!a ? b : !b ? a : b.at > a.at ? b : a);
const sameEvents = (a: LiveList, b: LiveList) =>
  JSON.stringify([a.events, a.replaced]) === JSON.stringify([b.events, b.replaced]);

// One request per page, however many parts of it list events.
let asking: Promise<LiveList | null> | undefined;
function askServer() {
  asking ??= (async () => {
    try {
      const reply = await fetch('/api/events/public', { signal: AbortSignal.timeout?.(10_000) });
      if (!reply.ok) return null;
      const list = cleanList(await reply.json());
      if (list) save(list);
      return list;
    } catch {
      return null;
    }
  })();
  return asking;
}

export interface LiveState {
  /** False while showing a copy (the page's or the phone's) and the server hasn't answered. */
  checked: boolean;
  /** The server couldn't be reached: what shows may be old. */
  offline: boolean;
}

/**
 * Runs `apply` with the best list there is now, and again if the server has a newer one.
 * `apply` must be able to run more than once: each time, it replaces what it drew before.
 */
export function withLiveEvents(apply: (list: LiveList, state: LiveState) => void) {
  const start = newest(bakedList(), savedList());
  if (start) apply(start, { checked: false, offline: false });
  askServer().then((fresh) => {
    if (fresh) {
      if (!start || !sameEvents(start, fresh)) apply(fresh, { checked: true, offline: false });
      return;
    }
    if (start) apply(start, { checked: false, offline: true });
  });
}

/**
 * Astro styles each component's own elements through a data-astro-cid-… attribute that the build
 * adds. Elements made by a script don't have it, so they would be unstyled: this copies it from an
 * element the build made (`like`) onto `root` and everything inside it.
 */
export function scopeLike<T extends Element>(root: T, like: Element): T {
  const marks = [...like.attributes].filter((a) => a.name.startsWith('data-astro-cid-')).map((a) => a.name);
  for (const el of [root, ...root.querySelectorAll('*')]) marks.forEach((name) => el.setAttribute(name, ''));
  return root;
}
