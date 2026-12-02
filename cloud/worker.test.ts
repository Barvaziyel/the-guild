import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { COPY_DAYS, dayOf, handle, looksLikeSave, type Db, type Statement } from './worker.ts';

/** D1, played by Node's SQLite. */
function sqliteDb(): Db {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string, values: unknown[] = []): Statement => ({
    bind: (...v) => statement(sql, v),
    first: async <T>() => (db.prepare(sql).get(...(values as never[])) as T | undefined) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...(values as never[])) as T[] }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...(values as never[])).changes) } }),
  });
  return { prepare: (sql) => statement(sql) };
}

const ID = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const DAY_MS = 86_400_000;
const T = Date.UTC(2026, 11, 2, 12);
const save = (n: number) => JSON.stringify({ version: 44, seed: 's', n });

function api(db: Db) {
  let tags = 0;
  const call = (method: string, path: string, opts: { body?: string; headers?: Record<string, string>; now?: number } = {}) =>
    handle(new Request(`https://the-depot.test${path}`, { method, body: opts.body, headers: opts.headers }), { DB: db }, opts.now ?? T, () => `tag${++tags}`);
  return { call };
}

describe('the cloud saves server (§16, 3.27.0)', () => {
  test('a first save, then each next one follows the version it knew', async () => {
    const { call } = api(sqliteDb());
    assert.equal((await call('GET', `/v1/saves/${ID}`)).status, 404);
    const first = await call('PUT', `/v1/saves/${ID}`, { body: save(1), headers: { 'If-None-Match': '*' } });
    assert.equal(first.status, 200);
    const { etag } = (await first.json()) as { etag: string };
    const got = await call('GET', `/v1/saves/${ID}`);
    assert.equal(got.headers.get('ETag'), etag);
    assert.equal(got.headers.get('X-Saved-At'), String(T));
    assert.equal(await got.text(), save(1));
    const next = await call('PUT', `/v1/saves/${ID}`, { body: save(2), headers: { 'If-Match': etag } });
    assert.equal(next.status, 200);
    assert.equal(await (await call('GET', `/v1/saves/${ID}`)).text(), save(2));
  });

  test('a phone that’s behind is told, and nothing is written over', async () => {
    const { call } = api(sqliteDb());
    const a = (await (await call('PUT', `/v1/saves/${ID}`, { body: save(1), headers: { 'If-None-Match': '*' } })).json()) as { etag: string };
    const b = (await (await call('PUT', `/v1/saves/${ID}`, { body: save(2), headers: { 'If-Match': a.etag } })).json()) as { etag: string };
    const late = await call('PUT', `/v1/saves/${ID}`, { body: save(3), headers: { 'If-Match': a.etag } });
    assert.equal(late.status, 412);
    assert.equal(((await late.json()) as { etag: string }).etag, b.etag);
    const again = await call('PUT', `/v1/saves/${ID}`, { body: save(4), headers: { 'If-None-Match': '*' } });
    assert.equal(again.status, 412, 'a "first" save where one is already');
    assert.equal(await (await call('GET', `/v1/saves/${ID}`)).text(), save(2));
    assert.equal((await call('PUT', `/v1/saves/${ID}`, { body: save(5) })).status, 428, 'it has to say');
  });

  test('a copy a day, the last three days kept', async () => {
    const { call } = api(sqliteDb());
    let etag = '';
    for (let d = 0; d < 6; d++) {
      for (let k = 0; k < 2; k++) {
        const r = await call('PUT', `/v1/saves/${ID}`, { body: save(d * 10 + k), headers: etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }, now: T + d * DAY_MS + k * 3600_000 });
        etag = ((await r.json()) as { etag: string }).etag;
      }
    }
    const list = (await (await call('GET', `/v1/saves/${ID}/copies`)).json()) as { day: string; savedAt: number }[];
    assert.equal(list.length, COPY_DAYS);
    assert.deepEqual(
      list.map((c) => c.day),
      [5, 4, 3].map((d) => dayOf(T + d * DAY_MS)),
    );
    // The day's copy is its last save.
    assert.equal(await (await call('GET', `/v1/saves/${ID}/copies/${dayOf(T + 4 * DAY_MS)}`)).text(), save(41));
    assert.equal((await call('GET', `/v1/saves/${ID}/copies/${dayOf(T)}`)).status, 404);
  });

  test('deleting takes everything kept for it, and nobody else’s', async () => {
    const { call } = api(sqliteDb());
    await call('PUT', `/v1/saves/${ID}`, { body: save(1), headers: { 'If-None-Match': '*' } });
    await call('PUT', `/v1/saves/${OTHER}`, { body: save(9), headers: { 'If-None-Match': '*' } });
    assert.equal((await call('DELETE', `/v1/saves/${ID}`)).status, 204);
    assert.equal((await call('GET', `/v1/saves/${ID}`)).status, 404);
    assert.deepEqual(await (await call('GET', `/v1/saves/${ID}/copies`)).json(), []);
    assert.equal(await (await call('GET', `/v1/saves/${OTHER}`)).text(), save(9));
  });

  test('only saves, only by a proper id, nothing too big; the browser may ask; the privacy policy is there', async () => {
    const { call } = api(sqliteDb());
    assert.equal((await call('PUT', `/v1/saves/${ID}`, { body: 'hello', headers: { 'If-None-Match': '*' } })).status, 400);
    assert.equal((await call('PUT', `/v1/saves/${ID}`, { body: '{"seed":"x"}', headers: { 'If-None-Match': '*' } })).status, 400);
    assert.equal((await call('GET', '/v1/saves/RAIL-7QK2')).status, 400);
    assert.equal((await call('PUT', `/v1/saves/${ID}`, { body: JSON.stringify({ version: 1, seed: 'x', pad: 'x'.repeat(2_000_001) }), headers: { 'If-None-Match': '*' } })).status, 413);
    const pre = await call('OPTIONS', `/v1/saves/${ID}`);
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('Access-Control-Allow-Headers')!, /If-Match/);
    assert.match(pre.headers.get('Access-Control-Expose-Headers')!, /ETag/);
    const privacy = await call('GET', '/privacy');
    assert.match(await privacy.text(), /privacy policy[\s\S]*three days/);
    assert.equal(looksLikeSave(save(1)), true);
  });
});
