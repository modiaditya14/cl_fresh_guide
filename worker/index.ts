/**
 * The small server behind senior sign-in and submissions. It only answers /api/*.
 * Every other address is the normal static site.
 *
 * How it works, in plain words:
 * - "Sign in" sends the senior to Google, and Google sends them back with a one-time code.
 * - We swap the code for their email, check it's an institute address, and give their
 *   browser a signed cookie that lasts a week. We never see or store a password.
 * - What they submit waits in a database. Nothing from that database appears on the
 *   site: the editor approves an entry, copies it into a Markdown file, and commits it.
 *
 * Settings come from Cloudflare (see SIGNIN_SETUP.md), never from this file.
 */

// Just the parts of Cloudflare's database that are used here.
interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
}
interface Database { prepare(sql: string): Statement }

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB?: Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** A long random string that signs the sign-in cookie. */
  SESSION_SECRET?: string;
  /** Comma-separated. These people can approve submissions. */
  ADMIN_EMAILS?: string;
  /** Comma-separated, e.g. the part after @ in an institute email. Empty = only admins can sign in. */
  ALLOWED_EMAIL_DOMAINS?: string;
}

const SESSION_COOKIE = 'fk_session';
const STATE_COOKIE = 'fk_state';
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const DAILY_LIMIT = 10;
const MAX_BODY = 40_000;

const list = (value = '') => value.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
const now = () => Math.floor(Date.now() / 1000);

/** The settings sign-in still needs, shown by /api/me to help with setup. Names only: never add a value. */
const missingSettings = (env: Env) =>
  [
    !env.DB && 'DB',
    !env.GOOGLE_CLIENT_ID && 'GOOGLE_CLIENT_ID',
    !env.GOOGLE_CLIENT_SECRET && 'GOOGLE_CLIENT_SECRET',
    (env.SESSION_SECRET?.length ?? 0) < 32 && 'SESSION_SECRET (missing or under 32 characters)',
  ].filter(Boolean);
const isAdmin = (env: Env, email: string) => list(env.ADMIN_EMAILS).includes(email);
const maySignIn = (env: Env, email: string) =>
  isAdmin(env, email) || list(env.ALLOWED_EMAIL_DOMAINS).includes(email.split('@')[1] ?? '');

/* ---------- Signed cookies ---------- */

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

/** `kind` stops one sort of cookie being passed off as another. */
async function sign(secret: string, kind: string, data: Record<string, unknown>, seconds: number) {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify({ ...data, kind, exp: now() + seconds })));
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

async function signedInEmail(request: Request, env: Env) {
  const session = await verify(env.SESSION_SECRET!, 'session', readCookie(request, SESSION_COOKIE));
  // Checked on every request, so removing a domain also signs those people out.
  return session && maySignIn(env, session.email) ? (session.email as string) : null;
}

/* ---------- Replies ---------- */

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

function redirect(to: string, cookies: string[] = []) {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

/** Only our own two pages, so the sign-in link can't be used to send people elsewhere. */
const safeNext = (next: string | null) =>
  next && /^\/(contribute|review)\/(\?subject=[a-z0-9-]+)?$/.test(next) ? next : '/contribute/';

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
    scope: 'openid email',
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

  const session = await sign(env.SESSION_SECRET!, 'session', { email }, SESSION_SECONDS);
  return redirect(new URL(next, url.origin).href, [clear, cookie(SESSION_COOKIE, session, SESSION_SECONDS)]);
}

/* ---------- Submissions ---------- */

/** Creates the table the first time, so there's no separate database setup step. */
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
  return env.DB!;
}

// Removes control characters, keeping ordinary new lines.
const clean = (value: unknown) =>
  typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ').trim() : '';

/** Returns the tidied entry, or the name of the field that's wrong. */
function checkSubmission(body: any): { data: Record<string, string | number> } | { field: string } {
  const code = /^([a-z]{2,5})[\s-]?(\d{3}[a-z]?)$/i.exec(clean(body?.code));
  if (!code) return { field: 'code' };
  const data: Record<string, string | number> = { code: `${code[1]}-${code[2]}`.toUpperCase() };

  for (const [field, min, max] of [['title', 3, 120], ['branch', 2, 60], ['name', 0, 60]] as const) {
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
  if (!data.mistakes && !data.assessed && !data.help) return { field: 'mistakes' };
  if (body.consent !== true) return { field: 'consent' };
  return { data };
}

async function submit(request: Request, env: Env, email: string) {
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

  const db = await database(env);
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE email = ? AND created_at > ?')
    .bind(email, now() - 86_400).first<{ n: number }>();
  if ((recent?.n ?? 0) >= DAILY_LIMIT) return json({ error: 'limit' }, 429);

  await db.prepare('INSERT INTO submissions (email, created_at, data) VALUES (?, ?, ?)')
    .bind(email, now(), JSON.stringify(checked.data)).run();
  return json({ ok: true }, 201);
}

async function adminList(url: URL, env: Env) {
  const status = url.searchParams.get('status') ?? 'pending';
  const db = await database(env);
  const { results } = await db.prepare('SELECT id, email, created_at, status, data FROM submissions WHERE status = ? ORDER BY created_at DESC LIMIT 200')
    .bind(status).all<{ data: string }>();
  return json({ submissions: results.map((row) => ({ ...row, data: JSON.parse(row.data) })) });
}

async function adminAction(request: Request, env: Env, id: number) {
  const { action } = (await request.json().catch(() => ({}))) as { action?: string };
  const db = await database(env);
  if (action === 'delete') await db.prepare('DELETE FROM submissions WHERE id = ?').bind(id).run();
  else if (action === 'approve' || action === 'reject') {
    await db.prepare('UPDATE submissions SET status = ? WHERE id = ?').bind(action === 'approve' ? 'approved' : 'rejected', id).run();
  } else return json({ error: 'invalid' }, 400);
  return json({ ok: true });
}

/* ---------- Routing ---------- */

async function api(request: Request, url: URL, env: Env) {
  const path = url.pathname;
  const method = request.method;

  const missing = missingSettings(env);
  if (missing.length) {
    return path === '/api/me' ? json({ configured: false, missing }) : json({ error: 'not-set-up' }, 503);
  }

  // Anything that changes something must come from our own pages.
  if (method === 'POST' && request.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);

  if (method === 'GET' && path === '/api/auth/login') return login(url, env);
  if (method === 'GET' && path === '/api/auth/callback') return callback(request, url, env);
  if (method === 'POST' && path === '/api/auth/logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) });

  const email = await signedInEmail(request, env);
  if (method === 'GET' && path === '/api/me') {
    return json(email ? { configured: true, signedIn: true, email, admin: isAdmin(env, email) } : { configured: true, signedIn: false });
  }
  if (!email) return json({ error: 'signed-out' }, 401);

  if (method === 'POST' && path === '/api/submissions') return submit(request, env, email);

  if (path.startsWith('/api/admin/')) {
    if (!isAdmin(env, email)) return json({ error: 'forbidden' }, 403);
    if (method === 'GET' && path === '/api/admin/submissions') return adminList(url, env);
    const one = /^\/api\/admin\/submissions\/(\d+)$/.exec(path);
    if (method === 'POST' && one) return adminAction(request, env, Number(one[1]));
  }
  return json({ error: 'not-found' }, 404);
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, url, env);
    } catch (error) {
      // Log only the kind of error: never emails or what people wrote.
      console.error('api error', url.pathname, error instanceof Error ? error.name : 'unknown');
      return json({ error: 'server' }, 500);
    }
  },
};
