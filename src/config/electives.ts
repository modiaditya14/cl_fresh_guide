/**
 * The courses you choose yourself, by semester, from the official 2025-26 CSE structure
 * (https://www.iitbhu.ac.in/contents/cse/doc/cse_ug_25-26.pdf, checked 2026-12-23).
 * The subject list shows each one as a plain line with no page. The wording for each
 * kind is in src/i18n/en.json ("subjects.slot.*").
 */
export type ElectiveKind = 'department' | 'open' | 'humanities';

export const ELECTIVE_SLOTS: Record<number, ElectiveKind[]> = {
  2: ['humanities'],
  4: ['department'],
  5: ['department', 'open'],
  6: ['department'],
  7: ['department', 'department', 'humanities'],
  8: ['department', 'open', 'humanities'],
};
