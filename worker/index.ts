/**
 * The small server behind sign-in and submissions. It only answers /api/*.
 * Every other address is the normal static site. This file has sign-in and the seniors'
 * entries; events sent in by clubs are in events.ts.
 *
 * How it works, in plain words:
 * - "Sign in" sends the senior to Google, and Google sends them back with a one-time code.
 * - We swap the code for their email, check it's an institute address, and give their
 *   browser a signed cookie. They stay signed in while they keep using the site (60 days
 *   after the last visit, and at most a year). We never see or store a password.
 * - The email also says which side of the site they see: see roleOf.
 * - The address of their Google picture is kept in their own browser's cookies, to show it
 *   back to them. It is never saved in the database.
 * - What they submit, files included, waits in a database. Nothing from that database
 *   appears on the site until an editor approves it. A senior's entry is then committed by hand;
 *   an approved event is saved to GitHub by the server (events.ts).
 *
 * Settings come from Cloudflare (see SIGNIN_SETUP.md), never from this file.
 */

import { CONTRIBUTIONS } from '../src/config/contributions.ts';
import { EVENT_SUBMISSIONS } from '../src/config/events.ts';
import { firstSemesterOver, fresherEnding } from '../src/lib/fresher.ts';
import { cleanUpDrafts, draftApi } from './drafts.ts';
import { cleanUpEvents, eventsApi, publicEvents, type EventEnv } from './events.ts';
import { calendarFeed, type FeedDate, type FeedEvent } from '../src/lib/ics.ts';
import { cleanList, liveEventUrl } from '../src/lib/eventList.ts';
import { DAY, clean, json, now, type Database } from './shared.ts';

export interface Env extends EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** A long random string that signs the sign-in cookie. */
  SESSION_SECRET?: string;
  /** Optional, and never changed once set: the key for scrambled emails. SESSION_SECRET is used without it. */
  EMAIL_SECRET?: string;
  /** Comma-separated. These people can approve submissions, and events too. */
  ADMIN_EMAILS?: string;
  /** Comma-separated. These people can approve events only: they never see seniors' entries. */
  EVENT_EDITOR_EMAILS?: string;
  /** Comma-separated, e.g. the part after @ in an institute email. Empty = only admins can sign in. */
  ALLOWED_EMAIL_DOMAINS?: string;
}

const SESSION_COOKIE = 'fk_session';
const STATE_COOKIE = 'fk_state';
/** Holds only "fresher", "senior" or "all", so pages can show the right side without asking the server. */
const ROLE_COOKIE = 'fk_role';
/** The address of their Google picture, for the header. */
const PICTURE_COOKIE = 'fk_pic';
/** Only there for event editors, so the header can offer them "Add an event". */
const EDITOR_COOKIE = 'fk_editor';
// Signed out this long after the last visit. Each visit while signed in starts it again...
const SESSION_SECONDS = 60 * DAY;
// ...but never past this long after actually signing in with Google.
const SESSION_MAX_SECONDS = 365 * DAY;
// Reviewing needs a Google sign-in newer than this. A renewal doesn't count. An admin's sign-in opens
// every submission, and signing out can't cancel a copied cookie.
const EDITOR_SECONDS = 30 * DAY;
// How long things are kept. The wording in "contribute.retention" promises these.
const KEEP_REJECTED_DAYS = 30;
const KEEP_APPROVED_DAYS = 90;
const KEEP_WAITING_DAYS = 180;
const PAGE = 100;
// The free plan allows 50 database queries a run, so the clean-up does a few emails each time.
const EMAILS_PER_RUN = 30;
const DAILY_LIMIT = 10;
const DAILY_EVENT_LIMIT = 10;
const MAX_BODY = 40_000;
// Files arrive as base64 text, which is a third longer than the file itself.
const MAX_FILE_TEXT = Math.ceil(CONTRIBUTIONS.maxFileBytes / 3) * 4;
const DAILY_FILE_LIMIT = 10;
/** All stored files together. The free database holds 500 MB. */
const STORE_LIMIT = 300_000_000;

const list = (value = '') => value.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);

/** The settings sign-in still needs, shown by /api/me to help with setup. Names only: never add a value. */
const missingSettings = (env: Env) =>
  [
    !env.DB && 'DB',
    !env.GOOGLE_CLIENT_ID && 'GOOGLE_CLIENT_ID',
    !env.GOOGLE_CLIENT_SECRET && 'GOOGLE_CLIENT_SECRET',
    (env.SESSION_SECRET?.length ?? 0) < 32 && 'SESSION_SECRET (missing or under 32 characters)',
  ].filter(Boolean);
const isAdmin = (env: Env, email: string) => list(env.ADMIN_EMAILS).includes(email);
const isEventEditor = (env: Env, email: string) => isAdmin(env, email) || list(env.EVENT_EDITOR_EMAILS).includes(email);
const inDomain = (env: Env, email: string) => list(env.ALLOWED_EMAIL_DOMAINS).includes(email.split('@')[1] ?? '');
// Editors are listed by name, so they can sign in whatever their address is.
const maySignIn = (env: Env, email: string) => isEventEditor(env, email) || inDomain(env, email);
/**
 * Which side of the site someone sees, going by their address. The newest batch are "fresher" for
 * their first semester, then "all": both sides, and they can share. Listed editors are "senior".
 */
const roleOf = (env: Env, email: string): 'fresher' | 'all' | 'senior' => {
  const today = new Date(Date.now());
  if (isEventEditor(env, email) || !email.split('@')[0].split('+')[0].endsWith(fresherEnding(today))) return 'senior';
  return firstSemesterOver(today) ? 'all' : 'fresher';
};

/* ---------- Signed cookies ---------- */

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

/** `kind` stops one sort of cookie being passed off as another. */
async function sign(secret: string, kind: string, data: Record<string, unknown>, seconds: number) {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify({ ...data, kind, iat: now(), exp: now() + seconds })));
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(mac))}`;
}

async function verify(secret: string, kind: string, token: string | undefined): Promise<Record<string, any> | null> {
  try {
    const [body, mac] = (token ?? '').split('.');
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64Url(mac), new TextEncoder().encode(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    return data.kind === kind && data.exp > now() ? data : null;
  } catch {
    return null;
  }
}

const readCookie = (request: Request, name: string) =>
  (request.headers.get('Cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

const cookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
// Not HttpOnly: the pages read these. They give no access to anything.
const pageCookie = (name: string, value: string, seconds: number) => `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; SameSite=Lax`;

/**
 * Only an address on Google's picture host, made of characters that are safe inside a cookie.
 * Anything else counts as no picture.
 */
const pictureUrl = (value: unknown) =>
  typeof value === 'string' && value.length <= 500 && /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\/[\w\-./=]+$/.test(value)
    ? value
    : '';

/** The cookies of someone signed in. `auth` is when they last signed in with Google. */
async function sessionCookies(env: Env, email: string, auth: number, picture: string) {
  const seconds = Math.min(SESSION_SECONDS, auth + SESSION_MAX_SECONDS - now());
  const session = await sign(env.SESSION_SECRET!, 'session', { email, auth, picture }, seconds);
  return [
    cookie(SESSION_COOKIE, session, seconds),
    pageCookie(ROLE_COOKIE, roleOf(env, email), seconds),
    pageCookie(EDITOR_COOKIE, isEventEditor(env, email) ? '1' : '', isEventEditor(env, email) ? seconds : 0),
    // Without a picture, this also removes one left by whoever signed in here before.
    pageCookie(PICTURE_COOKIE, picture, picture ? seconds : 0),
  ];
}

/** Who is asking, and what they may do. Worked out on every request, never read from the cookie. */
interface Person {
  email: string;
  auth: number;
  /** Their Google picture's address, or "". */
  picture: string;
  admin: boolean;
  eventEditor: boolean;
  /** A listed editor whose Google sign-in is too old to review with. */
  stale: boolean;
  fresher: boolean;
}

async function signedIn(request: Request, env: Env): Promise<Person | null> {
  const session = await verify(env.SESSION_SECRET!, 'session', readCookie(request, SESSION_COOKIE));
  // Checked on every request, so removing a domain also signs those people out.
  if (!session || !maySignIn(env, session.email)) return null;
  const email = session.email as string;
  // Cookies from before renewal have only "iat", which was the time of the Google sign-in.
  const auth = Number(session.auth ?? session.iat);
  if (!(auth > now() - SESSION_MAX_SECONDS)) return null;
  const listed = isEventEditor(env, email);
  const recent = auth > now() - EDITOR_SECONDS;
  // An editor from outside the institute has nothing left to do once reviewing lapses.
  if (listed && !recent && !inDomain(env, email)) return null;
  return {
    email,
    auth,
    picture: pictureUrl(session.picture),
    admin: recent && isAdmin(env, email),
    eventEditor: recent && listed,
    stale: listed && !recent,
    fresher: roleOf(env, email) === 'fresher',
  };
}

/* ---------- Replies ---------- */

function redirect(to: string, cookies: string[] = []) {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

/** Only our own pages, so the sign-in link can't be used to send people elsewhere. */
const safeNext = (next: string | null) =>
  next && /^\/((contribute|review)\/(\?subject=[a-z0-9-]+)?|events\/add\/|seniors\/)?$/.test(next) ? next : '/contribute/';

const withError = (path: string, error: string, origin: string) => {
  const url = new URL(path, origin);
  url.searchParams.set('error', error);
  return url.href;
};

/* ---------- Sign-in with Google ---------- */

async function login(url: URL, env: Env) {
  const state = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const next = safeNext(url.searchParams.get('next'));
  const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/api/auth/callback`,
    response_type: 'code',
    // "profile" is there for the picture. Google sends the name too, which is not kept.
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  }).toString();
  return redirect(google.href, [cookie(STATE_COOKIE, await sign(env.SESSION_SECRET!, 'state', { state, next }, 600), 600)]);
}

async function callback(request: Request, url: URL, env: Env) {
  const saved = await verify(env.SESSION_SECRET!, 'state', readCookie(request, STATE_COOKIE));
  const next = safeNext(saved?.next ?? null);
  const clear = cookie(STATE_COOKIE, '', 0);
  const fail = (error: string) => redirect(withError(next, error, url.origin), [clear]);

  const code = url.searchParams.get('code');
  if (!saved || !code || url.searchParams.get('state') !== saved.state) return fail('signin');

  const reply = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${url.origin}/api/auth/callback`,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!reply.ok) return fail('signin');

  // This came straight from Google over HTTPS, so reading it is enough (no signature check needed).
  let claims: Record<string, any>;
  try {
    const { id_token } = (await reply.json()) as { id_token: string };
    claims = JSON.parse(new TextDecoder().decode(fromBase64Url(id_token.split('.')[1])));
  } catch {
    return fail('signin');
  }
  const fromGoogle = ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss);
  if (!fromGoogle || claims.aud !== env.GOOGLE_CLIENT_ID || !(claims.exp > now()) || claims.email_verified !== true) return fail('signin');

  const email = String(claims.email).toLowerCase();
  if (!maySignIn(env, email)) return fail('domain');
  // "hd" is only there for accounts an organisation manages. Without it, anyone who once had an
  // institute mailbox could still be using a personal Google account under that address.
  if (!isEventEditor(env, email) && !claims.hd) return fail('unmanaged');

  return redirect(new URL(next, url.origin).href, [clear, ...(await sessionCookies(env, email, now(), pictureUrl(claims.picture)))]);
}

/* ---------- Submissions ---------- */

/** Creates the tables the first time, so there's no separate database setup step. */
async function database(env: Env) {
  await env.DB!.prepare(
    `CREATE TABLE IF NOT EXISTS submissions (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       email TEXT NOT NULL,
       created_at INTEGER NOT NULL,
       status TEXT NOT NULL DEFAULT 'pending',
       data TEXT NOT NULL
     )`,
  ).run();
  // What was sent in the last day, for the daily limits. Kept apart so deleting doesn't reset them.
  await env.DB!.prepare('CREATE TABLE IF NOT EXISTS sends (who TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL)').run();
  await env.DB!.prepare(
    `CREATE TABLE IF NOT EXISTS files (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       submission_id INTEGER NOT NULL,
       created_at INTEGER NOT NULL,
       name TEXT NOT NULL,
       kind TEXT NOT NULL,
       size INTEGER NOT NULL,
       data TEXT NOT NULL
     )`,
  ).run();
  return env.DB!;
}

/** Stands in for an email address: the same address and key always give the same code. */
async function scramble(env: Env, email: string, secret = env.EMAIL_SECRET || env.SESSION_SECRET!) {
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(`email:${email}`));
  return `h:${toBase64Url(new Uint8Array(mac))}`;
}

/** Every form a person's entries may be stored under, so adding EMAIL_SECRET later loses nothing. */
const ownedBy = async (env: Env, email: string) =>
  [email, await scramble(env, email), await scramble(env, email, env.SESSION_SECRET!)];

/**
 * Books one of the day's sends, or returns null if none are left. One statement, so it can't be raced.
 * The number it returns can be handed to `unbook` if nothing got saved after all.
 */
async function allow(env: Env, email: string, kind: 'entry' | 'file' | 'event', limit: number) {
  const who = await scramble(env, email);
  const db = await database(env);
  const booked = await db.prepare(
    `INSERT INTO sends (who, kind, at)
     SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM sends WHERE who = ? AND kind = ? AND at > ?) < ?
     RETURNING rowid AS n`,
  ).bind(who, kind, now(), who, kind, now() - DAY, limit).first<{ n: number }>();
  return booked?.n ?? null;
}

async function unbook(env: Env, n: number) {
  await env.DB!.prepare('DELETE FROM sends WHERE rowid = ?').bind(n).run();
}

/** Returns the tidied entry, or the name of the field that's wrong. */
function checkSubmission(body: any): { data: Record<string, string | number> } | { field: string } {
  const code = /^([a-z]{2,5})[\s-]?(\d{3}[a-z]?)$/i.exec(clean(body?.code));
  if (!code) return { field: 'code' };
  const data: Record<string, string | number> = { code: `${code[1]}-${code[2]}`.toUpperCase() };

  for (const [field, min, max] of [['title', 3, 120], ['branch', 0, 60], ['name', 0, 60]] as const) {
    const value = clean(body[field]).replace(/\s+/g, ' ');
    if (value.length < min || value.length > max) return { field };
    data[field] = value;
  }
  for (const [field, min, max] of [['semester', 1, 10], ['batch', 2000, 2100]] as const) {
    const value = Number(body[field]);
    if (!Number.isInteger(value) || value < min || value > max) return { field };
    data[field] = value;
  }
  if (clean(body.credits)) {
    const credits = Number(body.credits);
    if (!(credits > 0 && credits <= 30)) return { field: 'credits' };
    data.credits = credits;
  }
  for (const field of ['covers', 'mistakes', 'assessed', 'help']) {
    const value = clean(body[field]);
    if (value.length > 4000) return { field };
    data[field] = value;
  }
  // How many files the browser is about to send, so the editor can tell if one never arrived.
  const files = Number(body.files ?? 0);
  if (!Number.isInteger(files) || files < 0 || files > CONTRIBUTIONS.maxFiles) return { field: 'files' };
  data.files = files;
  // A file is enough on its own; without one, something has to be written.
  if (!files && !data.mistakes && !data.assessed && !data.help) return { field: 'mistakes' };
  // The optional description of the files. Dropped if there are none.
  const note = clean(body.note).replace(/\s+/g, ' ');
  if (note.length > 300) return { field: 'note' };
  data.note = files ? note : '';
  if (body.consent !== true) return { field: 'consent' };
  data.consent = CONTRIBUTIONS.consentVersion;
  return { data };
}

// Sharing and sending events are for everyone but freshers in their first semester.
const mayContribute = (env: Env, p: Person) => p.admin || (CONTRIBUTIONS.open && !p.fresher && inDomain(env, p.email));
const mayAddEvent = (env: Env, p: Person) => p.eventEditor || (EVENT_SUBMISSIONS.open && !p.fresher && inDomain(env, p.email));

async function submit(request: Request, env: Env, person: Person) {
  if (!mayContribute(env, person)) return json({ error: 'closed' }, 403);
  const { email } = person;
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too-long' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'invalid' }, 400);
  }
  const checked = checkSubmission(body);
  if ('field' in checked) return json({ error: 'invalid', field: checked.field }, 400);

  if (!(await allow(env, email, 'entry', DAILY_LIMIT))) return json({ error: 'limit' }, 429);
  const db = await database(env);
  const saved = await db.prepare('INSERT INTO submissions (email, created_at, data) VALUES (?, ?, ?) RETURNING id')
    .bind(email, now(), JSON.stringify(checked.data)).first<{ id: number }>();
  return json({ ok: true, id: saved!.id }, 201);
}

/** Only PDFs and JPEGs, judged by how the file starts, never by its name. */
const fileKind = (base64: string) => (base64.startsWith('JVBERi0') ? 'pdf' : base64.startsWith('/9j/') ? 'jpg' : null);

/** Letters, digits and hyphens only, so it is safe as a file name and inside a link. */
const fileName = (raw: string, kind: string) => {
  const base = raw.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 60).replace(/^-+|-+$/g, '');
  return `${base || 'file'}.${kind}`;
};

/** One file per request. The browser sends it as base64 text. */
async function upload(request: Request, url: URL, env: Env, person: Person, submission: number) {
  if (!mayContribute(env, person)) return json({ error: 'closed' }, 403);
  const { email } = person;
  if (Number(request.headers.get('Content-Length')) > MAX_FILE_TEXT) return json({ error: 'too-big' }, 413);
  const data = await request.text();
  if (data.length > MAX_FILE_TEXT) return json({ error: 'too-big' }, 413);
  const kind = fileKind(data);
  if (!kind || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return json({ error: 'file-type' }, 400);
  const size = (data.length / 4) * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
  if (size > CONTRIBUTIONS.maxFileBytes) return json({ error: 'too-big' }, 413);

  const booked = await allow(env, email, 'file', DAILY_FILE_LIMIT);
  if (booked === null) return json({ error: 'file-limit' }, 429);
  const db = await database(env);
  // Only onto your own entry, only just after sending it, and only while the limits allow.
  const saved = await db.prepare(
    `INSERT INTO files (submission_id, created_at, name, kind, size, data)
     SELECT ?, ?, ?, ?, ?, ?
     WHERE EXISTS (SELECT 1 FROM submissions WHERE id = ? AND email = ? AND status = 'pending' AND created_at > ?)
       AND (SELECT COUNT(*) FROM files WHERE submission_id = ?) < ?
       AND (SELECT COALESCE(SUM(size), 0) FROM files) + ? <= ?
     RETURNING id`,
  ).bind(
    submission, now(), fileName(url.searchParams.get('name') ?? '', kind), kind, size, data,
    submission, email, now() - 3600,
    submission, CONTRIBUTIONS.maxFiles,
    size, STORE_LIMIT,
  ).first<{ id: number }>();
  if (saved) return json({ ok: true }, 201);
  await unbook(env, booked);
  return json({ error: 'file-limit' }, 429);
}

async function removeEntry(db: Database, id: number) {
  // The entry goes first: once it's gone, a file arriving at the same moment is refused.
  await db.prepare('DELETE FROM submissions WHERE id = ?').bind(id).run();
  await db.prepare('DELETE FROM files WHERE submission_id = ?').bind(id).run();
}

/* ---------- A senior's own entries ---------- */

async function mine(env: Env, email: string) {
  const db = await database(env);
  const { results } = await db.prepare(
    'SELECT id, created_at, status, data FROM submissions WHERE email IN (?, ?, ?) ORDER BY id DESC LIMIT ?',
  ).bind(...(await ownedBy(env, email)), PAGE).all<{ id: number; created_at: number; status: string; data: string }>();
  return json({
    entries: results.map(({ data, ...row }) => {
      const { code, title } = JSON.parse(data);
      return { ...row, code, title };
    }),
  });
}

/**
 * Deletes your own entry. One that was approved may already be on the site, which only the editor
 * can change, so it becomes a removal request for them instead.
 *
 * Each statement checks the owner and the status as it writes, so an approval arriving at the
 * same moment can't slip between a check and a change.
 */
async function removeMine(env: Env, email: string, id: number) {
  const db = await database(env);
  const owner = await ownedBy(env, email);
  const gone = await db.prepare("DELETE FROM submissions WHERE id = ? AND email IN (?, ?, ?) AND status IN ('pending', 'rejected') RETURNING id")
    .bind(id, ...owner).first();
  if (gone) {
    await db.prepare('DELETE FROM files WHERE submission_id = ?').bind(id).run();
    return json({ ok: true });
  }
  const asked = await db.prepare("UPDATE submissions SET status = 'withdraw' WHERE id = ? AND email IN (?, ?, ?) AND status IN ('approved', 'withdraw') RETURNING id")
    .bind(id, ...owner).first();
  return asked ? json({ ok: true }) : json({ error: 'not-found' }, 404);
}

/* ---------- The editor ---------- */

async function adminList(url: URL, env: Env) {
  const status = url.searchParams.get('status') ?? 'pending';
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
  const db = await database(env);
  const { results } = await db.prepare('SELECT id, email, created_at, status, data FROM submissions WHERE status = ? AND id < ? ORDER BY id DESC LIMIT ?')
    .bind(status, before, PAGE).all<{ id: number; email: string; data: string }>();
  const files = await db.prepare(
    `SELECT id, submission_id, name, kind, size FROM files
     WHERE submission_id IN (SELECT id FROM submissions WHERE status = ? AND id < ? ORDER BY id DESC LIMIT ?) ORDER BY id`,
  ).bind(status, before, PAGE).all<{ submission_id: number }>();
  return json({
    more: results.length === PAGE,
    submissions: results.map((row) => ({
      ...row,
      email: row.email.startsWith('h:') ? '' : row.email,
      data: JSON.parse(row.data),
      files: files.results.filter((file) => file.submission_id === row.id),
    })),
  });
}

async function adminFile(env: Env, id: number) {
  const db = await database(env);
  const file = await db.prepare('SELECT name, kind, data FROM files WHERE id = ?').bind(id).first<{ name: string; kind: string; data: string }>();
  return file ? json(file) : json({ error: 'not-found' }, 404);
}

async function adminAction(request: Request, env: Env, id: number) {
  const { action, kind } = (await request.json().catch(() => ({}))) as { action?: string; kind?: string };
  const db = await database(env);
  if (action === 'delete') await removeEntry(db, id);
  else if (action === 'approve' || action === 'reject') {
    // Only something still waiting: if its sender deleted it a moment ago, say so.
    // The date of the decision starts the clock for the clean-up below.
    // "kind" remembers what the entry was published as, so a later removal points at the right file.
    const publishedAs = kind === 'experience' || kind === 'subject' ? kind : null;
    const changed = await db.prepare("UPDATE submissions SET status = ?, data = json_set(data, '$.decided', ?, '$.kind', ?) WHERE id = ? AND status = 'pending' RETURNING id")
      .bind(action === 'approve' ? 'approved' : 'rejected', now(), publishedAs, id).first();
    if (!changed) return json({ error: 'gone' }, 409);
  } else return json({ error: 'invalid' }, 400);
  return json({ ok: true });
}

/* ---------- Scheduled clean-up (how often: "triggers" in wrangler.jsonc) ---------- */

/** Entries that were decided on more than `days` ago. */
const decided = (status: 'approved' | 'rejected' | 'withdraw') =>
  `SELECT id FROM submissions WHERE status = '${status}' AND COALESCE(json_extract(data, '$.decided'), created_at) < ?`;

async function cleanUp(env: Env) {
  const db = await database(env);
  // First, so it still happens if a later step fails.
  await db.prepare('DELETE FROM sends WHERE at < ?').bind(now() - DAY).run();
  // Files left behind if a delete stopped halfway.
  await db.prepare('DELETE FROM files WHERE submission_id NOT IN (SELECT id FROM submissions)').run();

  const rejectedBefore = now() - KEEP_REJECTED_DAYS * DAY;
  await db.prepare(`DELETE FROM files WHERE submission_id IN (${decided('rejected')})`).bind(rejectedBefore).run();
  await db.prepare(`DELETE FROM submissions WHERE id IN (${decided('rejected')})`).bind(rejectedBefore).run();

  const waitingBefore = now() - KEEP_WAITING_DAYS * DAY;
  const neverRead = "SELECT id FROM submissions WHERE status = 'pending' AND created_at < ?";
  await db.prepare(`DELETE FROM files WHERE submission_id IN (${neverRead})`).bind(waitingBefore).run();
  await db.prepare(`DELETE FROM submissions WHERE id IN (${neverRead})`).bind(waitingBefore).run();

  const approvedBefore = now() - KEEP_APPROVED_DAYS * DAY;
  await db.prepare(`DELETE FROM files WHERE submission_id IN (${decided('approved')}) OR submission_id IN (${decided('withdraw')})`)
    .bind(approvedBefore, approvedBefore).run();
  // A removal request keeps waiting for the editor, but its email is scrambled on the same schedule.
  const { results } = await db.prepare(
    `SELECT id, email FROM submissions WHERE email NOT LIKE 'h:%'
     AND (id IN (${decided('approved')}) OR id IN (${decided('withdraw')})) LIMIT ?`,
  ).bind(approvedBefore, approvedBefore, EMAILS_PER_RUN).all<{ id: number; email: string }>();
  for (const row of results) {
    await db.prepare('UPDATE submissions SET email = ? WHERE id = ?').bind(await scramble(env, row.email), row.id).run();
  }
  await cleanUpEvents(env);
  await cleanUpDrafts(env);
}

/* ---------- Routing ---------- */

async function api(request: Request, url: URL, env: Env) {
  const path = url.pathname;
  const method = request.method;

  // Published events, for every page: no sign-in, and it needs only the database.
  if (method === 'GET' && path === '/api/events/public') return env.DB ? publicEvents(request, env) : json({ error: 'not-set-up' }, 503);

  const missing = missingSettings(env);
  if (missing.length) {
    return path === '/api/me' ? json({ configured: false, missing }) : json({ error: 'not-set-up' }, 503);
  }

  // Anything that changes something must come from our own pages.
  if (method === 'POST' && request.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);

  if (method === 'GET' && path === '/api/auth/login') return login(url, env);
  if (method === 'GET' && path === '/api/auth/callback') return callback(request, url, env);
  if (method === 'POST' && path === '/api/auth/logout') {
    return json({ ok: true }, 200, [cookie(SESSION_COOKIE, '', 0), pageCookie(ROLE_COOKIE, '', 0), pageCookie(PICTURE_COOKIE, '', 0), pageCookie(EDITOR_COOKIE, '', 0)]);
  }

  const person = await signedIn(request, env);
  if (method === 'GET' && path === '/api/me') {
    if (!person) {
      // Takes away a leftover "signed in" marker, so pages stop showing a side.
      const left = readCookie(request, ROLE_COOKIE) !== undefined;
      return json({ configured: true, signedIn: false }, 200, left ? [pageCookie(ROLE_COOKIE, '', 0), pageCookie(PICTURE_COOKIE, '', 0), pageCookie(EDITOR_COOKIE, '', 0)] : []);
    }
    const { email, admin, eventEditor, fresher, stale } = person;
    // Asking this is what renews the sign-in.
    return json({
      configured: true, signedIn: true, email, admin, open: mayContribute(env, person),
      eventEditor, eventsOpen: mayAddEvent(env, person), fresher, role: roleOf(env, email), stale,
    }, 200, await sessionCookies(env, email, person.auth, person.picture));
  }
  if (!person) return json({ error: 'signed-out' }, 401);
  const { email } = person;

  if (path === '/api/draft') return draftApi(request, env, await scramble(env, email), mayContribute(env, person));

  if (path === '/api/events' || path.startsWith('/api/events/')) {
    return eventsApi(request, url, env, {
      email,
      owner: await ownedBy(env, email),
      editor: person.eventEditor,
      mayAdd: mayAddEvent(env, person),
      book: () => allow(env, email, 'event', DAILY_EVENT_LIMIT),
    });
  }

  // Seeing and deleting your own entries works even while contributions are closed.
  if (method === 'GET' && path === '/api/mine') return mine(env, email);
  const remove = /^\/api\/mine\/(\d+)\/delete$/.exec(path);
  if (method === 'POST' && remove) return removeMine(env, email, Number(remove[1]));

  if (method === 'POST' && path === '/api/submissions') return submit(request, env, person);
  const own = /^\/api\/submissions\/(\d+)\/files$/.exec(path);
  if (method === 'POST' && own) return upload(request, url, env, person, Number(own[1]));

  if (path.startsWith('/api/admin/')) {
    if (!person.admin) return json({ error: 'forbidden' }, 403);
    if (method === 'GET' && path === '/api/admin/submissions') return adminList(url, env);
    const file = /^\/api\/admin\/files\/(\d+)$/.exec(path);
    if (method === 'GET' && file) return adminFile(env, Number(file[1]));
    const one = /^\/api\/admin\/submissions\/(\d+)$/.exec(path);
    if (method === 'POST' && one) return adminAction(request, env, Number(one[1]));
  }
  return json({ error: 'not-found' }, 404);
}

/* ---------- The calendar feed ---------- */

/**
 * /events.ics, made now: the built list of event files and official dates (/events-base.json),
 * plus the events in the database. If anything goes wrong, the copy made when the site was built.
 */
async function calendarNow(request: Request, env: Env) {
  try {
    if (!env.DB) throw new Error('no database');
    const baseReply = await env.ASSETS.fetch(new Request(new URL('/events-base.json', request.url)));
    if (!baseReply.ok) throw new Error(`base ${baseReply.status}`);
    const base = (await baseReply.json()) as { site: { name: string; shortName: string; url: string }; events: FeedEvent[]; dates: FeedDate[] };
    const live = cleanList(await (await publicEvents(request, env)).json());
    if (!live) throw new Error('list');
    const replaced = new Set(live.replaced);
    const events: FeedEvent[] = [
      ...base.events.filter((e) => !replaced.has(e.uid)),
      ...live.events.map((e) => ({ ...e, uid: `db-${e.id}`, url: liveEventUrl(e.id) })),
    ];
    return new Response(calendarFeed(base.site, events, base.dates), {
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    });
  } catch (error) {
    console.error('calendar feed', error instanceof Error ? error.message : 'unknown');
    return env.ASSETS.fetch(request);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === '/events.ics' && request.method === 'GET') return calendarNow(request, env);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, url, env);
    } catch (error) {
      // Log only the kind of error: never emails or what people wrote.
      console.error('api error', url.pathname, error instanceof Error ? error.name : 'unknown');
      return json({ error: 'server' }, 500);
    }
  },
  async scheduled(_event: unknown, env: Env) {
    if (env.DB && env.SESSION_SECRET) await cleanUp(env);
  },
};
