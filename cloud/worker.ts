/**
 * Cloud saves (DESIGN §16, 3.27.0): a Cloudflare Worker with a D1 database, on its own workers.dev address on
 * Aviel's account. Deployed from his machine with `npm run cloud:deploy` (`scripts/cloud.ts`).
 *
 * There are no accounts. A save is filed under the SHA-256 of a recovery code the phone made, so the code itself never
 * reaches the server, and only someone who has it can read or write that save. Kept for each: the latest, and one copy
 * a day for the last `COPY_DAYS` days. Each write says which version it follows (`If-Match`), so a phone that's behind
 * another is told instead of writing over it.
 *
 *   GET    /v1/saves/:id               the latest save (ETag, X-Saved-At)
 *   PUT    /v1/saves/:id               a new latest; `If-Match: <etag>`, or `If-None-Match: *` for the first
 *   GET    /v1/saves/:id/copies        the day's copies: [{ day, savedAt }]
 *   GET    /v1/saves/:id/copies/:day   one of them
 *   DELETE /v1/saves/:id               everything kept for it
 *   GET    /privacy                    the privacy policy
 *
 * No dependencies; the database is reached through the small `Db` interface D1 already fits, so it's tested in Node.
 */
import { PRIVACY_HTML } from './privacy.ts';

/** Days of copies kept, as on the phone (Aviel, 2026-12-02: the last 3 days). */
export const COPY_DAYS = 3;
/** The biggest save taken. A long game's is a few tens of KB. */
export const MAX_SAVE = 2_000_000;

/** As much of D1's API as this uses. */
export interface Db {
  prepare(sql: string): Statement;
}
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Env {
  DB: Db;
}

const SCHEMA = 'CREATE TABLE IF NOT EXISTS saves (id TEXT NOT NULL, slot TEXT NOT NULL, body TEXT NOT NULL, etag TEXT NOT NULL, saved_at INTEGER NOT NULL, PRIMARY KEY (id, slot))';
const LATEST = 'latest';
const ID = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, If-Match, If-None-Match',
  'Access-Control-Expose-Headers': 'ETag, X-Saved-At',
  'Access-Control-Max-Age': '86400',
};

function reply(status: number, body: unknown = null, headers: Record<string, string> = {}): Response {
  const text = body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
  const type = typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json';
  return new Response(text, { status, headers: { ...CORS, ...(text === null ? {} : { 'Content-Type': type }), ...headers } });
}

/** A save as this takes it: JSON with a version and a seed, as the game writes them. */
export function looksLikeSave(text: string): boolean {
  try {
    const s = JSON.parse(text) as { version?: unknown; seed?: unknown } | null;
    return !!s && typeof s === 'object' && typeof s.version === 'number' && typeof s.seed === 'string';
  } catch {
    return false;
  }
}

/** The day a time falls on, in UTC: the name of that day's copy. */
export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

let ready: Db | undefined;
async function schema(db: Db): Promise<void> {
  if (ready === db) return;
  await db.prepare(SCHEMA).run();
  ready = db;
}

export async function handle(request: Request, env: Env, now: number = Date.now(), newTag: () => string = () => crypto.randomUUID()): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return reply(204);
  if (url.pathname === '/privacy' && request.method === 'GET') return new Response(PRIVACY_HTML, { headers: { ...CORS, 'Content-Type': 'text/html; charset=utf-8' } });
  if (url.pathname === '/' && request.method === 'GET') return reply(200, 'The Depot: cloud saves.');
  const m = /^\/v1\/saves\/([^/]+)(?:\/copies(?:\/([^/]+))?)?\/?$/.exec(url.pathname);
  if (!m) return reply(404, { error: 'not found' });
  const id = m[1]!;
  if (!ID.test(id)) return reply(400, { error: 'bad id' });
  const copies = url.pathname.includes('/copies');
  const day = m[2];
  await schema(env.DB);
  const db = env.DB;

  if (copies) {
    if (request.method !== 'GET') return reply(405, { error: 'method' });
    if (day === undefined) {
      const { results } = await db.prepare('SELECT slot, saved_at FROM saves WHERE id = ? AND slot != ? ORDER BY slot DESC').bind(id, LATEST).all<{ slot: string; saved_at: number }>();
      return reply(200, results.map((r) => ({ day: r.slot, savedAt: r.saved_at })));
    }
    if (!DAY.test(day)) return reply(400, { error: 'bad day' });
    const row = await db.prepare('SELECT body, etag, saved_at FROM saves WHERE id = ? AND slot = ?').bind(id, day).first<{ body: string; etag: string; saved_at: number }>();
    return row ? reply(200, row.body, { 'Content-Type': 'application/json', ETag: row.etag, 'X-Saved-At': String(row.saved_at) }) : reply(404, { error: 'none' });
  }

  if (request.method === 'GET') {
    const row = await db.prepare('SELECT body, etag, saved_at FROM saves WHERE id = ? AND slot = ?').bind(id, LATEST).first<{ body: string; etag: string; saved_at: number }>();
    return row ? reply(200, row.body, { 'Content-Type': 'application/json', ETag: row.etag, 'X-Saved-At': String(row.saved_at) }) : reply(404, { error: 'none' });
  }

  if (request.method === 'DELETE') {
    await db.prepare('DELETE FROM saves WHERE id = ?').bind(id).run();
    return reply(204);
  }

  if (request.method === 'PUT') {
    const body = await request.text();
    if (body.length > MAX_SAVE) return reply(413, { error: 'too big' });
    if (!looksLikeSave(body)) return reply(400, { error: 'not a save' });
    const ifMatch = request.headers.get('If-Match');
    const ifNone = request.headers.get('If-None-Match');
    const etag = newTag();
    let changes: number;
    if (ifNone === '*') {
      ({
        meta: { changes },
      } = await db.prepare('INSERT OR IGNORE INTO saves (id, slot, body, etag, saved_at) VALUES (?, ?, ?, ?, ?)').bind(id, LATEST, body, etag, now).run());
    } else if (ifMatch) {
      ({
        meta: { changes },
      } = await db.prepare('UPDATE saves SET body = ?, etag = ?, saved_at = ? WHERE id = ? AND slot = ? AND etag = ?').bind(body, etag, now, id, LATEST, ifMatch).run());
    } else return reply(428, { error: 'say which version this follows' });
    if (changes === 0) {
      // Another phone wrote since: say which version is there now.
      const there = await db.prepare('SELECT etag, saved_at FROM saves WHERE id = ? AND slot = ?').bind(id, LATEST).first<{ etag: string; saved_at: number }>();
      return reply(412, { error: 'behind', etag: there?.etag ?? null, savedAt: there?.saved_at ?? null });
    }
    // Today's copy is the day's last; the oldest go.
    const today = dayOf(now);
    await db.prepare('INSERT OR REPLACE INTO saves (id, slot, body, etag, saved_at) VALUES (?, ?, ?, ?, ?)').bind(id, today, body, etag, now).run();
    const keep = dayOf(now - (COPY_DAYS - 1) * 86_400_000);
    await db.prepare('DELETE FROM saves WHERE id = ? AND slot != ? AND slot < ?').bind(id, LATEST, keep).run();
    return reply(200, { etag, savedAt: now }, { ETag: etag });
  }

  return reply(405, { error: 'method' });
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
};
