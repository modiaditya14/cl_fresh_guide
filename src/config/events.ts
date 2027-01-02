/**
 * Settings for events that clubs send in. Both the pages and the server (worker/events.ts) read this file.
 */
export const EVENT_SUBMISSIONS = {
  /**
   * The one on/off switch. false: readers see no "Add an event" buttons, and the server
   * refuses new events. Event editors (and admins) can still send test events.
   */
  open: false,
  /** Largest poster, in bytes, after the browser has shrunk it. */
  maxImageBytes: 700_000,
  /** Saved with each event. Change it whenever the wording of "addEvent.consent" changes. */
  consentVersion: '2026-12-30',
  /**
   * The clash check on /events/add/ and /review/ (src/lib/clash.ts). When a club types a date, it
   * is told which free start times that day have nothing else on, looking between these times.
   */
  freeFrom: '17:00',
  freeTo: '22:00',
  /** Minutes between the start times it suggests. */
  freeStep: 30,
};
