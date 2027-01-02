/**
 * The reader's branch, for the map (src/pages/map/index.astro, WalkPanel, MapSearch).
 *
 * Places list the branches they matter to (`branches:` in src/content/places). With a branch
 * chosen, its places are highlighted and come first in directions and search, and places that
 * only matter to other branches are left off the map unless something is on there this week.
 *
 * The choice stays in this browser (localStorage) and is never sent anywhere. '' means
 * "all branches", which changes nothing. A signed-in reader who hasn't chosen gets the branch
 * their institute email shows (name.cse25@… is CSE); they can change it.
 */
import { BRANCH_CODES } from '../config/branches';
import { fromEmail } from './fromEmail';

const KEY = 'freshkit-branch';
const CHANGE = 'branchchange';

const known = (code: unknown): code is string => typeof code === 'string' && (BRANCH_CODES as readonly string[]).includes(code);

/** The saved choice: a code, '' for all branches, or null if the reader never chose. */
export function savedBranch(): string | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? null : known(saved) ? saved : '';
  } catch {
    return null;
  }
}

export function saveBranch(code: string) {
  const value = known(code) ? code : '';
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
  document.dispatchEvent(new CustomEvent(CHANGE, { detail: value }));
}

/** Whether a place with this `branches` list is one of the reader's. An empty list is everyone's. */
export const isMine = (branches: readonly string[], branch: string) => !!branch && branches.includes(branch);
/** Whether a place only matters to other branches, so it can be left off the map. */
export const isOthers = (branches: readonly string[], branch: string) => !!branch && branches.length > 0 && !branches.includes(branch);

/**
 * Runs `apply` with the reader's branch now, and again whenever it changes on this page.
 * With no saved choice and someone signed in, asks the server who they are and uses the branch
 * in their email, without saving it, so it keeps following their account.
 */
export function withBranch(apply: (branch: string) => void) {
  apply(currentBranch());
  document.addEventListener(CHANGE, (e) => apply((e as CustomEvent<string>).detail));
  addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) apply(currentBranch());
  });
  if (savedBranch() === null && document.documentElement.dataset.role) guessFromAccount();
}

/** The branch in the signed-in reader's email, once the server has answered. */
let guessed = '';
const currentBranch = () => savedBranch() ?? guessed;

let guessing = false;
async function guessFromAccount() {
  if (guessing) return;
  guessing = true;
  try {
    const reply = await fetch('/api/me');
    if (!reply.ok) return;
    const me = (await reply.json()) as { email?: string };
    const { branch } = fromEmail(me.email ?? '');
    // Only if they still haven't chosen while we waited.
    if (!known(branch)) return;
    guessed = branch;
    if (savedBranch() === null) document.dispatchEvent(new CustomEvent(CHANGE, { detail: branch }));
  } catch {
    // Offline, or `npm run dev` (no /api): all branches.
  }
}
