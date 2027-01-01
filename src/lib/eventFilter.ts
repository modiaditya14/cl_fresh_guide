/**
 * Which events a reader has chosen not to see.
 *
 * Everything shows by default. We save only what was switched OFF, so a club that
 * appears for the first time is shown without the reader doing anything.
 * The choice stays in this browser (localStorage) and is never sent anywhere.
 */
const KEY = 'freshkit-hidden-events';

/** The official academic dates are one choice, next to the clubs. A club name can't contain "@". */
export const OFFICIAL = '@official';

/** The same club written "Dance Club" and "dance  club " is one choice. */
export const organiserKey = (name: string) => name.replace(/@/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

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
