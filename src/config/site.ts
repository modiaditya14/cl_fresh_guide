/**
 * Site-wide settings. Most launch-day switches live here.
 */
export const SITE: {
  name: string; shortName: string; tagline: string; edition: string; url: string;
  indexable: boolean; feedbackFormUrl: string; goatcounterCode: string; staleAfterDays: number;
  mapView: 'osm' | '3d'; showDrafts: boolean; contributionsOpen: boolean;
} = {
  /** Working title. The public name is decided by Phase 2. */
  name: 'FreshKit',
  shortName: 'FreshKit',
  tagline: 'Your first year at IIT (BHU), written by people who just survived it.',
  edition: '2027',
  /** Same as `site` in astro.config.mjs. */
  url: 'https://freshers-guide-27.pages.dev',

  /**
   * Keep false while drafting: adds `noindex` and blocks search engines.
   * Flip to true on launch day.
   */
  indexable: false,

  /** Google Form / Tally link. `{url}` is replaced with the page address. */
  feedbackFormUrl: '',
  /** GoatCounter code, e.g. 'fg27' for fg27.goatcounter.com. Empty = off. */
  goatcounterCode: '',

  /** Pages whose lastChecked is older than this get flagged as stale. */
  staleAfterDays: 180,

  /**
   * Campus map look. 'osm': the normal OpenStreetMap street map (flat).
   * '3d': our own tilted view with 3D building shapes and no street map.
   */
  mapView: 'osm',

  /**
   * true: the live build also shows draft and in-review pages.
   * Set to false once the pages are reviewed and marked `published`,
   * so only reviewed pages go out.
   */
  showDrafts: true,

  /**
   * Shows the "Add your experience" buttons to readers. Flip to true once sign-in
   * is set up (SIGNIN_SETUP.md). Preview builds and `npm run dev` always show them.
   */
  contributionsOpen: false,
};

/** True on preview builds and in `npm run dev`: drafts become visible. */
export const IS_PREVIEW =
  import.meta.env.PUBLIC_PREVIEW === 'true' || import.meta.env.DEV;

export const SHOW_CONTRIBUTE = SITE.contributionsOpen || IS_PREVIEW;
