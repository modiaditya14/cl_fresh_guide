/**
 * /api/draft: the unfinished entry on /contribute/, saved to the person's account so it follows
 * them to another device. One row each, under a scrambled email. Editors never see these.
 *
 * "at" is when the text was last edited, in milliseconds: the newest edit wins. A sent or cleared
 * draft stays as an empty row, so an older copy on another device can't bring it back.
 */
import { DRAFT_FIELDS, DRAFT_KEEP_DAYS, DRAFT_LIMITS } from '../src/lib/draft.ts';
import { DAY, clean, json, now, type Database } from './shared.ts';

const MAX_BODY = 40_000;

async function table(db: Database) {
  await db.prepare('CREATE TABLE IF NOT EXISTS drafts (who TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)').run();
  return db;
}

/**
 * The caller has already checked the sign-in and the Origin. `who` is the scrambled email.
 * Saving text needs `maySave`; reading and clearing your own only need the sign-in.
 */
export async function draftApi(request: Request, env: { DB?: Database }, who: string, maySave: boolean) {
  if (request.method === 'GET') {
    const db = await table(env.DB!);
    const row = await db.prepare('SELECT at, data FROM drafts WHERE who = ?').bind(who).first<{ at: number; data: string }>();
    return json(row ? { at: row.at, draft: row.data ? JSON.parse(row.data) : null } : { at: 0, draft: null });
  }
  if (request.method !== 'POST') return json({ error: 'not-found' }, 404);

  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too-long' }, 413);
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'invalid' }, 400);
  }
  const at = body?.at;
  const draft = body?.draft;
  if (!Number.isSafeInteger(at) || at <= 0 || typeof draft !== 'object' || Array.isArray(draft)) return json({ error: 'invalid' }, 400);

  let data = '';
  if (draft !== null) {
    if (!maySave) return json({ error: 'closed' }, 403);
    data = JSON.stringify(Object.fromEntries(DRAFT_FIELDS.map((name) => [name, clean(draft[name]).slice(0, DRAFT_LIMITS[name])])));
  }
  const db = await table(env.DB!);
  // A device with a fast clock mustn't be able to block every later save.
  await db.prepare(
    `INSERT INTO drafts (who, at, data) VALUES (?, ?, ?)
     ON CONFLICT (who) DO UPDATE SET at = excluded.at, data = excluded.data WHERE excluded.at >= drafts.at`,
  ).bind(who, Math.min(at, Date.now() + 60_000), data).run();
  return json({ ok: true });
}

/** Two queries, because the free plan allows 50 in one clean-up run. */
export async function cleanUpDrafts(env: { DB?: Database }) {
  const db = await table(env.DB!);
  await db.prepare('DELETE FROM drafts WHERE at < ?').bind((now() - DRAFT_KEEP_DAYS * DAY) * 1000).run();
}
