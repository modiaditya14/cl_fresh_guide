/**
 * Clubs and the group each belongs to, for the calendar's "Choose what you see" box.
 *
 * Nothing is filled in yet: every club counts as "Other" until it is listed here.
 * To add one, write its name exactly as events give it in `organiser:` (capitals and extra
 * spaces don't matter), and pick one of the group ids below. For example:
 *
 *   { name: 'Club of Programmers', group: 'technical' },
 *
 * The names listed here are also offered as suggestions in the "Club or team" box on
 * /events/add/ and in the editor's "Organised by" box on /review/.
 *
 * Group ids are saved in readers' browsers (their hidden groups), so never rename one.
 * The words shown for each group are in src/i18n/en.json under "clubs.group.<id>".
 */
export const CLUB_GROUPS = ['technical', 'cultural', 'sports', 'media', 'social', 'other'] as const;
export type ClubGroup = (typeof CLUB_GROUPS)[number];

export const CLUBS: ReadonlyArray<{ name: string; group: ClubGroup }> = [
  // Fill in later, e.g. { name: 'Club of Programmers', group: 'technical' },
];
