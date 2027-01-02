/**
 * Site-wide settings. Most launch-day switches live here.
 */
import { EVENT_SUBMISSIONS } from './events';
import { CONTRIBUTIONS } from './contributions';

export const SITE: {
  name: string; shortName: string; tagline: string; edition: string; url: string;
  indexable: boolean; feedbackFormUrl: string; goatcounterCode: string; staleAfterDays: number;
  mapView: 'auto' | 'osm' | '3d'; showDrafts: boolean; contactEmail: string; currentBatch: number;
} = {
  /** Working title. The public name is decided by Phase 2. */
  name: 'FreshKit',
  shortName: 'FreshKit',
  tagline: 'Your first year at IIT (BHU), written by people who just survived it.',
  edition: '2027',
  /**
   * The year the newest batch on campus joined. Change it when a new batch arrives:
   * the tracker then warns until that batch's lists are in content/offerings.yaml.
   */
  currentBatch: 2026,
  /** Same as `site` in astro.config.mjs. Update both, and the Google callback, if the address changes. */
  url: 'https://cl-fresh-guide.kalmethical.workers.dev',

  /**
   * Keep false while drafting: adds `noindex` and blocks search engines.
   * Flip to true on launch day.
   */
  indexable: false,

  /** Google Form / Tally link. `{url}` is replaced with the page address. */
  feedbackFormUrl: '',
  /** Public: shown on the sign-in forms and About page, and used by the "Found a mistake" link while there's no feedback form. */
  // "+freshkit" reaches the same inbox and lets a Gmail filter label site mail. Keep the
  // plain address in ADMIN_EMAILS (Cloudflare): Google sign-in gives that one.
  contactEmail: 'aditya.rmodi.cse26+freshkit@itbhu.ac.in',
  /** GoatCounter code, e.g. 'fg27' for fg27.goatcounter.com. Empty = off. */
  goatcounterCode: '',

  /** Pages whose lastChecked is older than this get flagged as stale. */
  staleAfterDays: 180,

  /**
   * Campus map look when the page opens. 'osm': the normal OpenStreetMap street map (flat).
   * '3d': our own tilted view with 3D building shapes and no street map.
   * 'auto': 3D on a computer with a good connection, flat on phones and slow data.
   * The "3D view" button on the map switches either way.
   */
  mapView: 'auto',

  /**
   * true: the live build also shows draft and in-review pages.
   * Set to false once the pages are reviewed and marked `published`,
   * so only reviewed pages go out.
   */
  showDrafts: true,
};

/** True on preview builds and in `npm run dev`: drafts become visible. */
export const IS_PREVIEW =
  import.meta.env.PUBLIC_PREVIEW === 'true' || import.meta.env.DEV;

/** The "Add your experience" buttons. The switch is in config/contributions.ts. */
export const SHOW_CONTRIBUTE = CONTRIBUTIONS.open || IS_PREVIEW;

/** The "Add an event" buttons. The switch is in config/events.ts. */
export const SHOW_EVENT_ADD = EVENT_SUBMISSIONS.open || IS_PREVIEW;
