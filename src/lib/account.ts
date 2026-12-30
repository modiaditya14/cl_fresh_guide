/**
 * Browser code shared by /contribute/ and /review/: asks the server who is signed in
 * and shows the matching part of the page ([data-state="loading|off|out|in"]).
 */
export const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

export interface Me { configured: boolean; signedIn?: boolean; email?: string; admin?: boolean; open?: boolean; eventEditor?: boolean; eventsOpen?: boolean }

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
    $$('[data-email]').forEach((el) => (el.textContent = me.email!));
    $$('[data-admin]').forEach((el) => (el.hidden = !me.admin));
    $$('[data-signout]').forEach((el) =>
      el.addEventListener('click', async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        location.href = location.pathname;
      }),
    );
  }
  return me;
}
