/**
 * Settings for senior contributions. Both the pages and the server (worker/index.ts) read this file.
 */
export const CONTRIBUTIONS = {
  /**
   * The one on/off switch. false: readers see no "Add your experience" buttons, and the
   * server refuses new entries. Admins (ADMIN_EMAILS) can still send test entries.
   */
  open: true,
  /**
   * The courses the seniors' page asks for first, by page file name. Each drops off that list
   * once it has a senior's experience.
   */
  firstWanted: ['cso-101', 'ma-101', 'phy-101', 'me-104'],
  /** Most files one entry can carry. */
  maxFiles: 3,
  /** Largest file, in bytes. The database can't hold much more than this in one go. */
  maxFileBytes: 1_400_000,
  /** Saved with each entry. Change it whenever the wording of "contribute.consent" changes. */
  consentVersion: '2026-12-26',
};
