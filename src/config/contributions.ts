/**
 * Settings for senior contributions. Both the pages and the server (worker/index.ts) read this file.
 */
export const CONTRIBUTIONS = {
  /**
   * The one on/off switch. false: readers see no "Add your experience" buttons, and the
   * server refuses new entries. Admins (ADMIN_EMAILS) can still send test entries.
   */
  open: false,
  /** Most files one entry can carry. */
  maxFiles: 3,
  /** Largest file, in bytes. The database can't hold much more than this in one go. */
  maxFileBytes: 1_400_000,
  /** Saved with each entry. Change it whenever the wording of "contribute.consent" changes. */
  consentVersion: '2026-12-26',
};
