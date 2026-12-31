/**
 * Courses you pick from a list (Creative Practices, the humanities elective). The list
 * changes from year to year, so it is kept apart from the course pages: one block per
 * batch in src/content/offerings.yaml. A page stays for good; the lists say who was
 * offered what.
 */
export const CHOICES = ['creative-practices', 'humanities'] as const;
export type Choice = (typeof CHOICES)[number];

export interface ListedCourse {
  /** Left out if nobody remembers it. */
  code?: string;
  title: string;
  credits?: number;
  ltp?: string;
}

export interface Offering {
  /** The year that batch joined. */
  batch: number;
  semester: number;
  choice: Choice;
  /** false: we only know part of the list, so nothing counts as removed from it. */
  complete: boolean;
  courses: ListedCourse[];
}

/** What a subject page knows about itself. */
export interface CoursePage {
  code: string;
  otherCodes: string[];
  title: string;
}

const plainTitle = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Two entries in different years' lists: the same code, or the same name if the code changed. */
export const sameCourse = (a: ListedCourse, b: ListedCourse) =>
  (!!a.code && a.code === b.code) || plainTitle(a.title) === plainTitle(b.title);

/**
 * Is this list entry the course on that page? By code, so that two courses that happen to
 * share a name stay apart. By name only when the list has no code for it.
 */
export const isPageFor = (course: ListedCourse, page: CoursePage) =>
  course.code ? [page.code, ...page.otherCodes].includes(course.code) : plainTitle(course.title) === plainTitle(page.title);

const newestFirst = (offerings: Offering[], choice: Choice) =>
  offerings.filter((o) => o.choice === choice).sort((a, b) => b.batch - a.batch);

/**
 * The newest list for one choice, plus the courses that were on an earlier list and are
 * gone from it (each with the last batch that was offered it). Undefined if there's no list.
 */
export function summarise(offerings: Offering[], choice: Choice) {
  const [latest, ...older] = newestFirst(offerings, choice);
  if (!latest) return undefined;
  const removed: { course: ListedCourse; lastBatch: number }[] = [];
  if (latest.complete) {
    for (const list of older) {
      for (const course of list.courses) {
        const known = [...latest.courses, ...removed.map((r) => r.course)].some((c) => sameCourse(c, course));
        if (!known) removed.push({ course, lastBatch: list.batch });
      }
    }
  }
  return { latest, removed };
}

export type CourseStatus =
  | { state: 'listed'; batch: number }
  | { state: 'removed'; batch: number; lastBatch: number }
  /** Not on the newest list, but that list is only partly known, so we can't say it's gone. */
  | { state: 'unsure'; lastBatch: number };

/** For a subject page. Undefined if the course has never been on a pick-one list. */
export function courseStatus(offerings: Offering[], page: CoursePage): CourseStatus | undefined {
  const onList = (o: Offering) => o.courses.some((c) => isPageFor(c, page));
  const last = offerings.filter(onList).sort((a, b) => b.batch - a.batch)[0];
  if (!last) return undefined;
  const latest = newestFirst(offerings, last.choice)[0]!;
  if (latest.batch === last.batch) return { state: 'listed', batch: latest.batch };
  return latest.complete
    ? { state: 'removed', batch: latest.batch, lastBatch: last.batch }
    : { state: 'unsure', lastBatch: last.batch };
}
