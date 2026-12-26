// Attack and behaviour tests for worker/index.ts. Run with `npm test`.
// The server runs here against an in-memory database and a pretend Google: nothing online is touched.
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url);
const worker = (await import(new URL('worker/index.ts', root))).default;
const { submissionFile } = await import(new URL('src/lib/submissionFile.ts', root));
const { CONTRIBUTIONS } = await import(new URL('src/config/contributions.ts', root));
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

// Pretend Google: the "code" is the email that signs in.
let claimsOverride = {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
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
await check('login asks Google for email only, with this site as the return address', async () => {
  const url = new URL((await call('/api/auth/login')).headers.get('location'));
  assert.equal(url.searchParams.get('scope'), 'openid email');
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
await check('institute accounts must be organisation-managed; admin sign-in is short', async () => {
  claimsOverride = { hd: undefined };
  const refused = await signIn('old@college.test');
  assert.equal(sessionOf(refused), undefined);
  assert.match(refused.headers.get('location'), /error=unmanaged/);
  assert.ok(sessionOf(await signIn('editor@example.test', '/review/')));
  claimsOverride = {};
  const age = async (email) => (await signIn(email)).headers.getSetCookie().find((c) => c.startsWith('fk_session=')).match(/Max-Age=(\d+)/)[1];
  assert.equal(await age('editor@example.test'), String(12 * 3600));
  assert.equal(await age('one@college.test'), String(7 * 86400));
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
  const ago = (hours) => Math.floor(Date.now() / 1000) - hours * 3600;
  for (const iat of [undefined, ago(13)]) {
    assert.equal((await call('/api/admin/submissions', { cookie: await made('editor@example.test', iat) })).status, 401);
  }
  assert.equal((await call('/api/admin/submissions', { cookie: await made('editor@example.test', ago(11)) })).status, 200);
  assert.equal((await call('/api/mine', { cookie: await made('plain@college.test', undefined) })).status, 200);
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

console.log(`\n${passed} checks passed`);
