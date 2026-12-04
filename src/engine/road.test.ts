import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PICKED_OVER, ROAD_TIME_PER_DAY } from './constants.ts';
import { simulateRun } from './expedition/sim.ts';
import { addExplored } from './locations.ts';
import { exploreScale, noteRoad, pickedOver, roadLeft, roadOn, roadStress } from './road.ts';
import { openGame, testPlan } from './test-utils.ts';

describe('time on the road (3.35.0)', () => {
  test('an hour a game day, counted by the day a run sets out', () => {
    const s = openGame('road').survivors[0]!;
    assert.equal(roadLeft(s, 4), ROAD_TIME_PER_DAY);
    noteRoad(s, 4, 10 * 60_000);
    noteRoad(s, 4, 25 * 60_000);
    assert.deepEqual(roadOn(s, 4), { ms: 35 * 60_000, runs: 2 });
    assert.equal(roadLeft(s, 4), 25 * 60_000);
    noteRoad(s, 4, 150 * 60_000);
    assert.equal(roadLeft(s, 4), 0, 'a run may go over, and then there is none left');
    assert.deepEqual(roadOn(s, 5), { ms: 0, runs: 0 }, 'a new day');
  });

  test("the road's stress grows with the length, the danger and the runs already that day", () => {
    const ten = 10 * 60_000;
    assert.equal(roadStress(ten, 1, 0), 5);
    assert.ok(roadStress(60 * ten / 10, 1, 0) > roadStress(ten, 1, 0), 'longer');
    assert.ok(roadStress(ten, 4, 0) > roadStress(ten, 1, 0), 'more dangerous');
    const day = [0, 1, 2, 3, 4, 5].map((n) => roadStress(ten, 1, n));
    for (let n = 1; n < day.length; n++) assert.ok(day[n]! > day[n - 1]!, 'each run again costs more');
    // Six Rail Yard runs in a day cost about what the hardest single runs do, and then some.
    const total = day.reduce((a, b) => a + b, 0);
    assert.ok(total >= 50 && total <= 70, `six in a day: ${total}`);
    assert.ok(roadStress(150 * 60_000, 5, 0) >= 25, 'a day in the Glow');
  });

  test('a level empties as it is explored, down to a fifth', () => {
    const state = openGame('picked');
    assert.equal(pickedOver(state, 'rail_yard', 1), 1);
    addExplored(state, 'rail_yard', 1, 50);
    assert.equal(pickedOver(state, 'rail_yard', 1), 1 - PICKED_OVER / 2);
    addExplored(state, 'rail_yard', 1, 50);
    assert.ok(Math.abs(pickedOver(state, 'rail_yard', 1) - (1 - PICKED_OVER)) < 1e-9);
    assert.equal(pickedOver(state, 'rail_yard', 2), 1, 'each level on its own');
  });

  test('picked-over finds are thinner on a run', () => {
    let fresh = 0;
    let picked = 0;
    for (let i = 0; i < 60; i++) {
      const a = openGame(`pick-${i}`);
      const b = openGame(`pick-${i}`);
      addExplored(b, 'old_metro', 1, 100);
      const sum = (s: typeof a): number => Object.values(simulateRun(s, testPlan(s, 'old_metro'), `pick-${i}`, 0).result.loot).reduce((x, y) => x + y, 0);
      fresh += sum(a);
      picked += sum(b);
    }
    assert.ok(picked < fresh * 0.6, `picked clean ${picked} against ${fresh}`);
  });

  test('a short place maps less a run', () => {
    assert.ok(Math.abs(exploreScale('rail_yard', 1) - 1 / 6) < 1e-9);
    assert.equal(exploreScale('old_metro', 1), 0.5);
    assert.equal(exploreScale('radio_station', 1), 1);
    assert.equal(exploreScale('the_glow', 1), 1, 'never more than a run maps now');
    assert.ok(exploreScale('rail_yard', 3) > exploreScale('rail_yard', 1), 'deeper takes longer');
  });
});
