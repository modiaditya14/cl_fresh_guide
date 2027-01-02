// Attack and behaviour tests for worker/index.ts. Run with `npm test`.
// The server runs here against an in-memory database and a pretend Google: nothing online is touched.
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url);
const { fresherEnding } = await import(new URL('src/lib/fresher.ts', root));
// Who is a fresher depends on the date, so the run happens as if on one fixed day.
const realNow = Date.now;
let skew = Date.UTC(2026, 11, 31, 6) - realNow();
Date.now = () => realNow() + skew;
const FRESH = fresherEnding(new Date(Date.now()));
const OLDER = String((Number(FRESH) + 99) % 100).padStart(2, '0');
const worker = (await import(new URL('worker/index.ts', root))).default;
const { submissionFile } = await import(new URL('src/lib/submissionFile.ts', root));
const { CONTRIBUTIONS } = await import(new URL('src/config/contributions.ts', root));
const { EVENT_SUBMISSIONS } = await import(new URL('src/config/events.ts', root));
const { checkEvent, eventMarkdown } = await import(new URL('src/lib/eventFile.ts', root));
const sign = async (secret, kind, data, seconds) => {
  const body = Buffer.from(JSON.stringify({ iat: Math.floor(Date.now() / 1000), ...data, kind, exp: Math.floor(Date.now() / 1000) + seconds })).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
};

const sqlite = new DatabaseSync(':memory:');
const statement = (sql, values = []) => ({
  bind: (...v) => statement(sql, v),
  run: async () => sqlite.prepare(sql).run(...values),
  all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
  first: async () => sqlite.prepare(sql).get(...values) ?? null,
});
const env = {
  DB: { prepare: (sql) => statement(sql) },
  GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret',
  SESSION_SECRET: 'x'.repeat(40), ADMIN_EMAILS: 'editor@example.test', ALLOWED_EMAIL_DOMAINS: 'college.test',
  ASSETS: { fetch: async () => new Response('static page') },
};

// Events are published from the database now: nothing may ever go to GitHub.
const githubCalls = [];
// Pretend Google: the "code" is the email that signs in.
let claimsOverride = {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.github.com/')) { githubCalls.push(String(url)); throw new Error('GitHub must never be called'); }
  if (String(url) !== 'https://oauth2.googleapis.com/token') return realFetch(url, init);
  const email = new URLSearchParams(init.body).get('code');
  const claims = { iss: 'https://accounts.google.com', aud: 'test-client', exp: Date.now() / 1000 + 600, email, email_verified: true, hd: email.split('@')[1], ...claimsOverride };
  return Response.json({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` });
};

CONTRIBUTIONS.open = true; // the checks below start switched on
const O = 'https://site.test';
const call = (path, { method = 'GET', cookie, origin = method === 'POST' ? O : undefined, body } = {}, e = env) =>
  worker.fetch(new Request(O + path, { method, body: body && (typeof body === 'string' ? body : JSON.stringify(body)), headers: { ...(cookie && { Cookie: cookie }), ...(origin && { Origin: origin }) } }), e);
const sessionOf = (reply) => reply.headers.getSetCookie().find((c) => c.startsWith('fk_session='))?.split(';')[0];
async function signIn(email, next = '/contribute/') {
  const start = await call(`/api/auth/login?next=${encodeURIComponent(next)}`);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const stateCookie = start.headers.getSetCookie()[0].split(';')[0];
  return call(`/api/auth/callback?code=${encodeURIComponent(email)}&state=${state}`, { cookie: stateCookie });
}
let passed = 0;
const check = async (name, fn) => { await fn(); passed++; console.log('ok', name); };
const entry = { code: 'ma 101', title: 'Engineering Mathematics-I', semester: '1', branch: 'Civil', batch: '2025', name: '', covers: '', consent: true, assessed: '', help: '',
  mistakes: '<script>alert(1)</script>\n# not a heading\n![x](https://evil.test/p.png) [y](javascript:alert(1))\n---\n```\n    indented' };

await check('unconfigured: says so, and nothing else works', async () => {
  const bare = { ASSETS: env.ASSETS };
  assert.deepEqual(await (await call('/api/me', {}, bare)).json(), {
    configured: false,
    missing: ['DB', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SESSION_SECRET (missing or under 32 characters)'],
  });
  const short = await (await call('/api/me', {}, { ...env, SESSION_SECRET: 'private-but-short' })).json();
  assert.deepEqual(short.missing, ['SESSION_SECRET (missing or under 32 characters)']);
  assert.ok(!JSON.stringify(short).includes('private-but-short'));
  assert.equal((await call('/api/submissions', { method: 'POST', body: entry }, bare)).status, 503);
});
await check('signed out: cannot submit or read', async () => {
  assert.equal((await call('/api/submissions', { method: 'POST', body: entry })).status, 401);
  assert.equal((await call('/api/admin/submissions')).status, 401);
});
await check('login asks Google for email and picture, with this site as the return address', async () => {
  const url = new URL((await call('/api/auth/login')).headers.get('location'));
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  assert.equal(url.searchParams.get('redirect_uri'), `${O}/api/auth/callback`);
});
await check('wrong domain, lookalike domain, unverified email, wrong audience: no session', async () => {
  for (const email of ['a@gmail.test', 'a@evilcollege.test', 'a@college.test.evil']) {
    const reply = await signIn(email);
    assert.equal(sessionOf(reply), undefined);
    assert.match(reply.headers.get('location'), /error=domain/);
  }
  for (const override of [{ email_verified: false }, { aud: 'other' }, { exp: 1 }, { iss: 'https://evil.test' }]) {
    claimsOverride = override;
    assert.equal(sessionOf(await signIn('a@college.test')), undefined);
  }
  claimsOverride = {};
});
await check('empty domain list: only the admin gets in', async () => {
  const closed = { ...env, ALLOWED_EMAIL_DOMAINS: '' };
  const good = sessionOf(await signIn('senior@college.test'));
  assert.deepEqual(await (await call('/api/me', { cookie: good }, closed)).json(), { configured: true, signedIn: false });
});
await check('state mismatch and open redirect are refused', async () => {
  assert.match((await call('/api/auth/callback?code=a@college.test&state=zzz')).headers.get('location'), /error=signin/);
  const reply = await signIn('a@college.test', 'https://evil.test/');
  assert.equal(reply.headers.get('location'), `${O}/contribute/`);
});
const senior = sessionOf(await signIn('senior@college.test'));
const editor = sessionOf(await signIn('editor@example.test', '/review/'));
await check('forged, expired and wrong-kind cookies are refused', async () => {
  const forged = `fk_session=${Buffer.from(JSON.stringify({ email: 'editor@example.test', kind: 'session', exp: 9e9 })).toString('base64url')}.abc`;
  const wrongKey = `fk_session=${await sign('y'.repeat(40), 'session', { email: 'editor@example.test' }, 60)}`;
  const expired = `fk_session=${await sign(env.SESSION_SECRET, 'session', { email: 'editor@example.test' }, -5)}`;
  const wrongKind = `fk_session=${await sign(env.SESSION_SECRET, 'state', { email: 'editor@example.test' }, 60)}`;
  const genuine = `fk_session=${await sign(env.SESSION_SECRET, 'session', { email: 'editor@example.test' }, 60)}`;
  assert.equal((await call('/api/admin/submissions', { cookie: genuine })).status, 200);
  for (const cookie of [forged, wrongKey, expired, wrongKind]) assert.equal((await call('/api/admin/submissions', { cookie })).status, 401);
});
await check('cross-origin and origin-less POSTs are refused', async () => {
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, origin: 'https://evil.test', body: entry })).status, 403);
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, origin: '', body: entry })).status, 403);
});
await check('bad input is named', async () => {
  for (const [patch, field] of [[{ code: '../x' }, 'code'], [{ semester: '11' }, 'semester'], [{ consent: 'on' }, 'consent'], [{ mistakes: '' }, 'mistakes'], [{ help: 'a'.repeat(4001) }, 'help'], [{ branch: 'b'.repeat(61) }, 'branch'], [{ files: 4 }, 'files']]) {
    const reply = await call('/api/submissions', { method: 'POST', cookie: senior, body: { ...entry, ...patch } });
    assert.equal(reply.status, 400);
    assert.equal((await reply.json()).field, field);
  }
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, body: 'null' })).status, 400);
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, body: '{' })).status, 400);
});
await check('submit, and a normal senior cannot use admin addresses', async () => {
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, body: entry })).status, 201);
  for (const [path, method] of [['/api/admin/submissions', 'GET'], ['/api/admin/submissions/1', 'POST']]) {
    assert.equal((await call(path, { method, cookie: senior, body: method === 'POST' ? { action: 'delete' } : undefined })).status, 403);
  }
});
let row;
await check('editor lists, approves, finds it under approved', async () => {
  [row] = (await (await call('/api/admin/submissions', { cookie: editor })).json()).submissions;
  assert.equal(row.email, 'senior@college.test');
  assert.equal(row.data.code, 'MA-101');
  assert.equal((await call(`/api/admin/submissions/${row.id}`, { method: 'POST', cookie: editor, body: { action: 'approve' } })).status, 200);
  assert.equal((await (await call('/api/admin/submissions?status=approved', { cookie: editor })).json()).submissions.length, 1);
  assert.equal((await (await call('/api/admin/submissions', { cookie: editor })).json()).submissions.length, 0);
});
await check('generated file has no email and no live HTML or links', async () => {
  const file = submissionFile(row.data, row.id, 'ma-101', '2026-12-24');
  assert.equal(file.path, 'src/content/experiences/en/ma-101-2025-1.md');
  assert.ok(!file.content.includes('senior@'));
  assert.ok(!file.content.includes('<script'));
  assert.ok(!file.content.includes('name:'));
});
await check('daily limit, then delete', async () => {
  for (let i = 0; i < 9; i++) assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, body: entry })).status, 201);
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: senior, body: entry })).status, 429);
  await call(`/api/admin/submissions/${row.id}`, { method: 'POST', cookie: editor, body: { action: 'delete' } });
  assert.equal((await (await call('/api/admin/submissions?status=approved', { cookie: editor })).json()).submissions.length, 0);
});
const b64 = (text) => Buffer.from(text).toString('base64');
const pdf = b64('%PDF-1.7\nnotes');
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
const put = (id, body, cookie = senior2, name = 'My Notes_(v2) [x].pdf', e = env) =>
  call(`/api/submissions/${id}/files?name=${encodeURIComponent(name)}`, { method: 'POST', cookie, body }, e);
const senior2 = sessionOf(await signIn('two@college.test'));
const other = sessionOf(await signIn('three@college.test'));
const send = async (cookie = senior2, patch = {}) => call('/api/submissions', { method: 'POST', cookie, body: { ...entry, branch: '', files: 2, ...patch } });
let id;
await check('entry without a branch: id returned, consent version saved', async () => {
  const reply = await send();
  assert.equal(reply.status, 201);
  ({ id } = await reply.json());
  const saved = JSON.parse(sqlite.prepare('SELECT data FROM submissions WHERE id = ?').get(id).data);
  assert.equal(saved.consent, CONTRIBUTIONS.consentVersion);
  assert.equal(saved.files, 2);
  const made = submissionFile(saved, id, 'ma-101', '2026-12-26').content;
  assert.ok(!made.includes('branch:'));
  const fresh = submissionFile({ ...saved, code: 'EE-305' }, id, undefined, '2026-12-26').content;
  assert.ok(!fresh.includes('branch:') && fresh.includes('A senior (2025 batch)'));
});
await check('files: only your own fresh entry, only PDF or JPEG, within size', async () => {
  assert.equal((await put(id, pdf, other)).status, 429);
  assert.equal((await put(id, pdf, '')).status, 401);
  assert.equal((await put(999, pdf)).status, 429);
  for (const bad of [b64('<svg onload=alert(1)>'), b64('<html>'), '', 'JVBERi0!!!!', pdf + 'A']) assert.equal((await put(id, bad)).status, 400, bad);
  const huge = 'JVBERi0x' + 'A'.repeat(Math.ceil(CONTRIBUTIONS.maxFileBytes / 3) * 4);
  assert.equal((await put(id, huge)).status, 413);
  const justOver = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(CONTRIBUTIONS.maxFileBytes - 4)]).toString('base64');
  assert.equal((await put(id, justOver)).status, 413);
  const exact = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(CONTRIBUTIONS.maxFileBytes - 5)]).toString('base64');
  assert.equal((await put(id, exact)).status, 201);
});
await check('files: at most 3 an entry, safe names', async () => {
  assert.equal((await put(id, pdf)).status, 201);
  assert.equal((await put(id, jpg, senior2, '../../etc/<b>.HEIC')).status, 201);
  assert.equal((await put(id, pdf)).status, 429);
  const names = sqlite.prepare('SELECT name, size FROM files ORDER BY id').all();
  assert.deepEqual(names.map((f) => f.name), ['file.pdf', 'my-notes-v2-x.pdf', 'etc-b.jpg'].map((n, i) => (i === 0 ? 'my-notes-v2-x.pdf' : n)));
  assert.equal(names[0].size, CONTRIBUTIONS.maxFileBytes);
  assert.equal(names[2].size, 7);
});
await check('files: daily limit per person, store limit, and no late uploads', async () => {
  let total = 3;
  while (total < 10) {
    const next = (await (await send()).json()).id;
    for (let i = 0; i < 3 && total < 10; i++, total++) assert.equal((await put(next, pdf)).status, 201);
  }
  const extra = (await (await send()).json()).id;
  assert.equal((await put(extra, pdf)).status, 429);
  const mine = (await (await send(other)).json()).id;
  sqlite.prepare("INSERT INTO files (submission_id, created_at, name, kind, size, data) VALUES (-1, 0, 'x', 'pdf', 300000000, '')").run();
  assert.equal((await put(mine, pdf, other)).status, 429);
  sqlite.prepare('DELETE FROM files WHERE submission_id = -1').run();
  sqlite.prepare('UPDATE submissions SET created_at = created_at - 4000 WHERE id = ?').run(mine);
  assert.equal((await put(mine, pdf, other)).status, 429);
});
await check('files: admin sees and downloads, others cannot, delete removes them', async () => {
  const list = (await (await call('/api/admin/submissions', { cookie: editor })).json()).submissions;
  const mine = list.find((s) => s.id === id);
  assert.equal(mine.files.length, 3);
  assert.ok(!('data' in mine.files[0]));
  const got = await (await call(`/api/admin/files/${mine.files[1].id}`, { cookie: editor })).json();
  assert.equal(got.data, pdf);
  assert.equal((await call(`/api/admin/files/${mine.files[1].id}`, { cookie: senior2 })).status, 403);
  assert.equal((await call(`/api/admin/files/${mine.files[1].id}`)).status, 401);
  await call(`/api/admin/submissions/${id}`, { method: 'POST', cookie: editor, body: { action: 'delete' } });
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM files WHERE submission_id = ?').get(id).n, 0);
});
await check('60 entries at once: the daily limit still holds', async () => {
  const eager = sessionOf(await signIn('eager@college.test'));
  const replies = await Promise.all(Array.from({ length: 60 }, () => send(eager, { files: 0 })));
  assert.equal(replies.filter((r) => r.status === 201).length, 10);
});
await check('switched off: seniors refused, admin can still test', async () => {
  CONTRIBUTIONS.open = false;
  assert.equal((await send(other)).status, 403);
  assert.equal((await put(1, pdf, other)).status, 403);
  assert.equal((await (await call('/api/me', { cookie: other })).json()).open, false);
  assert.equal((await send(editor)).status, 201);
  assert.equal((await (await call('/api/me', { cookie: editor })).json()).open, true);
  CONTRIBUTIONS.open = true;
});
await check('other addresses are the static site; unknown api is 404', async () => {
  assert.equal((await call('/subjects/')).status, 200);
  assert.equal((await call('/api/nope', { cookie: senior })).status, 404);
});
await check('institute accounts must be organisation-managed; everyone gets 60 days', async () => {
  claimsOverride = { hd: undefined };
  const refused = await signIn('old@college.test');
  assert.equal(sessionOf(refused), undefined);
  assert.match(refused.headers.get('location'), /error=unmanaged/);
  assert.ok(sessionOf(await signIn('editor@example.test', '/review/')));
  claimsOverride = {};
  const age = async (email) => (await signIn(email)).headers.getSetCookie().find((c) => c.startsWith('fk_session=')).match(/Max-Age=(\d+)/)[1];
  assert.equal(await age('editor@example.test'), String(60 * 86400));
  assert.equal(await age('one@college.test'), String(60 * 86400));
});

const owner = sessionOf(await signIn('owner@college.test'));
const stranger = sessionOf(await signIn('stranger@college.test'));
const mine = async (cookie) => (await (await call('/api/mine', { cookie })).json()).entries;
const remove = (id, cookie) => call(`/api/mine/${id}/delete`, { method: 'POST', cookie });
const decide = (id, action) => call(`/api/admin/submissions/${id}`, { method: 'POST', cookie: editor, body: { action } });
const make = async (cookie) => {
  const { id } = await (await send(cookie, { files: 1 })).json();
  assert.equal((await put(id, pdf, cookie)).status, 201);
  return id;
};
const count = (table, column, id) => sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(id).n;

await check('your entries: only yours; deleting removes files; approved becomes a removal request', async () => {
  const a = await make(owner);
  const b = await make(owner);
  assert.deepEqual((await mine(owner)).map((e) => e.id), [b, a]);
  assert.ok(!JSON.stringify(await mine(owner)).includes('owner@'));
  assert.equal((await mine(stranger)).length, 0);
  assert.equal((await remove(a, stranger)).status, 404);
  assert.equal((await call('/api/mine')).status, 401);
  assert.equal((await call(`/api/mine/${a}/delete`, { method: 'POST', cookie: owner, origin: 'https://evil.test' })).status, 403);
  assert.equal((await remove(a, owner)).status, 200);
  assert.equal(count('submissions', 'id', a) + count('files', 'submission_id', a), 0);
  await decide(b, 'approve');
  await remove(b, owner);
  await remove(b, owner);
  assert.equal((await mine(owner))[0].status, 'withdraw');
  const asked = (await (await call('/api/admin/submissions?status=withdraw', { cookie: editor })).json()).submissions;
  assert.deepEqual(asked.map((e) => e.id), [b]);
});

await check('a deleted or withdrawn entry cannot be approved', async () => {
  const racer = sessionOf(await signIn('racer@college.test'));
  const gone = await make(racer);
  await remove(gone, racer);
  assert.equal((await decide(gone, 'approve')).status, 409);
  const approved = await make(racer);
  await decide(approved, 'approve');
  await remove(approved, racer);
  assert.equal((await decide(approved, 'approve')).status, 409);
  assert.equal((await mine(racer))[0].status, 'withdraw');
});

await check('approval remembers only a real kind; a removal request loses its files on schedule', async () => {
  const kinds = sessionOf(await signIn('kinds@college.test'));
  const [a, b] = [await make(kinds), await make(kinds)];
  const as = (id, kind) => call(`/api/admin/submissions/${id}`, { method: 'POST', cookie: editor, body: { action: 'approve', kind } });
  const kindOfRow = (id) => JSON.parse(sqlite.prepare('SELECT data FROM submissions WHERE id = ?').get(id).data).kind;
  await as(a, 'subject');
  await as(b, '../../etc');
  assert.equal(kindOfRow(a), 'subject');
  assert.equal(kindOfRow(b), null);
  await remove(a, kinds);
  sqlite.prepare("UPDATE submissions SET data = json_set(data, '$.decided', 0) WHERE id = ?").run(a);
  await worker.scheduled({}, env);
  assert.equal(count('files', 'submission_id', a), 0);
  assert.equal(count('submissions', 'id', a), 1);
});

await check('never-reviewed entries go after 180 days; a new EMAIL_SECRET loses nothing', async () => {
  const slow = sessionOf(await signIn('slow@college.test'));
  const [stale, waiting, kept] = [await make(slow), await make(slow), await make(slow)];
  const created = (id, days) => sqlite.prepare('UPDATE submissions SET created_at = ? WHERE id = ?').run(Math.floor(Date.now() / 1000) - days * 86400, id);
  created(stale, 181);
  created(waiting, 179);
  await decide(kept, 'approve');
  sqlite.prepare("UPDATE submissions SET data = json_set(data, '$.decided', 0) WHERE id = ?").run(kept);
  await worker.scheduled({}, env); // scrambled with SESSION_SECRET
  assert.equal(count('submissions', 'id', stale) + count('files', 'submission_id', stale), 0);
  assert.equal(count('submissions', 'id', waiting), 1);
  const later = { ...env, EMAIL_SECRET: 'z'.repeat(64) };
  const seen = (await (await call('/api/mine', { cookie: slow }, later)).json()).entries.map((e) => e.id);
  assert.deepEqual(seen, [kept, waiting]);
});

await check('one clean-up run stays under the free plan\'s 50 queries, and later runs finish the job', async () => {
  const add = sqlite.prepare("INSERT INTO submissions (email, created_at, status, data) VALUES ('old@college.test', 1, 'approved', '{\"decided\":0}')");
  for (let i = 0; i < 70; i++) add.run();
  const left = () => sqlite.prepare("SELECT COUNT(*) AS n FROM submissions WHERE email = 'old@college.test'").get().n;
  let queries = 0;
  const counted = { ...env, DB: { prepare: (sql) => { queries++; return env.DB.prepare(sql); } } };
  await worker.scheduled({}, counted);
  assert.ok(queries <= 50, `${queries} queries`);
  assert.equal(left(), 40);
  await worker.scheduled({}, env);
  await worker.scheduled({}, env);
  assert.equal(left(), 0);
});

await check('an old or undated editor cookie no longer works; a senior one still does', async () => {
  const made = async (email, iat) => `fk_session=${await sign(env.SESSION_SECRET, 'session', { email, iat }, 7 * 86400)}`;
  const ago = (days) => Math.floor(Date.now() / 1000) - days * 86400;
  for (const iat of [undefined, ago(31)]) {
    assert.equal((await call('/api/admin/submissions', { cookie: await made('editor@example.test', iat) })).status, 401);
  }
  assert.equal((await call('/api/admin/submissions', { cookie: await made('editor@example.test', ago(29)) })).status, 200);
  assert.equal((await call('/api/mine', { cookie: await made('plain@college.test', ago(20)) })).status, 200);
  assert.equal((await call('/api/mine', { cookie: await made('plain@college.test', undefined) })).status, 401);
});

await check('text-reversing characters are removed, Hindi joiners stay', async () => {
  const writer = sessionOf(await signIn('writer@college.test'));
  const reply = await call('/api/submissions', { method: 'POST', cookie: writer, body: { ...entry, name: 'A\u202egnp\u2066.exe', help: 'क\u200d and x\u200cy' } });
  const data = JSON.parse(sqlite.prepare('SELECT data FROM submissions WHERE id = ?').get((await reply.json()).id).data);
  assert.equal(data.name, 'Agnp.exe');
  assert.equal(data.help, 'क\u200d and x\u200cy');
});

await check('the clean-up removes files left without an entry', async () => {
  sqlite.prepare("INSERT INTO files (submission_id, created_at, name, kind, size, data) VALUES (999999, 1, 'a.pdf', 'pdf', 1, 'x')").run();
  await worker.scheduled({}, env);
  assert.equal(count('files', 'submission_id', 999999), 0);
});

await check('deleting does not reset the daily limit', async () => {
  const looper = sessionOf(await signIn('looper@college.test'));
  for (let i = 0; i < 10; i++) await remove((await (await send(looper, { files: 0 })).json()).id, looper);
  assert.equal((await send(looper, { files: 0 })).status, 429);
});

await check('clean-up: rejected go after 30 days; approved lose email and files after 90, and can still be withdrawn', async () => {
  const cleaner = sessionOf(await signIn('cleaner@college.test'));
  const [rejected, fresh, approved] = [await make(cleaner), await make(cleaner), await make(cleaner)];
  await decide(rejected, 'reject');
  await decide(fresh, 'reject');
  await decide(approved, 'approve');
  const age = (id, days) => sqlite.prepare("UPDATE submissions SET data = json_set(data, '$.decided', ?) WHERE id = ?")
    .run(Math.floor(Date.now() / 1000) - days * 86400, id);
  age(rejected, 31);
  age(fresh, 29);
  age(approved, 89);
  await worker.scheduled({}, env);
  assert.equal(count('submissions', 'id', rejected) + count('files', 'submission_id', rejected), 0);
  assert.equal(count('submissions', 'id', fresh), 1);
  assert.equal(count('files', 'submission_id', approved), 1);
  age(approved, 91);
  await worker.scheduled({}, env);
  const { email } = sqlite.prepare('SELECT email FROM submissions WHERE id = ?').get(approved);
  assert.match(email, /^h:/);
  assert.equal(count('files', 'submission_id', approved), 0);
  assert.ok((await mine(cleaner)).some((e) => e.id === approved));
  const listed = (await (await call('/api/admin/submissions?status=approved', { cookie: editor })).json()).submissions;
  assert.equal(listed.find((e) => e.id === approved).email, '');
});

await check('the editor can page back past the newest 100', async () => {
  const add = sqlite.prepare("INSERT INTO submissions (email, created_at, status, data) VALUES ('x', 1, 'rejected', '{}')");
  for (let i = 0; i < 130; i++) add.run();
  const page = async (before = '') => (await (await call(`/api/admin/submissions?status=rejected${before}`, { cookie: editor })).json());
  const first = await page();
  assert.equal(first.submissions.length, 100);
  assert.equal(first.more, true);
  const second = await page(`&before=${first.submissions.at(-1).id}`);
  assert.ok(second.submissions.length >= 30 && !second.more);
  assert.ok(second.submissions[0].id < first.submissions.at(-1).id);
});

/* ---------- Events from clubs ---------- */

EVENT_SUBMISSIONS.open = true;
const staff = { ...env, EVENT_EDITOR_EMAILS: 'Clubs-Editor@college.test' };
const as = (cookie, path, method = 'GET', body, e = staff) => call(path, { method, cookie, body }, e);
const signInTo = async (email) => {
  const start = await call('/api/auth/login?next=/events/add/', {}, staff);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  return call(`/api/auth/callback?code=${email}&state=${state}`, { cookie: start.headers.getSetCookie()[0].split(';')[0] }, staff);
};
const club = sessionOf(await signInTo('club@college.test'));
const eventsEditorReply = await signInTo('clubs-editor@college.test');
const eventsEditor = sessionOf(eventsEditorReply);
const note = { message: 'Robo meet this Saturday, LT1. Call Ravi 98765 43210', consent: true };
const fields = { title: 'Robotics "Meet": <script> रोबोट', date: '2027-01-16', startTime: '17:30', endTime: '19:00', venue: 'LT1', place: 'en/lt-1', organiser: 'Robotics Club', endDate: '' };
const sendEvent = async (patch = {}, cookie = club) => as(cookie, '/api/events', 'POST', { ...note, ...patch });
const newEvent = async (patch, cookie) => (await (await sendEvent(patch, cookie)).json()).id;
const judge = (id, body, cookie = eventsEditor, e = staff) => as(cookie, `/api/events/review/${id}`, 'POST', body, e);
const listed = async (status = 'pending', cookie = eventsEditor) => (await (await as(cookie, `/api/events/review?status=${status}`)).json()).events;
const rowOf = (id) => sqlite.prepare('SELECT * FROM events WHERE id = ?').get(id);

await check('events: sign-in returns to the club page; an event editor is recognised', async () => {
  assert.equal(eventsEditorReply.headers.get('location'), `${O}/events/add/`);
  const me = await (await as(eventsEditor, '/api/me')).json();
  assert.deepEqual([me.eventEditor, me.admin, me.eventsOpen], [true, false, true]);
  assert.equal((await (await as(club, '/api/me')).json()).eventEditor, false);
});
await check('events: an event editor never sees seniors\' entries; others cannot review events', async () => {
  for (const [path, method] of [['/api/admin/submissions', 'GET'], ['/api/admin/files/1', 'GET'], ['/api/admin/submissions/1', 'POST']]) {
    assert.equal((await as(eventsEditor, path, method, method === 'POST' ? { action: 'delete' } : undefined)).status, 403);
  }
  for (const [path, method] of [['/api/events/review', 'GET'], ['/api/events/review/1/poster', 'GET'], ['/api/events/review/1', 'POST']]) {
    assert.equal((await as(club, path, method, method === 'POST' ? { action: 'delete' } : undefined)).status, 403);
    assert.equal((await as('', path, method, method === 'POST' ? {} : undefined)).status, 401);
  }
  assert.equal((await as(editor, '/api/events/review')).status, 200);
  assert.equal((await call('/api/events', { method: 'POST', cookie: club, origin: 'https://evil.test', body: note }, staff)).status, 403);
});
await check('events: needs a message or a JPEG, consent and sensible hints', async () => {
  for (const [patch, field] of [[{ message: '' }, 'message'], [{ message: 'a'.repeat(4001) }, 'message'], [{ consent: false }, 'consent'], [{ image: pdf }, 'image'], [{ image: '/9j/!' }, 'image'], [{ date: '2027-02-30' }, 'date'], [{ time: '6pm' }, 'time'], [{ venue: 'v'.repeat(81) }, 'venue']]) {
    const reply = await sendEvent(patch);
    assert.equal(reply.status, 400, field);
    assert.equal((await reply.json()).field, field);
  }
  assert.equal((await sendEvent({ image: '/9j/' + 'A'.repeat(1_000_000) })).status, 413);
});
let first, poster;
await check('events: saved, listed without the poster, poster fetched on its own', async () => {
  first = await newEvent({ date: '2027-01-16', time: '17:30' });
  poster = await newEvent({ message: '', image: jpg });
  const rows = await listed();
  assert.deepEqual(rows.map((r) => [r.id, r.poster]), [[first, false], [poster, true]]);
  assert.ok(!('image' in rows[1]));
  assert.equal((await (await as(eventsEditor, `/api/events/review/${poster}/poster`)).json()).image, jpg);
});
await check('events: bad details leave it waiting', async () => {
  for (const [patch, field] of [[{ title: 'ab' }, 'title'], [{ date: '2027-13-01' }, 'date'], [{ endDate: '2027-01-15' }, 'endDate'], [{ startTime: '25:00' }, 'startTime'], [{ endTime: '17:00' }, 'endTime'], [{ organiser: '' }, 'organiser'], [{ place: '../x' }, 'place'], [{ venue: '' }, 'venue']]) {
    const reply = await judge(first, { action: 'approve', event: { ...fields, ...patch } });
    assert.equal(reply.status, 400, field);
    assert.equal((await reply.json()).field, field);
  }
  assert.equal(rowOf(first).status, 'pending');
});
// A new sender each time, so the ten-a-day limit never gets in the way.
let senders = 0;
const someone = async () => sessionOf(await signInTo(`sender${senders++}@college.test`));
const published = async (e = staff) => {
  const reply = await call('/api/events/public', {}, e);
  assert.equal(reply.status, 200);
  return { reply, list: await reply.json() };
};
await check('events: approving publishes to everyone, with nothing from the message or the sender', async () => {
  assert.deepEqual((await published()).list.events.filter((e) => e.id === String(first)), []);
  assert.equal((await judge(first, { action: 'approve', event: { ...fields, extra: 'x' } })).status, 200);
  const { reply, list } = await published();
  assert.match(reply.headers.get('cache-control'), /^public, max-age=60$/);
  const mine = list.events.find((e) => e.id === String(first));
  assert.deepEqual(mine, { ...checkEvent(fields).event, id: String(first) });
  assert.equal(typeof list.at, 'number');
  const text = JSON.stringify(list);
  for (const secret of ['club@', '98765', 'Ravi', 'extra']) assert.ok(!text.includes(secret), secret);
  assert.equal(rowOf(first).status, 'approved');
  assert.equal(JSON.parse(rowOf(first).data).keep, 'normal');
  assert.equal((await judge(first, { action: 'approve', event: fields })).status, 409);
  assert.deepEqual(githubCalls, []);
});
await check('events: anyone can read the published list, signed in or not; it needs only the database', async () => {
  assert.equal((await call('/api/events/public', {}, { ...staff, GOOGLE_CLIENT_ID: '' })).status, 200);
  assert.equal((await call('/api/events/public', {}, { ASSETS: env.ASSETS })).status, 503);
});
await check('events: two taps at once publish once', async () => {
  const id = await newEvent({}, await someone());
  const replies = await Promise.all([1, 2].map(() => judge(id, { action: 'approve', event: { ...fields, title: 'Chess' } })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await published()).list.events.filter((e) => e.id === String(id)).length, 1);
});
await check('events: a change or cancellation keeps the same page, and the old version leaves the list', async () => {
  const change = await newEvent({ message: 'Cancelled, sorry' }, await someone());
  assert.equal((await judge(change, { action: 'approve', updates: first, event: { ...fields, date: '2027-01-23', cancelled: true }, keep: 'long' })).status, 200);
  const list = (await published()).list.events;
  const now = list.filter((e) => e.id === String(first));
  assert.equal(now.length, 1);
  assert.deepEqual([now[0].date, now[0].cancelled], ['2027-01-23', true]);
  assert.ok(!list.some((e) => e.id === String(change)));
  assert.equal(rowOf(first).status, 'replaced');
  assert.deepEqual([rowOf(first).message, rowOf(first).image], ['', '']);
  assert.equal(JSON.parse(rowOf(change).data).keep, 'long');
  const late = await newEvent({}, await someone());
  assert.equal((await judge(late, { action: 'approve', updates: first, event: fields })).status, 409);
  assert.equal(rowOf(late).status, 'pending');
  // A second change finds the page through the newer version.
  const again = await newEvent({ message: 'Back on' }, await someone());
  assert.equal((await judge(again, { action: 'approve', updates: change, event: fields })).status, 200);
  assert.deepEqual((await published()).list.events.filter((e) => e.id === String(first)).map((e) => e.cancelled), [undefined]);
  assert.equal(JSON.parse(rowOf(again).data).keep, 'long');
});
await check('events: the editor can fix a published event, keep it longer and add a note; nobody else can', async () => {
  const id = await newEvent({}, await someone());
  await judge(id, { action: 'approve', event: { ...fields, title: 'Debate' } });
  assert.equal((await judge(id, { action: 'edit', event: { ...fields, title: 'Debate final', venue: 'LT2' }, keep: 'persistent', note: '  Moved to   LT2 ' })).status, 200);
  const shown = (await published()).list.events.find((e) => e.id === String(id));
  assert.deepEqual([shown.title, shown.venue, shown.liveNote], ['Debate final', 'LT2', 'Moved to LT2']);
  assert.equal(JSON.parse(rowOf(id).data).keep, 'persistent');
  assert.equal((await judge(id, { action: 'edit', event: { ...fields, title: 'x' } })).status, 400);
  assert.equal((await judge(id, { action: 'edit', event: fields, note: 'n'.repeat(141) })).status, 400);
  assert.equal((await judge(id, { action: 'edit', event: fields }, club)).status, 403);
  const waiting = await newEvent({}, await someone());
  assert.equal((await judge(waiting, { action: 'edit', event: fields })).status, 409);
  // Anything other than the two longer choices keeps it the usual time.
  assert.equal((await judge(id, { action: 'edit', event: fields, keep: 'forever' })).status, 200);
  assert.equal(JSON.parse(rowOf(id).data).keep, 'normal');
});
await check('events: an event published as a file stays out of the list until it is edited; then the file is left out', async () => {
  const id = await newEvent({}, await someone());
  sqlite.prepare("UPDATE events SET status = 'approved', data = json_set(data, '$.event', json(?), '$.path', ?) WHERE id = ?")
    .run(JSON.stringify(checkEvent({ ...fields, title: 'Old file event' }).event), 'src/content/events/2027-01-16-old-file-event-3.md', id);
  let list = (await published()).list;
  assert.ok(!list.events.some((e) => e.id === String(id)));
  assert.ok(!list.replaced.includes('2027-01-16-old-file-event-3'));
  assert.equal((await judge(id, { action: 'edit', event: { ...fields, title: 'Old file event, moved' } })).status, 200);
  list = (await published()).list;
  assert.equal(list.events.find((e) => e.id === String(id)).replaces, '2027-01-16-old-file-event-3');
  assert.ok(list.replaced.includes('2027-01-16-old-file-event-3'));
  assert.equal(JSON.parse(rowOf(id).data).path, undefined);
});
await check('events: deleting a published event takes it off the list; a half-finished old publish can still be approved', async () => {
  const gone = await newEvent({}, await someone());
  await judge(gone, { action: 'approve', event: { ...fields, title: 'Gone soon' } });
  assert.equal((await judge(gone, { action: 'delete' })).status, 200);
  assert.ok(!(await published()).list.events.some((e) => e.id === String(gone)));
  const stuck = await newEvent({}, await someone());
  sqlite.prepare("UPDATE events SET status = 'publishing' WHERE id = ?").run(stuck);
  assert.ok((await listed()).some((r) => r.id === stuck));
  assert.equal((await judge(stuck, { action: 'approve', event: { ...fields, title: 'Retried' } })).status, 200);
});
await check('events: the calendar feed adds the database events, leaves out replaced files, and falls back to the built copy', async () => {
  const base = {
    site: { name: 'FreshKit', shortName: 'FreshKit', url: 'https://site.test' },
    events: [
      { uid: '2027-01-16-old-file-event-3', title: 'Old file event', date: '2027-01-16', startTime: '17:30', venue: 'LT1', organiser: 'Robotics Club', url: '/events/2027-01-16-old-file-event-3/' },
      { uid: 'kept-file', title: 'Kept, file', date: '2027-02-01', startTime: '10:00', venue: 'SB', organiser: 'Acad', url: '/events/kept-file/' },
    ],
    dates: [{ uid: 'mid-sem', title: 'Mid-term exams', date: '2027-03-01', endDate: '2027-03-06', source: 'https://example.test' }],
  };
  const assets = { fetch: async (request) => new URL(request.url).pathname === '/events-base.json' ? Response.json(base) : new Response('built copy') };
  const reply = await call('/events.ics', {}, { ...staff, ASSETS: assets });
  assert.match(reply.headers.get('content-type'), /^text\/calendar/);
  const feed = await reply.text();
  assert.ok(feed.includes('SUMMARY:Old file event\\, moved'));
  assert.ok(!feed.includes('UID:2027-01-16-old-file-event-3@'));
  assert.ok(feed.includes('UID:kept-file@site.test'));
  assert.ok(feed.includes(`UID:db-${first}@site.test`));
  assert.ok(feed.includes('DTSTART;VALUE=DATE:20270301') && feed.includes('DTEND;VALUE=DATE:20270307'));
  assert.ok(!feed.includes('Gone soon'));
  const quiet = console.error;
  console.error = () => {};
  assert.equal(await (await call('/events.ics', {}, { ASSETS: assets })).text(), 'built copy');
  console.error = quiet;
});
await check('events: your own list shows status; only waiting or rejected ones can be deleted', async () => {
  const sender = sessionOf(await signInTo('band@college.test'));
  const [a, b] = [await newEvent({ message: 'Jam on Friday' }, sender), await newEvent({ message: 'Open mic' }, sender)];
  await judge(b, { action: 'approve', event: { ...fields, title: 'Open mic night' } });
  const own = (await (await as(sender, '/api/events/mine')).json()).events;
  assert.deepEqual(own.map((e) => [e.id, e.status, e.title]), [[b, 'approved', 'Open mic night'], [a, 'pending', 'Jam on Friday']]);
  assert.ok(!JSON.stringify(own).includes('band@'));
  assert.equal((await as(club, `/api/events/mine/${a}/delete`, 'POST')).status, 404);
  assert.equal((await as(sender, `/api/events/mine/${b}/delete`, 'POST')).status, 404);
  assert.equal((await as(sender, `/api/events/mine/${a}/delete`, 'POST')).status, 200);
  assert.equal(rowOf(a), undefined);
});
await check('events: "open to all" is kept only when it is a real yes', async () => {
  assert.equal(checkEvent({ ...fields, openToAll: true }).event.openToAll, true);
  assert.equal(checkEvent({ ...fields, openToAll: 'true' }).event.openToAll, undefined);
  assert.match(eventMarkdown(checkEvent({ ...fields, openToAll: true }).event), /\nstatus: published\nopenToAll: true\n---/);
  assert.ok(!eventMarkdown(checkEvent(fields).event).includes('openToAll'));
});
await check('events: the clash check shows other clubs only when, where and who, for one day', async () => {
  const sender = sessionOf(await signInTo('quiz@college.test'));
  const id = await newEvent({ message: 'Quiz night, call 98765 43210', date: '2027-03-03', time: '18:00', endTime: '20:00', venue: 'LT2', club: 'Quiz Club', open: true }, sender);
  assert.equal(JSON.parse(rowOf(id).data).open, true);
  assert.equal(JSON.parse(rowOf(id).data).endTime, '20:00');
  const reply = await as(club, '/api/events/busy?date=2027-03-03');
  assert.equal(reply.status, 200);
  const text = await reply.text();
  assert.deepEqual(JSON.parse(text).events, [{ time: '18:00', endTime: '20:00', venue: 'LT2', club: 'Quiz Club' }]);
  for (const secret of ['quiz@', '98765', 'Quiz night']) assert.ok(!text.includes(secret), secret);
  assert.deepEqual((await (await as(club, '/api/events/busy?date=2027-03-04')).json()).events, []);
  assert.equal((await as(club, '/api/events/busy?date=tomorrow')).status, 400);
  assert.equal((await as('', '/api/events/busy?date=2027-03-03')).status, 401);
  assert.equal((await sendEvent({ endTime: '25:00' })).status, 400);
  // Once decided, it is no longer waiting.
  await judge(id, { action: 'reject' });
  assert.deepEqual((await (await as(club, '/api/events/busy?date=2027-03-03')).json()).events, []);
});
await check('events: switched off, only event editors can send; ten a day each', async () => {
  EVENT_SUBMISSIONS.open = false;
  assert.equal((await sendEvent()).status, 403);
  assert.equal((await (await as(club, '/api/me')).json()).eventsOpen, false);
  assert.equal((await sendEvent({}, eventsEditor)).status, 201);
  EVENT_SUBMISSIONS.open = true;
  const busy = sessionOf(await signInTo('busy@college.test'));
  for (let i = 0; i < 10; i++) assert.equal((await sendEvent({}, busy)).status, 201);
  assert.equal((await sendEvent({}, busy)).status, 429);
});
await check('events: clean-up drops messages after 30 days, old rows later', async () => {
  const [kept, used, rejected, unread, over] = [await newEvent(), await newEvent({ image: jpg }, eventsEditor), await newEvent({}, eventsEditor), await newEvent({}, eventsEditor), await newEvent({}, eventsEditor)];
  await judge(used, { action: 'approve', event: { ...fields, title: 'Next year', date: '2099-01-01' } });
  await judge(over, { action: 'approve', event: { ...fields, title: 'Long gone', date: '2020-01-01' } });
  await judge(rejected, { action: 'reject' });
  const long = Math.floor(Date.now() / 1000) - 31 * 86400;
  for (const id of [used, rejected]) sqlite.prepare("UPDATE events SET data = json_set(data, '$.decided', ?) WHERE id = ?").run(long, id);
  sqlite.prepare('UPDATE events SET created_at = ? WHERE id = ?').run(Math.floor(Date.now() / 1000) - 91 * 86400, unread);
  await worker.scheduled({}, staff);
  assert.equal(rowOf(kept).status, 'pending');
  assert.deepEqual([rowOf(used).message, rowOf(used).image], ['', '']);
  for (const id of [rejected, unread, over]) assert.equal(rowOf(id), undefined, String(id));
});
await check('events: published ones go 3 months after they end, or 1 or 2 years when kept longer', async () => {
  const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const publish = async (title, date, keep) => {
    const id = await newEvent({}, await someone());
    await judge(id, { action: 'approve', event: { ...fields, title, date }, keep });
    return id;
  };
  const rows = [
    await publish('Normal, 80 days', ago(80)), await publish('Normal, 100 days', ago(100)),
    await publish('Long, 300 days', ago(300), 'long'), await publish('Long, 400 days', ago(400), 'long'),
    await publish('Persistent, 700 days', ago(700), 'persistent'), await publish('Persistent, 800 days', ago(800), 'persistent'),
  ];
  await worker.scheduled({}, staff);
  assert.deepEqual(rows.map((id) => !!rowOf(id)), [true, false, true, false, true, false]);
});

/* ---------- Staying signed in, freshers and drafts ---------- */

const DAYS = 86400;
const seconds = () => Math.floor(Date.now() / 1000);
/** A session cookie for someone who signed in with Google `days` ago. */
const aged = async (email, days, extra = {}) =>
  `fk_session=${await sign(env.SESSION_SECRET, 'session', { email, auth: seconds() - Math.round(days * DAYS), ...extra }, 60 * DAYS)}`;
const meAs = async (cookie, e = env) => (await call('/api/me', { cookie }, e)).json();
const setCookie = (reply, name) => reply.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
const maxAge = (reply, name) => Number(setCookie(reply, name).match(/Max-Age=(\d+)/)[1]);
const authOf = (cookie) => JSON.parse(Buffer.from(cookie.split('=')[1].split('.')[0], 'base64url').toString()).auth;

await check('freshers are told apart by how the email ends; listed editors never are', async () => {
  for (const [email, fresher] of [[`x.cse${FRESH}@college.test`, true], [`X.CSE${FRESH}+tag@college.test`, true], [`x${FRESH}y@college.test`, false], [`x.cse${OLDER}@college.test`, false], [`x+${FRESH}@college.test`, false]]) {
    assert.equal((await meAs(sessionOf(await signIn(email)))).fresher, fresher, email);
  }
  const listed = { ...env, ADMIN_EMAILS: `boss.cse${FRESH}@college.test`, EVENT_EDITOR_EMAILS: `club.cse${FRESH}@college.test` };
  for (const email of [`boss.cse${FRESH}@college.test`, `club.cse${FRESH}@college.test`]) assert.equal((await meAs(await aged(email, 1), listed)).fresher, false, email);
});

await check('sign-in also sets a marker the pages can read, which gives no access', async () => {
  for (const [email, role] of [[`y.cse${FRESH}@college.test`, 'fresher'], [`y.cse${OLDER}@college.test`, 'senior']]) {
    const reply = await signIn(email, '/');
    assert.equal(reply.headers.get('location'), `${O}/`);
    assert.ok(setCookie(reply, 'fk_role').startsWith(`fk_role=${role};`));
    assert.ok(!setCookie(reply, 'fk_role').includes('HttpOnly'));
    assert.ok(setCookie(reply, 'fk_session').includes('HttpOnly'));
    assert.equal(maxAge(reply, 'fk_role'), maxAge(reply, 'fk_session'));
  }
  assert.equal((await call('/api/mine', { cookie: 'fk_role=senior' })).status, 401);
  const leftover = await call('/api/me', { cookie: 'fk_role=senior' });
  assert.equal(maxAge(leftover, 'fk_role'), 0);
  assert.equal((await call('/api/me')).headers.getSetCookie().length, 0);
});

await check('sign-in returns to the home pages; other sites are still refused', async () => {
  for (const next of ['/', '/seniors/']) assert.equal((await signIn('z@college.test', next)).headers.get('location'), `${O}${next}`);
  for (const next of ['//evil.test', '//evil.test/', '/\\evil.test', '/seniors//evil.test', '/subjects/']) {
    assert.equal((await signIn('z@college.test', next)).headers.get('location'), `${O}/contribute/`, next);
  }
});

await check('freshers cannot send entries, files or events', async () => {
  const fresher = sessionOf(await signIn(`new.cse${FRESH}@college.test`));
  const me = await meAs(fresher, staff);
  assert.deepEqual([me.open, me.eventsOpen], [false, false]);
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: fresher, body: entry })).status, 403);
  assert.equal((await put(1, pdf, fresher)).status, 403);
  assert.equal((await as(fresher, '/api/events', 'POST', note)).status, 403);
  assert.equal((await as(fresher, '/api/events/busy?date=2027-03-03')).status, 403);
});
await check('after the first semester, the newest batch can share and sees both sides', async () => {
  const before = skew;
  skew = Date.UTC(2028, 0, 2) - realNow();
  const reply = await signIn(`later.cse${FRESH}@college.test`, '/');
  assert.ok(setCookie(reply, 'fk_role').startsWith('fk_role=all;'));
  const later = sessionOf(reply);
  const me = await meAs(later);
  assert.deepEqual([me.role, me.fresher, me.open], ['all', false, true]);
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: later, body: entry })).status, 201);
  skew = before;
});

await check('asking who you are renews the sign-in, but not past a year', async () => {
  const reply = await call('/api/me', { cookie: await aged('senior@college.test', 100) });
  assert.equal(maxAge(reply, 'fk_session'), 60 * DAYS);
  assert.ok(Math.abs(authOf(sessionOf(reply)) - (seconds() - 100 * DAYS)) <= 5, 'renewal keeps the time of the Google sign-in');
  const late = await call('/api/me', { cookie: await aged('senior@college.test', 355) });
  assert.ok(Math.abs(maxAge(late, 'fk_session') - 10 * DAYS) <= 5);
  assert.deepEqual(await meAs(await aged('senior@college.test', 366)), { configured: true, signedIn: false });
  // A cookie from before renewal: its "iat" was the Google sign-in.
  const old = `fk_session=${await sign(env.SESSION_SECRET, 'session', { email: 'senior@college.test', iat: seconds() - 3 * DAYS }, 4 * DAYS)}`;
  assert.ok(Math.abs(authOf(sessionOf(await call('/api/me', { cookie: old }))) - (seconds() - 3 * DAYS)) <= 5);
});

await check('reviewing needs a Google sign-in from the last 30 days, however often it is renewed', async () => {
  const listed = { ...env, ADMIN_EMAILS: 'boss@college.test' };
  const stale = await aged('boss@college.test', 31);
  const reply = await call('/api/me', { cookie: stale }, listed);
  const me = await reply.json();
  assert.deepEqual([me.signedIn, me.admin, me.eventEditor, me.stale], [true, false, false, true]);
  for (const cookie of [stale, sessionOf(reply)]) {
    assert.equal((await call('/api/admin/submissions', { cookie }, listed)).status, 403);
    assert.equal((await call('/api/events/review', { cookie }, listed)).status, 403);
  }
  const recent = await aged('boss@college.test', 29);
  assert.equal((await meAs(recent, listed)).stale, false);
  assert.equal((await call('/api/admin/submissions', { cookie: recent }, listed)).status, 200);
  // Outside the institute there is nothing left to do, so they are signed out.
  assert.deepEqual(await meAs(await aged('editor@example.test', 31)), { configured: true, signedIn: false });
});

await check('signing out clears the sign-in cookies', async () => {
  const reply = await call('/api/auth/logout', { method: 'POST', cookie: senior });
  assert.deepEqual([maxAge(reply, 'fk_session'), maxAge(reply, 'fk_role'), maxAge(reply, 'fk_pic')], [0, 0, 0]);
});

await check('the Google picture is kept in the cookies and survives renewal, never in the database', async () => {
  const picture = 'https://lh3.googleusercontent.com/a/ACg8ocJ_x-1=s96-c';
  claimsOverride = { picture };
  const reply = await signIn('face@college.test', '/');
  claimsOverride = {};
  assert.ok(setCookie(reply, 'fk_pic').startsWith(`fk_pic=${picture};`));
  assert.ok(!setCookie(reply, 'fk_pic').includes('HttpOnly'));
  const renewed = await call('/api/me', { cookie: sessionOf(reply) });
  assert.ok(setCookie(renewed, 'fk_pic').startsWith(`fk_pic=${picture};`));
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  for (const { name } of tables) assert.ok(!JSON.stringify(sqlite.prepare(`SELECT * FROM "${name}"`).all()).includes('googleusercontent'), name);
});

await check('a missing or odd picture address is dropped, and clears the one before', async () => {
  for (const picture of [undefined, 7, 'http://lh3.googleusercontent.com/a/x', 'https://evil.test/a.png', 'https://googleusercontent.com.evil.test/x',
    'https://evil.test/.googleusercontent.com/x', 'https://lh3.googleusercontent.com/a; Domain=evil.test', 'https://lh3.googleusercontent.com/a\r\nSet-Cookie: x=1',
    `https://lh3.googleusercontent.com/${'a'.repeat(500)}`]) {
    claimsOverride = { picture };
    const reply = await signIn('face@college.test', '/');
    assert.ok(setCookie(reply, 'fk_pic').startsWith('fk_pic=;'), String(picture));
    assert.equal(maxAge(reply, 'fk_pic'), 0);
  }
  claimsOverride = {};
});

const readDraft = async (cookie) => (await call('/api/draft', { cookie })).json();
const saveDraft = (cookie, at, draft, e = env) => call('/api/draft', { method: 'POST', cookie, body: { at, draft } }, e);
const writer1 = await aged('draft.one@college.test', 1);
const writer2 = await aged('draft.two@college.test', 1);
const start = Date.now() - 1000;

await check('drafts: saved per person, under a scrambled email, and only known fields', async () => {
  assert.deepEqual(await readDraft(writer1), { at: 0, draft: null });
  assert.equal((await saveDraft(writer1, start, { mistakes: 'Skipped the labs', code: 'x'.repeat(50), consent: 'on', evil: 'x' })).status, 200);
  const saved = await readDraft(writer1);
  assert.equal(saved.at, start);
  assert.equal(saved.draft.mistakes, 'Skipped the labs');
  assert.equal(saved.draft.code.length, 12);
  assert.ok(!('consent' in saved.draft) && !('evil' in saved.draft));
  assert.deepEqual(await readDraft(writer2), { at: 0, draft: null });
  assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM drafts').all()).includes('@'));
  assert.equal((await call('/api/draft')).status, 401);
  assert.equal((await call('/api/draft', { method: 'POST', cookie: writer1, origin: 'https://evil.test', body: { at: start, draft: null } })).status, 403);
});

await check('drafts: the newest edit wins, and clearing is remembered', async () => {
  await saveDraft(writer1, start - 5000, { mistakes: 'older' });
  assert.equal((await readDraft(writer1)).draft.mistakes, 'Skipped the labs');
  await saveDraft(writer1, start + 500, null);
  assert.deepEqual(await readDraft(writer1), { at: start + 500, draft: null });
  await saveDraft(writer1, start + 100, { mistakes: 'from a device left open' });
  assert.equal((await readDraft(writer1)).draft, null);
  await saveDraft(writer1, Date.now() + 10 * 365 * DAYS * 1000, { mistakes: 'fast clock' });
  assert.ok((await readDraft(writer1)).at <= Date.now() + 60_000);
});

await check('drafts: bad input is refused, and only those who may send can save text', async () => {
  for (const [at, draft] of [[0, {}], ['1', {}], [start, 'text'], [start, []], [start, undefined]]) {
    assert.equal((await saveDraft(writer2, at, draft)).status, 400);
  }
  assert.equal((await saveDraft(writer2, start, { mistakes: 'a'.repeat(40_000) })).status, 413);
  const fresher = await aged(`d.cse${FRESH}@college.test`, 1);
  assert.equal((await saveDraft(fresher, start, { mistakes: 'no' })).status, 403);
  assert.equal((await saveDraft(fresher, start, null)).status, 200);
  CONTRIBUTIONS.open = false;
  assert.equal((await saveDraft(writer2, start, { mistakes: 'no' })).status, 403);
  assert.equal((await saveDraft(writer2, start, null)).status, 200);
  CONTRIBUTIONS.open = true;
});

await check('drafts: untouched ones go after 180 days', async () => {
  const [idle, busy] = [await aged('idle@college.test', 1), await aged('busy.draft@college.test', 1)];
  await saveDraft(idle, Date.now() - 181 * DAYS * 1000, { mistakes: 'long ago' });
  await saveDraft(busy, Date.now() - 179 * DAYS * 1000, { mistakes: 'not yet' });
  await worker.scheduled({}, env);
  assert.deepEqual(await readDraft(idle), { at: 0, draft: null });
  assert.equal((await readDraft(busy)).draft.mistakes, 'not yet');
});

await check('a file is enough without any writing, and its description is optional', async () => {
  const sender = sessionOf(await signIn('fileonly@college.test'));
  const bare = { ...entry, mistakes: '', files: 1 };
  for (const [patch, note] of [[{}, ''], [{ note: '  Mid-sem   notes ' }, 'Mid-sem notes'], [{ note: 'x', files: 0, help: 'Ask around' }, '']]) {
    const reply = await call('/api/submissions', { method: 'POST', cookie: sender, body: { ...bare, ...patch } });
    assert.equal(reply.status, 201);
    const saved = JSON.parse(sqlite.prepare('SELECT data FROM submissions WHERE id = ?').get((await reply.json()).id).data);
    assert.equal(saved.note, note);
  }
  assert.equal((await call('/api/submissions', { method: 'POST', cookie: sender, body: { ...bare, note: 'n'.repeat(301) } })).status, 400);
  assert.ok(submissionFile({ ...entry, code: 'MA-101', batch: 2025, mistakes: '', note: '<b>Notes</b>' }, 1, 'ma-101', '2027-01-01').content.includes('**About the files**\n\n&lt;b&gt;Notes'));
});

await check('only event editors get the marker that shows them "Add an event"', async () => {
  const markerFor = async (email) => (await signIn(email)).headers.getSetCookie().find((c) => c.startsWith('fk_editor='));
  assert.match(await markerFor('editor@example.test'), /^fk_editor=1; .*Max-Age=[1-9]/);
  assert.match(await markerFor('plain@college.test'), /^fk_editor=; .*Max-Age=0/);
});

console.log(`\n${passed} checks passed`);
