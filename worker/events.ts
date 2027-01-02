/**
 * Events sent in by clubs, at /api/events/*.
 *
 * In plain words: someone with an institute account pastes their WhatsApp message and/or adds the
 * poster. It waits in the database. An event editor types the details and approves it, and the
 * server saves one Markdown file to GitHub, so the site rebuilds with the event on it.
 *
 * The message and the poster are never published: only what the editor typed goes to GitHub.
 */
import { EVENT_SUBMISSIONS } from '../src/config/events.ts';
import { checkEvent, eventMarkdown, eventPath, isDay, isTime, type EventFields } from '../src/lib/eventFile.ts';
import { DAY, clean, json, now, type Database } from './shared.ts';

export interface EventEnv {
  DB?: Database;
  /** A GitHub key that can only change this repo's files. A secret: never put it in a file. */
  GITHUB_TOKEN?: string;
  /** "owner/name". */
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;
}

/** What index.ts has already worked out about the person asking. */
export interface Who {
  /** Saved with what they send. */
  email: string;
  /** Every form their entries may be stored under. */
  owner: string[];
  editor: boolean;
  mayAdd: boolean;
  /** Books one of the day's sends, or null if none are left. */
  book(): Promise<number | null>;
}

// How long things are kept. The wording in "addEvent.privacy" promises these.
const KEEP_DECIDED_DAYS = 30; // message and poster after a decision; events that weren't used
const KEEP_WAITING_DAYS = 90;
const KEEP_AFTER_EVENT_DAYS = 30;
const MAX_IMAGE_TEXT = Math.ceil(EVENT_SUBMISSIONS.maxImageBytes / 3) * 4;
const MAX_BODY = MAX_IMAGE_TEXT + 40_000;
/** All waiting posters together. The free database holds 500 MB. */
const IMAGE_LIMIT = 50_000_000;
/** A publish that hasn't finished after this long has died, and can be tried again. */
const STUCK_SECONDS = 120;
const LIST = 200;

async function table(env: EventEnv) {
  await env.DB!.prepare(
    `CREATE TABLE IF NOT EXISTS events (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       email TEXT NOT NULL,
       created_at INTEGER NOT NULL,
       status TEXT NOT NULL DEFAULT 'pending',
       data TEXT NOT NULL,
       message TEXT NOT NULL,
       image TEXT NOT NULL
     )`,
  ).run();
  return env.DB!;
}

/* ---------- Sending one in ---------- */

async function send(request: Request, env: EventEnv, who: Who) {
  if (!who.mayAdd) return json({ error: 'closed' }, 403);
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) return json({ error: 'too-big' }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too-big' }, 413);
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'invalid' }, 400);
  }
  const bad = (field: string) => json({ error: 'invalid', field }, 400);

  const message = clean(body?.message);
  if (message.length > 4000) return bad('message');
  const image = typeof body?.image === 'string' ? body.image : '';
  // Only JPEG, judged by how the file starts. The browser turns every poster into one.
  if (image && (!image.startsWith('/9j/') || image.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image))) return bad('image');
  if (image.length > MAX_IMAGE_TEXT) return json({ error: 'too-big' }, 413);
  if (!message && !image) return bad('message');

  // What the sender typed to help. The editor can change any of it.
  const hints = {
    date: clean(body.date), time: clean(body.time), endTime: clean(body.endTime), venue: clean(body.venue), club: clean(body.club),
    open: body.open === true,
  };
  if (hints.date && !isDay(hints.date)) return bad('date');
  if (hints.time && !isTime(hints.time)) return bad('time');
  if (hints.endTime && !isTime(hints.endTime)) return bad('endTime');
  if (hints.venue.length > 80) return bad('venue');
  if (hints.club.length > 80) return bad('club');
  if (body.consent !== true) return bad('consent');

  if ((await who.book()) === null) return json({ error: 'limit' }, 429);
  const db = await table(env);
  const saved = await db.prepare(
    `INSERT INTO events (email, created_at, data, message, image)
     SELECT ?, ?, ?, ?, ? WHERE (SELECT COALESCE(SUM(LENGTH(image)), 0) FROM events) + ? <= ?
     RETURNING id`,
  ).bind(
    who.email, now(), JSON.stringify({ ...hints, consent: EVENT_SUBMISSIONS.consentVersion }), message, image,
    image.length, IMAGE_LIMIT,
  ).first<{ id: number }>();
  return saved ? json({ ok: true, id: saved.id }, 201) : json({ error: 'full' }, 507);
}

/* ---------- The sender's own ---------- */

async function mine(env: EventEnv, who: Who) {
  const db = await table(env);
  const { results } = await db.prepare(
    `SELECT id, created_at, status, data, SUBSTR(message, 1, 60) AS start FROM events
     WHERE email IN (?, ?, ?) ORDER BY id DESC LIMIT ?`,
  ).bind(...who.owner, LIST).all<{ id: number; created_at: number; status: string; data: string; start: string }>();
  return json({
    events: results.map(({ data, start, ...row }) => ({ ...row, title: JSON.parse(data).event?.title ?? start })),
  });
}

async function removeMine(env: EventEnv, who: Who, id: number) {
  const db = await table(env);
  const gone = await db.prepare("DELETE FROM events WHERE id = ? AND email IN (?, ?, ?) AND status IN ('pending', 'rejected') RETURNING id")
    .bind(id, ...who.owner).first();
  return gone ? json({ ok: true }) : json({ error: 'not-found' }, 404);
}

/* ---------- The clash check ---------- */

/**
 * Events still waiting for an editor on one day, for the clash check on /events/add/.
 * Only what the sender typed about when and where, and the club: never the message, the poster or
 * who sent it. Published events aren't here: the page already has them.
 */
async function busy(url: URL, env: EventEnv) {
  const day = url.searchParams.get('date') ?? '';
  if (!isDay(day)) return json({ error: 'invalid' }, 400);
  const db = await table(env);
  const { results } = await db.prepare(
    `SELECT json_extract(data, '$.time') AS time, json_extract(data, '$.endTime') AS endTime,
            json_extract(data, '$.venue') AS venue, json_extract(data, '$.club') AS club
     FROM events WHERE status IN ('pending', 'publishing') AND json_extract(data, '$.date') = ? LIMIT ?`,
  ).bind(day, LIST).all<{ time: string | null; endTime: string | null; venue: string | null; club: string | null }>();
  return json({
    events: results.map((r) => ({
      time: r.time && isTime(r.time) ? r.time : '',
      endTime: r.endTime && isTime(r.endTime) ? r.endTime : '',
      venue: r.venue ?? '',
      club: r.club ?? '',
    })),
  });
}

/* ---------- The event editor ---------- */

async function list(url: URL, env: EventEnv) {
  const wanted = url.searchParams.get('status');
  const status = wanted === 'approved' || wanted === 'rejected' ? wanted : 'pending';
  const db = await table(env);
  // Waiting ones oldest first, so a correction is read after the message it corrects.
  // The poster is left out: it is fetched one at a time.
  const { results } = await db.prepare(
    `SELECT id, email, created_at, status, data, message, image != '' AS poster FROM events
     WHERE status IN (?, ?) ORDER BY id ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT ?`,
  ).bind(status, status === 'pending' ? 'publishing' : status, LIST)
    .all<{ id: number; email: string; data: string; poster: number }>();
  return json({ events: results.map((row) => ({ ...row, poster: !!row.poster, data: JSON.parse(row.data) })) });
}

async function poster(env: EventEnv, id: number) {
  const db = await table(env);
  const row = await db.prepare("SELECT image FROM events WHERE id = ? AND image != ''").bind(id).first<{ image: string }>();
  return row ? json(row) : json({ error: 'not-found' }, 404);
}

/** Creates or replaces one file in the repo. Throws if GitHub doesn't accept it. */
async function saveToGitHub(env: EventEnv, path: string, content: string, message: string) {
  const branch = env.GITHUB_BRANCH || 'main';
  const address = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'freshkit-events', // GitHub refuses requests without one
  };
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(content)));

  const found = await fetch(`${address}?ref=${encodeURIComponent(branch)}`, { headers });
  if (!found.ok && found.status !== 404) throw new Error(`github-read-${found.status}`);
  const old = found.ok ? ((await found.json()) as { sha: string; content: string }) : null;
  // Already saved: an earlier try got through but its answer was lost.
  if (old && old.content.replace(/\n/g, '') === encoded) return;

  const saved = await fetch(address, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ message, content: encoded, branch, ...(old && { sha: old.sha }) }),
  });
  if (!saved.ok) throw new Error(`github-write-${saved.status}`);
}

/**
 * Publishes a waiting event. `updates` is the number of an event already published that this one
 * changes or cancels: its file is rewritten, so its page keeps the same address.
 */
async function approve(env: EventEnv, id: number, fields: unknown, updates: unknown) {
  const checked = checkEvent(fields);
  if ('field' in checked) return json({ error: 'invalid', field: checked.field }, 400);
  const event: EventFields = checked.event;
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return json({ error: 'no-github' }, 503);
  const db = await table(env);

  let target: { id: number; data: string } | null = null;
  if (updates) {
    target = await db.prepare("SELECT id, data FROM events WHERE id = ? AND status = 'approved'").bind(Number(updates)).first();
    if (!target) return json({ error: 'gone' }, 409);
  }

  // Claim it first, so two taps (or two editors) can't publish it twice. The file name is saved with
  // the claim, so trying again after a failure writes the same file.
  const claimed = await db.prepare(
    `UPDATE events SET status = 'publishing', data = json_set(data, '$.claimed', ?, '$.newPath', COALESCE(json_extract(data, '$.newPath'), ?))
     WHERE id = ? AND (status = 'pending' OR (status = 'publishing' AND json_extract(data, '$.claimed') < ?))
     RETURNING data`,
  ).bind(now(), eventPath(event, id), id, now() - STUCK_SECONDS).first<{ data: string }>();
  if (!claimed) return json({ error: 'gone' }, 409);

  const path: string = target ? JSON.parse(target.data).path : JSON.parse(claimed.data).newPath;
  const verb = event.cancelled ? 'Cancel' : target ? 'Update' : 'Add';
  try {
    await saveToGitHub(env, path, eventMarkdown(event), `${verb} event: ${event.title} (${event.date})`);
  } catch (error) {
    await db.prepare("UPDATE events SET status = 'pending' WHERE id = ? AND status = 'publishing'").bind(id).run();
    // Only the step and GitHub's status number: nothing anyone typed.
    console.error('publish failed', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'github' }, 502);
  }

  await db.prepare("UPDATE events SET status = 'approved', data = json_set(data, '$.decided', ?, '$.path', ?, '$.event', json(?)) WHERE id = ?")
    .bind(now(), path, JSON.stringify(event), id).run();
  if (target) {
    // Its message and poster go now: a new "decided" date must not keep them any longer.
    await db.prepare("UPDATE events SET status = 'replaced', message = '', image = '', data = json_set(data, '$.decided', ?) WHERE id = ?")
      .bind(now(), target.id).run();
  }
  return json({ ok: true });
}

async function decide(request: Request, env: EventEnv, id: number) {
  const { action, event, updates } = (await request.json().catch(() => ({}))) as { action?: string; event?: unknown; updates?: unknown };
  if (action === 'approve') return approve(env, id, event, updates);
  const db = await table(env);
  let done: unknown;
  if (action === 'reject') {
    done = await db.prepare("UPDATE events SET status = 'rejected', data = json_set(data, '$.decided', ?) WHERE id = ? AND status = 'pending' RETURNING id")
      .bind(now(), id).first();
  } else if (action === 'delete') {
    // Removes our record only. A published event stays on the site until its file is removed.
    done = await db.prepare("DELETE FROM events WHERE id = ? AND (status != 'publishing' OR json_extract(data, '$.claimed') < ?) RETURNING id")
      .bind(id, now() - STUCK_SECONDS).first();
  } else return json({ error: 'invalid' }, 400);
  return done ? json({ ok: true }) : json({ error: 'gone' }, 409);
}

/* ---------- Clean-up and routing ---------- */

/** Bulk statements only: the free plan allows 50 database queries in one run. */
export async function cleanUpEvents(env: EventEnv) {
  const db = await table(env);
  const decidedBefore = now() - KEEP_DECIDED_DAYS * DAY;
  const decided = "COALESCE(json_extract(data, '$.decided'), created_at) < ?";
  await db.prepare(`DELETE FROM events WHERE status IN ('rejected', 'replaced') AND ${decided}`).bind(decidedBefore).run();
  await db.prepare(`UPDATE events SET message = '', image = '' WHERE status = 'approved' AND (message != '' OR image != '') AND ${decided}`)
    .bind(decidedBefore).run();
  await db.prepare("DELETE FROM events WHERE status IN ('pending', 'publishing') AND created_at < ?")
    .bind(now() - KEEP_WAITING_DAYS * DAY).run();
  const over = new Date((now() - KEEP_AFTER_EVENT_DAYS * DAY) * 1000).toISOString().slice(0, 10);
  await db.prepare(
    "DELETE FROM events WHERE status = 'approved' AND COALESCE(json_extract(data, '$.event.endDate'), json_extract(data, '$.event.date')) < ?",
  ).bind(over).run();
}

/** Everything under /api/events. The caller has already checked the sign-in and the Origin. */
export async function eventsApi(request: Request, url: URL, env: EventEnv, who: Who) {
  const path = url.pathname;
  const method = request.method;

  if (method === 'POST' && path === '/api/events') return send(request, env, who);
  // Anyone who may send events, so clubs can see what else is planned that day.
  if (method === 'GET' && path === '/api/events/busy') return who.mayAdd || who.editor ? busy(url, env) : json({ error: 'closed' }, 403);
  // Seeing and deleting your own works even while events are closed.
  if (method === 'GET' && path === '/api/events/mine') return mine(env, who);
  const remove = /^\/api\/events\/mine\/(\d+)\/delete$/.exec(path);
  if (method === 'POST' && remove) return removeMine(env, who, Number(remove[1]));

  if (path.startsWith('/api/events/review')) {
    if (!who.editor) return json({ error: 'forbidden' }, 403);
    if (method === 'GET' && path === '/api/events/review') return list(url, env);
    const image = /^\/api\/events\/review\/(\d+)\/poster$/.exec(path);
    if (method === 'GET' && image) return poster(env, Number(image[1]));
    const one = /^\/api\/events\/review\/(\d+)$/.exec(path);
    if (method === 'POST' && one) return decide(request, env, Number(one[1]));
  }
  return json({ error: 'not-found' }, 404);
}
