import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { T0, openGame, testGame, testSurvivor } from '../engine/test-utils.ts';
import { baselineSeen, dots, seeStory } from './attention-view.ts';
import { nowRows, nowSheetTitle } from './now-view.ts';

describe('the Now tab (3.34.0)', () => {
  test('quiet is no rows', () => {
    const state = openGame('now-quiet');
    delete state.story;
    assert.deepEqual(nowRows(state, T0, baselineSeen(state)), []);
  });

  test('a row each for what waits, a trader and people at the gate among them; the gate opens the board', () => {
    const state = openGame('now-rows');
    delete state.story;
    state.depot.offers.push({ id: 'o1', give: { scrap: 5 }, get: { rations: 10 }, expiresDay: 9 });
    state.depot.recruits.push({ survivor: testSurvivor('r1'), expiresDay: 9 });
    const rows = nowRows(state, T0, baselineSeen(state));
    assert.deepEqual(
      rows.map((r) => r.key),
      ['offers', 'gate'],
    );
    assert.equal(rows[0]!.title, 'A trader at the gate');
    assert.equal(rows[0]!.sub, '1 offer');
    assert.deepEqual(rows[1]!.go, { screen: 'recruits' });
    assert.equal(rows.every((r) => r.dot), true);
    assert.equal(nowSheetTitle('offers'), 'A trader');
    assert.equal(nowSheetTitle('radio:run-3'), 'On the radio');
  });

  test("the week's step is a row, a dot when it's new, gone while the tour is on", () => {
    const state = testGame('now-story');
    let seen = { ...baselineSeen(state) };
    delete seen.story;
    const row = nowRows(state, T0, seen).find((r) => r.key === 'story')!;
    assert.equal(row.title, 'Kit them out');
    assert.equal(row.dot, true, 'a step not yet seen');
    assert.equal(dots(state, T0, seen).depot.now, true);
    seen = seeStory(state, seen);
    assert.equal(nowRows(state, T0, seen).find((r) => r.key === 'story')!.dot, undefined);
    assert.equal(dots(state, T0, seen).depot.now, undefined);
    assert.equal(
      nowRows(state, T0, seen, { touring: true }).some((r) => r.key === 'story'),
      false,
    );
  });

  test('nobody home is a row of its own', () => {
    const state = openGame('now-empty');
    delete state.story;
    for (const s of state.survivors) s.outpost = 'maple_street';
    assert.equal(nowRows(state, T0, baselineSeen(state))[0]?.key, 'empty');
  });
});
