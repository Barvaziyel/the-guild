import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addGuildLog, deserialize } from '../engine/index.ts';
import { T0, testGame } from '../engine/test-utils.ts';
import { REPORT_LOG_LINES, bugReport, bugReportFileName } from './bug-report.ts';
import { createPrefsStore } from './prefs.ts';
import { memoryStore } from './persist.ts';

const device = { userAgent: 'test', width: 390, height: 844, native: false };

describe('bug report', () => {
  test('carries the note, the glance and a save that loads', () => {
    const state = testGame('bug');
    state.resources.scrap = 0;
    for (let i = 0; i < REPORT_LOG_LINES + 10; i++) addGuildLog(state, 1, `Line ${i}.`);
    const prefs = createPrefsStore(memoryStore()).get();
    const r = bugReport({ state, prefs, now: T0, note: '  0 scrap?  ', version: '9.9.9', device });
    assert.equal(r.note, '0 scrap?');
    assert.equal(r.version, '9.9.9');
    assert.equal(r.glance.resources.scrap, 0);
    assert.equal(r.glance.people, state.survivors.length);
    assert.equal(r.glance.log.length, REPORT_LOG_LINES);
    assert.match(r.glance.log.at(-1) ?? '', /Line 49\./);
    assert.deepEqual(deserialize(r.save).resources, state.resources);
    // The report is plain JSON, and changing the game after doesn't change it.
    const text = JSON.stringify(r);
    state.resources.scrap = 99;
    assert.equal((JSON.parse(text) as typeof r).glance.resources.scrap, 0);
  });

  test('is named by the day', () => {
    assert.equal(bugReportFileName(12), 'the-depot-bug-day-12.json');
  });
});
