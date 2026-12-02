import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { handle, type Db, type Statement } from '../../cloud/worker.ts';
import { CLOUD_KEY, cloudApi, cloudPreview, codeId, createCloudSync, makeCode, normalizeCode, saveHash, statusLine, type CloudApi } from './cloud.ts';
import { memoryStore } from './persist.ts';

/** The real server, on Node's SQLite, reached through a pretend network that can be cut. */
function server() {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string, values: unknown[] = []): Statement => ({
    bind: (...v) => statement(sql, v),
    first: async <T>() => (db.prepare(sql).get(...(values as never[])) as T | undefined) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...(values as never[])) as T[] }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...(values as never[])).changes) } }),
  });
  const DB: Db = { prepare: (sql) => statement(sql) };
  const net = { up: true, now: Date.UTC(2026, 11, 2, 12), calls: 0 };
  const fetchFn = (async (url: string, init?: RequestInit) => {
    net.calls++;
    if (!net.up) throw new TypeError('Failed to fetch');
    return handle(new Request(url, init), { DB }, net.now);
  }) as typeof fetch;
  return { api: cloudApi('https://the-depot.test/', fetchFn), net };
}

/** A phone: its own storage, its own save. */
function phone(api: CloudApi, net: { now: number }) {
  const kv = memoryStore();
  const game = { save: JSON.stringify({ version: 44, seed: 'a', day: 1 }) };
  const sync = createCloudSync({ kv, api, save: () => game.save, now: () => net.now });
  return { kv, game, sync };
}

describe('cloud saves on the phone (§16, 3.27.0)', () => {
  test('a recovery code: 80 bits in fours, read kindly when typed', async () => {
    const code = makeCode();
    assert.match(code, /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
    assert.notEqual(makeCode(), code);
    assert.equal(normalizeCode(` ${code.toLowerCase().replace(/-/g, ' ')} `), code);
    assert.equal(normalizeCode('7qk2 moth ra1l 9xvb'), '7QK2-M0TH-RA11-9XVB', 'O is 0, I and L are 1');
    assert.equal(normalizeCode('7QK2-M0TH'), undefined);
    assert.equal(normalizeCode('7QK2-M0TH-RA1L-9XVU'), undefined, 'no U');
    assert.match(await codeId(code), /^[0-9a-f]{64}$/);
    assert.notEqual(await codeId(code), await codeId(makeCode()));
    assert.notEqual(saveHash('{"a":1}'), saveHash('{"a":2}'));
  });

  test('on: the save goes up, again only when it changed, and the phone remembers', async () => {
    const { api, net } = server();
    const a = phone(api, net);
    assert.deepEqual(a.sync.status(), { kind: 'off' });
    assert.equal((await a.sync.sync()).kind, 'off', 'off sends nothing');
    assert.equal(net.calls, 0);
    assert.equal((await a.sync.turnOn()).kind, 'saved');
    const calls = net.calls;
    await a.sync.sync();
    assert.equal(net.calls, calls, 'unchanged: nothing sent');
    a.game.save = JSON.stringify({ version: 44, seed: 'a', day: 2 });
    net.now += 60_000;
    assert.deepEqual(await a.sync.sync(), { kind: 'saved', at: net.now });
    const again = createCloudSync({ kv: a.kv, api, save: () => a.game.save, now: () => net.now });
    assert.deepEqual(again.status(), { kind: 'saved', at: net.now });
    assert.equal(JSON.parse(a.kv.getItem(CLOUD_KEY)!).code, a.sync.link()!.code);
  });

  test('offline it waits, and goes up when it can', async () => {
    const { api, net } = server();
    const a = phone(api, net);
    net.up = false;
    assert.deepEqual(await a.sync.turnOn(), { kind: 'waiting', offline: true });
    net.up = true;
    assert.equal((await a.sync.sync()).kind, 'saved');
  });

  test('a new phone brings it here with the code, and carries on from it', async () => {
    const { api, net } = server();
    const a = phone(api, net);
    await a.sync.turnOn();
    const code = a.sync.link()!.code;
    const b = phone(api, net);
    const got = await b.sync.fetch(normalizeCode(code.toLowerCase())!);
    assert.ok(got.ok);
    assert.equal(got.body, a.game.save);
    b.game.save = got.body;
    b.sync.adopt(code, got.etag, got.savedAt);
    b.game.save = JSON.stringify({ version: 44, seed: 'a', day: 3 });
    assert.equal((await b.sync.sync()).kind, 'saved');
    assert.equal((await b.sync.fetch(makeCode())).ok, false, 'a code nobody used');
  });

  test('two phones on one code: the one behind is told, and the player picks', async () => {
    const { api, net } = server();
    const a = phone(api, net);
    await a.sync.turnOn();
    const code = a.sync.link()!.code;
    const b = phone(api, net);
    const got = await b.sync.fetch(code);
    assert.ok(got.ok);
    b.sync.adopt(code, got.etag, got.savedAt);
    b.game.save = JSON.stringify({ version: 44, seed: 'a', day: 5, phone: 'b' });
    net.now += 60_000;
    await b.sync.sync();
    // The first phone played on without knowing.
    a.game.save = JSON.stringify({ version: 44, seed: 'a', day: 4, phone: 'a' });
    net.now += 60_000;
    const behind = await a.sync.sync();
    assert.equal(behind.kind, 'behind');
    assert.equal((await a.sync.sync()).kind, 'behind', 'it waits for the choice');
    // Keep this one: it goes over the other.
    assert.equal((await a.sync.keepMine()).kind, 'saved');
    const now = await b.sync.fetch(code);
    assert.ok(now.ok && JSON.parse(now.body).phone === 'a');
  });

  test('off, and the online copy gone if asked; a day’s copies to load', async () => {
    const { api, net } = server();
    const a = phone(api, net);
    await a.sync.turnOn();
    const code = a.sync.link()!.code;
    const list = await a.sync.copies();
    assert.equal(list?.length, 1);
    assert.ok((await a.sync.copy(list![0]!.day)).ok);
    net.up = false;
    assert.equal(await a.sync.turnOff(true), false, 'offline: still on, nothing lost');
    assert.ok(a.sync.link());
    net.up = true;
    assert.equal(await a.sync.turnOff(true), true);
    assert.deepEqual(a.sync.status(), { kind: 'off' });
    assert.equal(a.kv.getItem(CLOUD_KEY), null);
    const gone = await phone(api, net).sync.fetch(code);
    assert.deepEqual(gone, { ok: false, missing: true });
  });

  test('the status in a few words', () => {
    const now = Date.UTC(2026, 11, 2, 12);
    const clock = () => '14:02';
    assert.equal(statusLine({ kind: 'off' }, now, clock), 'Off');
    assert.equal(statusLine({ kind: 'saved', at: now - 20_000 }, now, clock), 'Saved online just now');
    assert.equal(statusLine({ kind: 'saved', at: now - 5 * 60_000 }, now, clock), 'Saved online 5 min ago');
    assert.equal(statusLine({ kind: 'saved', at: now - 3 * 3600_000 }, now, clock), 'Saved online 14:02');
    assert.equal(statusLine({ kind: 'waiting', offline: true }, now, clock), 'Offline. Not saved online yet');
    assert.equal(statusLine({ kind: 'behind', theirs: now - 120_000 }, now, clock), 'Another phone saved here 2 min ago');
    assert.equal(cloudPreview({ guildName: 'The Depot', survivors: [1, 2, 3], day: 40 }, now - 3 * 3600_000, now, clock), 'The Depot: 3 people, day 40. Saved 14:02.');
    assert.equal(cloudPreview({ guildName: 'The Depot', survivors: [1], day: 2 }, now, now, clock), 'The Depot: 1 person, day 2. Saved just now.');
  });
});
