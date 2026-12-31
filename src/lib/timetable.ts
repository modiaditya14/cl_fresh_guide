/**
 * Reads the batch's class timetable: src/content/timetable.csv, one row per class.
 * The CR makes it in a spreadsheet, so this accepts the usual ways people type days and times.
 * Anything it can't understand stops the build, with the row number, so a mistake never reaches the live site.
 */
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const COLUMNS = ['day', 'start', 'end', 'subject', 'place', 'note'] as const;
type Row = Record<(typeof COLUMNS)[number], string>;

/** Splits CSV text into rows of cells. Cells in "quotes" may contain commas. */
function cells(text: string): string[][] {
  return text.replace(/^﻿/, '').split(/\r\n|\n|\r/).map((line) => {
    const row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' && quoted && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = !quoted;
      else if (c === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
      else cell += c;
    }
    return [...row, cell.trim()];
  });
}

/** "9:00", "09:00:00", "2 pm" and "2:30 PM" all become 24-hour "hh:mm". */
function readTime(text: string): string | null {
  const m = text.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?m?\.?$/i);
  if (!m || (!m[2] && !m[3])) return null;
  let hour = Number(m[1]);
  const half = m[3]?.toLowerCase();
  if (half && (hour < 1 || hour > 12)) return null;
  if (half) hour = (hour % 12) + (half === 'p' ? 12 : 0);
  if (hour > 23 || Number(m[2] ?? 0) > 59) return null;
  return `${String(hour).padStart(2, '0')}:${m[2] ?? '00'}`;
}

/** So that "LT 1", "lt-1" and "LT1" all mean the same place. */
export const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** An optional first row, `term,2nd semester 2026-27`, says which semester the file is for. */
export function timetableTerm(text: string): string {
  const [first] = cells(text);
  return first[0].toLowerCase() === 'term' ? (first[1] ?? '') : '';
}

export function parseTimetable(text: string) {
  const all = cells(text);
  const skip = all[0][0].toLowerCase() === 'term' ? 1 : 0;
  const [header, ...rows] = all.slice(skip);
  const at = COLUMNS.map((name) => header.findIndex((h) => h.toLowerCase() === name));
  const missing = COLUMNS.slice(0, 5).filter((_, i) => at[i] === -1);
  if (missing.length) throw new Error(`timetable.csv: the first row must name the columns. Missing: ${missing.join(', ')}.`);

  return rows.flatMap((cellsInRow, i) => {
    const line = i + 2 + skip; // the row as a spreadsheet numbers it
    if (cellsInRow.every((c) => !c)) return []; // blank row
    const row = Object.fromEntries(COLUMNS.map((name, c) => [name, cellsInRow[at[c]] ?? ''])) as Row;
    const problem = (message: string) => new Error(`timetable.csv, row ${line}: ${message}`);

    const day = DAYS.find((d) => row.day.toLowerCase().startsWith(d));
    const start = readTime(row.start);
    const end = readTime(row.end);
    if (!day) throw problem(`"${row.day}" isn't a day. Use Mon, Tue, Wed, Thu, Fri, Sat or Sun.`);
    if (!start || !end) throw problem(`can't read the time "${start ? row.end : row.start}". Use 24-hour times like 09:00 or 14:30.`);
    if (end <= start) throw problem(`the class ends (${end}) before it starts (${start}). Afternoon times need 24-hour form, like 14:00.`);
    if (!row.subject) throw problem('the subject is empty.');
    return [{ row: line, day, start, end, subject: row.subject, place: row.place, note: row.note }];
  });
}
