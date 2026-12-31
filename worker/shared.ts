/** Small things both halves of the server use: index.ts (seniors) and events.ts (clubs). */

// Just the parts of Cloudflare's database that are used here.
export interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
}
export interface Database { prepare(sql: string): Statement }

export const DAY = 86_400;
export const now = () => Math.floor(Date.now() / 1000);

/** `cookies` are whole Set-Cookie values. There can be more than one. */
export const json = (data: unknown, status = 200, cookies: string[] = []) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(data), { status, headers });
};

// Removes control characters, keeping ordinary new lines. Also removes the hidden characters that
// reverse the direction of text, which can disguise a name or a link.
export const clean = (value: unknown) =>
  typeof value === 'string'
    ? value.replace(/\r\n?/g, '\n').replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ').trim()
    : '';
