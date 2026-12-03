import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GLYPHS } from './glyphs.ts';
import { memoryStore } from './persist.ts';
import { createPrefsStore } from './prefs.ts';
import { startRows } from './start-view.ts';

describe('two things before the start (3.28.1)', () => {
  test('notices and cloud save, only what this phone can do and hasn’t yet', () => {
    const all = { notices: true, noticesOn: false, cloud: true, cloudOn: false };
    assert.deepEqual(startRows(all).map((r) => r.id), ['notices', 'cloud']);
    assert.deepEqual(startRows({ ...all, noticesOn: true }).map((r) => r.id), ['cloud']);
    assert.deepEqual(startRows({ ...all, cloud: false }).map((r) => r.id), ['notices'], 'no server in this build');
    assert.deepEqual(startRows({ ...all, notices: false, cloudOn: true }), []);
    for (const r of startRows(all)) assert.ok(r.glyph in GLYPHS, r.glyph);
  });

  test('asked once on the phone', () => {
    const kv = memoryStore();
    assert.equal(createPrefsStore(kv).get().startAsked, false);
    createPrefsStore(kv).set({ startAsked: true });
    assert.equal(createPrefsStore(kv).get().startAsked, true);
  });
});
