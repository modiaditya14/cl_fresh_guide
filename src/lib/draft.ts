/**
 * The unfinished entry on /contribute/, saved on the device and to the person's account.
 * The page and the server (worker/drafts.ts) both read this, so they agree on what a draft holds.
 * Not the files (too big) and not the tick box (consent is given each time).
 */

/** Every field kept, with the longest text it can hold. */
export const DRAFT_LIMITS = {
  subject: 80, code: 12, title: 120, covers: 4000, mistakes: 4000, assessed: 4000, help: 4000,
  semester: 10, credits: 10, batch: 10, branch: 60, name: 60, note: 300,
} as const;

export type DraftField = keyof typeof DRAFT_LIMITS;
export type DraftFields = Record<DraftField, string>;
export const DRAFT_FIELDS = Object.keys(DRAFT_LIMITS) as DraftField[];

/** A draft with nothing in any of these isn't worth keeping. */
export const DRAFT_TEXT: DraftField[] = ['code', 'title', 'covers', 'mistakes', 'assessed', 'help'];

/** A draft nobody has touched for this long is deleted. "contribute.privacy" promises it. */
export const DRAFT_KEEP_DAYS = 180;

/** Where the device's own copy is kept (localStorage). */
export const DRAFT_KEY = 'contributeDraft';
