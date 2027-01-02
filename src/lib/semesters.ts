/**
 * How far a batch has got, worked out from the date, so the seniors' page can put the courses
 * they have already taken first. Semesters end in late April (even ones) and late November
 * (odd ones). A rough guide only: it changes the order of a list, never what anyone may do.
 */

/** Semesters a batch has finished: 0 to 8. The batch is the year they joined. */
export function semestersDone(batch: number, today = new Date()) {
  const years = today.getUTCFullYear() - batch;
  const month = today.getUTCMonth(); // 0 is January
  const done = month >= 11 ? years * 2 + 1 : month >= 4 ? years * 2 : years * 2 - 1;
  return Math.min(Math.max(done, 0), 8);
}

/** Finished semesters first, the latest at the top; then the others in order. */
export function pastFirst(semesters: number[], done: number) {
  const inOrder = [...semesters].sort((a, b) => a - b);
  return [...inOrder.filter((n) => n <= done).reverse(), ...inOrder.filter((n) => n > done)];
}
