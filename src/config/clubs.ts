/**
 * Clubs and the group each belongs to. Used for the calendar's "Choose what you see" box, and
 * for the "Organised by" dropdown on /events/add/ and /review/ (lib/organiser.ts).
 *
 * To add one, write its name exactly as events should give it in `organiser:` (capitals and
 * extra spaces don't matter), and pick one of the group ids below. A club that isn't listed
 * can still be typed in the dropdown's "Other" box, and counts as "Other".
 *
 * Copied on 2 Jan 2027 from https://www.sntciitbhu.co.in/clubs (technical) and
 * https://www.iitbhu.ac.in/dean/dosa/councils (film and media, social service).
 * TODO: the cultural clubs and sports teams. Neither page names them.
 *
 * Group ids are saved in readers' browsers (their hidden groups), so never rename one.
 * The words shown for each group are in src/i18n/en.json under "clubs.group.<id>".
 */
export const CLUB_GROUPS = ['technical', 'cultural', 'sports', 'media', 'social', 'other'] as const;
export type ClubGroup = (typeof CLUB_GROUPS)[number];

/** What an event that no club runs is saved as. */
export const INDEPENDENT = 'Independent event';

export const CLUBS: ReadonlyArray<{ name: string; group: ClubGroup }> = [
  { name: 'Aero Modelling Club', group: 'technical' },
  { name: 'Astronomy Club', group: 'technical' },
  { name: 'Business Club', group: 'technical' },
  { name: 'Club of Programmers', group: 'technical' },
  { name: 'Club of Sustainability and Innovation', group: 'technical' },
  { name: 'Robotics Club', group: 'technical' },
  { name: 'The Quant Club', group: 'technical' },
  { name: 'Society of Automotive Engineering Collegiate Club', group: 'technical' },
  { name: 'Animation Club', group: 'media' },
  { name: 'Cinematography Club', group: 'media' },
  { name: 'Design Club', group: 'media' },
  { name: 'Media Club', group: 'media' },
  { name: 'Photography Club', group: 'media' },
  { name: 'Social Outreach Club', group: 'media' },
  { name: 'Health and Hygiene Club', group: 'social' },
  { name: 'Kashi Utkarsh', group: 'social' },
  { name: 'Sahyog', group: 'social' },
  { name: 'Social Projects Club', group: 'social' },
];
