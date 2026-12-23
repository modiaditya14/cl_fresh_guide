/**
 * The guide's sections. The `id` is used in URLs and in each page's
 * `section:` field, so never rename an id once pages are live.
 * Titles are display text and can change freely.
 */
export const SECTIONS = [
  { id: 'campus', title: 'Campus & getting around', blurb: 'Where things are, and how to get there before the bell.' },
  { id: 'academics', title: 'Academics', blurb: 'Credits, grading, attendance and the mistakes everyone makes once.' },
  { id: 'hostel', title: 'Hostel & mess', blurb: 'Your room, your mess, your new neighbours.' },
  { id: 'clubs', title: 'Clubs & societies', blurb: 'What exists, what it really takes, and how to get in.' },
  { id: 'events', title: 'Events & fests', blurb: 'What is on this week, and the big fests of the year.' },
  { id: 'cse-roadmap', title: 'CSE roadmap', blurb: 'What to learn in year one, how to start, and what to ignore for now.' },
  { id: 'safety', title: 'Safety & support', blurb: 'Ragging, mental health and the people whose job is to help.' },
  { id: 'money', title: 'Money & Varanasi', blurb: 'Budgeting, food outside the mess, and getting around the city.' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
export const SECTION_IDS = SECTIONS.map((s) => s.id) as [SectionId, ...SectionId[]];
export const sectionById = (id: string) => SECTIONS.find((s) => s.id === id);

/**
 * Sections kept off the site for now (menu, homepage and section pages), even on previews.
 * Their pages can still exist as files. Remove an id from this list to show the section again.
 */
export const HIDDEN_SECTIONS: SectionId[] = ['money'];
/** The sections readers actually see. Use this for menus and lists. */
export const VISIBLE_SECTIONS = SECTIONS.filter((s) => !HIDDEN_SECTIONS.includes(s.id));

/** The first-year timeline the guide is organised by. */
export const TIMELINE = [
  { id: 'week-1', label: 'Week 1', title: 'First week', blurb: 'Survive orientation, find your way, set things up.' },
  { id: 'month-1', label: 'Month 1', title: 'First month', blurb: 'Classes get real, clubs start recruiting.' },
  { id: 'year', label: 'The year', title: 'Rest of the year', blurb: 'Exams, fests, and figuring out what you like.' },
] as const;

export type TimelineId = (typeof TIMELINE)[number]['id'];
export const TIMELINE_IDS = TIMELINE.map((t) => t.id) as [TimelineId, ...TimelineId[]];

export const PLACE_CATEGORIES = [
  'academic', 'hostel', 'food', 'sports', 'health', 'admin', 'shop', 'landmark', 'transport',
] as const;

/**
 * Lecture theatres are academic places, but readers look for them on their own,
 * so the map list gives them a group of their own. List the place file names here (without ".md").
 */
export const LECTURE_THEATRES = ['ablt', 'lt-1', 'lt-2', 'lt-3'];

/**
 * Places shown as quick chips on the home page ("Every place, on one plan").
 * Each one is the file name of a page in src/content/places/en/, without ".md".
 * A name that doesn't match a visible place is skipped, so a typo can't break the build.
 */
export const FEATURED_PLACES = [
  'main-library', 'lt-1', 'gymkhana', 'student-health-centre', 'hyderabad-gate', 'training-and-placement-office',
];
