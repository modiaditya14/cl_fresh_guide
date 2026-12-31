/**
 * Browser code for sign-in. The pages that need an account (/contribute/, /review/, /events/add/)
 * ask the server who is signed in and show the matching part ([data-state="loading|off|out|in"]).
 * The header menu (layouts/Base.astro) uses signOut() on every page.
 *
 * <html data-role="fresher|senior|all"> says someone is signed in, and which side they see. It is set
 * before the page is drawn from the "fk_role" cookie, and is for display only: the server decides
 * what anyone may actually do.
 */
import { DRAFT_KEY } from './draft';

export const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

export interface Me {
  configured: boolean; signedIn?: boolean; email?: string; admin?: boolean; open?: boolean; eventEditor?: boolean; eventsOpen?: boolean;
  /** In the first semester of the newest batch, going by the email address. */
  fresher?: boolean;
  /** "all" is that batch after the first semester: both sides. */
  role?: 'fresher' | 'senior' | 'all';
  /** A listed editor whose Google sign-in is too old to review with. */
  stale?: boolean;
}

export async function loadAccount() {
  let me: Me = { configured: false };
  try {
    const reply = await fetch('/api/me');
    if (reply.ok) me = await reply.json();
  } catch {
    /* offline, or `npm run dev` (which has no /api): shows the "not available" note */
  }
  const state = !me.configured ? 'off' : me.signedIn ? 'in' : 'out';
  $$('[data-state]').forEach((el) => (el.hidden = el.dataset.state !== state));

  const error = new URLSearchParams(location.search).get('error');
  $$('[data-error]').forEach((el) => (el.hidden = el.dataset.error !== error));

  if (me.signedIn) {
    document.documentElement.dataset.role = me.role ?? 'senior';
    $$('[data-email]').forEach((el) => (el.textContent = me.email!));
    $$('[data-admin]').forEach((el) => (el.hidden = !me.admin));
  } else if (me.configured) delete document.documentElement.dataset.role;
  return me;
}

/**
 * Signs out. First fires "fk:signout", so a page can push a promise (say, a last save) onto
 * `event.detail` and have it finish while still signed in.
 */
export async function signOut() {
  const jobs: Promise<unknown>[] = [];
  document.dispatchEvent(new CustomEvent('fk:signout', { detail: jobs }));
  await Promise.allSettled(jobs);
  const reply = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
  if (!reply?.ok) return;
  // Only the device's copy: the one saved to the account is there next time.
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
  location.href = location.pathname;
}
