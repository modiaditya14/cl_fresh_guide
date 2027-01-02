/**
 * Which events a reader has chosen not to see.
 *
 * Everything shows by default. We save only what was switched OFF, so a club that
 * appears for the first time is shown without the reader doing anything.
 * The choice stays in this browser (localStorage) and is never sent anywhere.
 */
import { CLUBS, CLUB_GROUPS, type ClubGroup } from '../config/clubs';

const KEY = 'freshkit-hidden-events';

/** The official academic dates are one choice, next to the clubs. A club name can't contain "@". */
export const OFFICIAL = '@official';

/** The same club written "Dance Club" and "dance  club " is one choice. */
export const organiserKey = (name: string) => name.replace(/@/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * A whole group of clubs, such as "@group:sports". Hiding a group also hides clubs in it that
 * appear later. Like OFFICIAL, it starts with "@", so it can't be a club's name.
 */
export const groupKey = (group: string) => `@group:${group}`;
export const ALL_GROUP_KEYS = CLUB_GROUPS.map(groupKey);

/** The group a club is listed under in src/config/clubs.ts, or "other". */
export function clubGroup(organiser: string): ClubGroup {
  const key = organiserKey(organiser);
  return CLUBS.find((c) => organiserKey(c.name) === key)?.group ?? 'other';
}

/**
 * The data- attributes each event in a list needs, so the reader's choice can hide it:
 * `<li {...filterData(e.data.organiser, e.data.openToAll)}>`. Use `officialData` for official dates.
 */
export const filterData = (organiser: string, openToAll = false) => ({
  'data-org': organiserKey(organiser),
  'data-group': clubGroup(organiser),
  ...(openToAll && { 'data-open': '' }),
});
export const officialData = { 'data-org': OFFICIAL };

/**
 * Whether the reader's choice hides one event. Takes an element's `dataset`, or an object with the
 * same names. An event its club marked "open to all" is never hidden.
 */
export function isHidden(hidden: Set<string>, item: { org?: string; group?: string; open?: string | boolean }) {
  if (item.open !== undefined && item.open !== false) return false;
  if (!item.org) return false;
  if (hidden.has(item.org)) return true;
  return item.org !== OFFICIAL && !!item.group && hidden.has(groupKey(item.group));
}

export function hiddenKeys(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((k) => typeof k === 'string') : []);
  } catch {
    // Storage blocked or damaged: show everything.
    return new Set();
  }
}

export function saveHiddenKeys(hidden: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...hidden]));
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
}

/**
 * Runs `apply` now, and again if the choice changes while this page stays around:
 * going "back" to it, or a change made in another tab.
 */
export function withHiddenKeys(apply: (hidden: Set<string>) => void) {
  apply(hiddenKeys());
  addEventListener('pageshow', (e) => { if (e.persisted) apply(hiddenKeys()); });
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) apply(hiddenKeys()); });
}
