/**
 * Events sent in by clubs, at /api/events/*.
 *
 * In plain words: someone with an institute account pastes their WhatsApp message and/or adds the
 * poster. It waits in the database. An event editor types the details and approves it, and from
 * then on the event is in /api/events/public, which every page that lists events reads
 * (src/lib/liveEvents.ts). Nothing is saved to GitHub.
 *
 * The message and the poster are never published: only what the editor typed.
 */
import { EVENT_SUBMISSIONS, KEEP_DAYS, type KeepFor } from '../src/config/events.ts';
import { checkEvent, isDay, isTime, type EventFields } from '../src/lib/eventFile.ts';
import { fileIdOfPath } from '../src/lib/eventList.ts';
import { DAY, clean, json, now, type Database } from './shared.ts';

export interface EventEnv {
  DB?: Database;
}

/** How long the editor chose to keep a published event. Anything else counts as the shortest. */
const keepFor = (value: unknown): KeepFor => (value === 'long' || value === 'persistent' ? value : 'normal');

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
// A published event is kept KEEP_DAYS[keep] days after it ends (src/config/events.ts).
const MAX_IMAGE_TEXT = Math.ceil(EVENT_SUBMISSIONS.maxImageBytes / 3) * 4;
const MAX_BODY = MAX_IMAGE_TEXT + 40_000;
/** All waiting posters together. The free database holds 500 MB. */
const IMAGE_LIMIT = 50_000_000;
const LIST = 200;
/** The most events /api/events/public sends. */
const PUBLIC_LIST = 1000;
/** How long Cloudflare and browsers may reuse /api/events/public, in seconds. */
const PUBLIC_CACHE_SECONDS = 60;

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

/**
 * Publishes a waiting event. `updates` is the number of a published event that this one changes
 * or cancels: the change takes over its number, so its page keeps the same address. If that one was
 * an event file (published before events moved to the database), the file is left out from then on.
 */
async function approve(env: EventEnv, id: number, fields: unknown, updates: unknown, keep: unknown) {
  const checked = checkEvent(fields);
  if ('field' in checked) return json({ error: 'invalid', field: checked.field }, 400);
  const event: EventFields = checked.event;
  const db = await table(env);

  let target: { id: number; data: string } | null = null;
  if (updates) {
    target = await db.prepare("SELECT id, data FROM events WHERE id = ? AND status = 'approved'").bind(Number(updates)).first();
    if (!target) return json({ error: 'gone' }, 409);
  }
  const old = target ? JSON.parse(target.data) : null;
  // The page address: the changed event's, or this one's own number.
  const eventId = old ? String(old.eventId ?? target!.id) : String(id);
  // A changed event file: remember its name, so pages leave the file out.
  const replacesFile = old ? (old.replacesFile ?? (old.path ? fileIdOfPath(old.path) : '')) : '';

  // "publishing" is from before events moved to the database: such a row never finished.
  const done = await db.prepare(
    `UPDATE events SET status = 'approved',
       data = json_set(data, '$.decided', ?, '$.event', json(?), '$.eventId', ?, '$.keep', ?, '$.replacesFile', ?)
     WHERE id = ? AND status IN ('pending', 'publishing') RETURNING id`,
  ).bind(now(), JSON.stringify(event), eventId, keepFor(keep ?? old?.keep), replacesFile, id).first();
  if (!done) return json({ error: 'gone' }, 409);
  if (target) {
    // Its message and poster go now: a new "decided" date must not keep them any longer.
    await db.prepare("UPDATE events SET status = 'replaced', message = '', image = '', data = json_set(data, '$.decided', ?) WHERE id = ?")
      .bind(now(), target.id).run();
  }
  return json({ ok: true });
}

/**
 * The editor fixes a published event in place: same number, same page. `note` is a short line shown
 * on the event, like "Moved to LT2" (empty takes it away). Editing one that was published as a file
 * moves it into the database, and the file is left out from then on (its page says where it went).
 */
async function edit(env: EventEnv, id: number, fields: unknown, keep: unknown, note: unknown) {
  const checked = checkEvent(fields);
  if ('field' in checked) return json({ error: 'invalid', field: checked.field }, 400);
  const liveNote = clean(note).replace(/\s+/g, ' ');
  if (liveNote.length > 140) return json({ error: 'invalid', field: 'liveNote' }, 400);
  const db = await table(env);
  const row = await db.prepare("SELECT data FROM events WHERE id = ? AND status = 'approved'").bind(id).first<{ data: string }>();
  if (!row) return json({ error: 'gone' }, 409);
  const old = JSON.parse(row.data);
  const replacesFile = old.replacesFile ?? (old.path ? fileIdOfPath(old.path) : '');
  const done = await db.prepare(
    `UPDATE events SET data = json_set(json_remove(data, '$.path'), '$.event', json(?), '$.edited', ?, '$.keep', ?,
       '$.eventId', ?, '$.replacesFile', ?, '$.liveNote', ?)
     WHERE id = ? AND status = 'approved' RETURNING id`,
  ).bind(JSON.stringify(checked.event), now(), keepFor(keep), String(old.eventId ?? id), replacesFile, liveNote, id).first();
  return done ? json({ ok: true }) : json({ error: 'gone' }, 409);
}

/* ---------- Everyone: the published events ---------- */

/**
 * Every published event, for the pages. No sign-in: this is what the site shows anyway.
 * Events published as files before the move (they have a `path`) are left out: their files show them.
 * Cloudflare keeps the answer for a minute, so the database is asked at most about once a minute
 * in each of its locations, however many people read the site.
 */
const publicCache = () => (globalThis as { caches?: { default?: Cache } }).caches?.default;
const publicKey = (address: string) => new Request(new URL('/api/events/public', address).href, { method: 'GET' });

/** After a change, this Cloudflare location asks the database again. Others do within a minute. */
const forgetPublic = (address: string) => publicCache()?.delete(publicKey(address)).catch(() => false);

export async function publicEvents(request: Request, env: EventEnv) {
  const cache = publicCache();
  const key = publicKey(request.url);
  const saved = await cache?.match(key).catch(() => undefined);
  if (saved) return saved;

  const db = await table(env);
  const { results } = await db.prepare(
    `SELECT id, json_extract(data, '$.event') AS event, json_extract(data, '$.eventId') AS eventId,
            json_extract(data, '$.replacesFile') AS replacesFile, json_extract(data, '$.liveNote') AS liveNote
     FROM events WHERE status = 'approved' AND json_extract(data, '$.path') IS NULL
     ORDER BY json_extract(data, '$.event.date') ASC, id ASC LIMIT ?`,
  ).bind(PUBLIC_LIST).all<{ id: number; event: string | null; eventId: string | null; replacesFile: string | null; liveNote: string | null }>();

  const events = [];
  const replaced = new Set<string>();
  for (const row of results) {
    if (row.replacesFile) replaced.add(row.replacesFile);
    // Checked again on the way out, so nothing odd in the database can reach a page.
    const checked = row.event ? checkEvent(JSON.parse(row.event)) : { field: 'event' };
    if ('field' in checked) continue;
    events.push({
      ...checked.event,
      id: String(row.eventId ?? row.id),
      ...(row.liveNote && { liveNote: String(row.liveNote).slice(0, 140) }),
      ...(row.replacesFile && { replaces: row.replacesFile }),
    });
  }
  const reply = new Response(JSON.stringify({ events, replaced: [...replaced], at: now() }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${PUBLIC_CACHE_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
  await cache?.put(key, reply.clone()).catch(() => undefined);
  return reply;
}

async function decide(request: Request, env: EventEnv, id: number) {
  const reply = await decision(request, env, id);
  if (reply.ok) await forgetPublic(request.url);
  return reply;
}

async function decision(request: Request, env: EventEnv, id: number) {
  const { action, event, updates, keep, note } = (await request.json().catch(() => ({}))) as {
    action?: string; event?: unknown; updates?: unknown; keep?: unknown; note?: unknown;
  };
  if (action === 'approve') return approve(env, id, event, updates, keep);
  if (action === 'edit') return edit(env, id, event, keep, note);
  const db = await table(env);
  let done: unknown;
  if (action === 'reject') {
    done = await db.prepare("UPDATE events SET status = 'rejected', data = json_set(data, '$.decided', ?) WHERE id = ? AND status = 'pending' RETURNING id")
      .bind(now(), id).first();
  } else if (action === 'delete') {
    // A published event leaves the site too, within a minute. One published as a file stays until its file is removed.
    done = await db.prepare('DELETE FROM events WHERE id = ? RETURNING id').bind(id).first();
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
  // A published event goes a set time after it ends: 3 months, or longer if the editor chose so.
  const before = (days: number) => new Date((now() - days * DAY) * 1000).toISOString().slice(0, 10);
  await db.prepare(
    `DELETE FROM events WHERE status = 'approved'
       AND COALESCE(json_extract(data, '$.event.endDate'), json_extract(data, '$.event.date')) <
         CASE json_extract(data, '$.keep') WHEN 'persistent' THEN ? WHEN 'long' THEN ? ELSE ? END`,
  ).bind(before(KEEP_DAYS.persistent), before(KEEP_DAYS.long), before(KEEP_DAYS.normal)).run();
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
