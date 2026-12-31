/**
 * Which batch counts as freshers, worked out from the date, so nobody has to change it each year.
 * A fresher's institute email ends with these two digits before the @, such as name.cse27@…
 * They are freshers for their first semester; after that they can share too, and see both sides.
 */

/** The first batch the site is for: "Freshers Guide '27". Before it arrives, nobody else is a fresher. */
const FIRST_BATCH = 2027;
/** The month (0 is January) from which that year's batch counts: July, just before they arrive. */
const NEW_BATCH_MONTH = 6;

const newestBatch = (date: Date) =>
  Math.max(FIRST_BATCH, date.getUTCMonth() >= NEW_BATCH_MONTH ? date.getUTCFullYear() : date.getUTCFullYear() - 1);

export const fresherEnding = (date = new Date()) => String(newestBatch(date) % 100).padStart(2, '0');

/**
 * From 1 December of the year they join: their end-semester exams are in late November
 * (19 to 30 November in the official 2026-27 calendar).
 */
export const firstSemesterOver = (date = new Date()) => date.getTime() >= Date.UTC(newestBatch(date), 11, 1);
