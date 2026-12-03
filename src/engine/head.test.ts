import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GEAR } from './content/index.ts';
import { SEASON_DAYS } from './constants.ts';
import { simulateRun } from './expedition/sim.ts';
import { createItem, wornArmor } from './gear.ts';
import { effectiveStat } from './stats.ts';
import { T0, testGame, testPlan } from './test-utils.ts';
import { seasonOn } from './seasons.ts';

describe('the head slot (3.31.0)', () => {
  const heads = GEAR.filter((g) => g.slot === 'head');

  test('there is headwear to find, and each piece does something of its own', () => {
    assert.ok(heads.length >= 6);
    const what = heads.map((g) => JSON.stringify([g.armor ?? 0, g.statMods ?? {}, g.hooks ?? {}]));
    for (const [k, g] of heads.entries()) assert.notEqual(what[k], JSON.stringify([0, {}, {}]), `${g.id} does nothing`);
    assert.equal(new Set(what).size, heads.length, 'no two alike');
    assert.ok(heads.every((g) => g.lootWeight > 0), 'all of it can be found');
  });

  test('armor on the head adds to armor on the body', () => {
    const state = testGame('armor');
    const s = state.survivors[0]!;
    s.equipment = { armor: createItem(state, 'leather_jacket', 'common') };
    const body = wornArmor(s);
    s.equipment.head = createItem(state, 'hard_hat', 'common');
    assert.equal(wornArmor(s), body + 1);
  });

  test('goggles steady the aim, a cowboy hat the nerve', () => {
    const state = testGame('stats');
    const s = state.survivors[0]!;
    delete s.equipment.head;
    const aim = effectiveStat(s, 'aim');
    const nerve = effectiveStat(s, 'nerve');
    s.equipment.head = createItem(state, 'goggles', 'common');
    assert.equal(effectiveStat(s, 'aim'), aim + 1);
    s.equipment.head = createItem(state, 'cowboy_hat', 'common');
    assert.equal(effectiveStat(s, 'nerve'), nerve + 1);
  });

  test('a wool cap keeps the winter cold off on the road', () => {
    const stressAfter = (cap: boolean): number => {
      const state = testGame('cap');
      state.seasons = { offset: 3 * SEASON_DAYS, last: seasonOn({ ...state, seasons: { offset: 3 * SEASON_DAYS } }, 1) };
      for (const s of state.survivors) {
        delete s.equipment.head;
        s.stress = 40;
      }
      if (cap) state.survivors[0]!.equipment.head = createItem(state, 'wool_cap', 'common');
      const plan = testPlan(state, 'rail_yard', { approach: 'sneaky' }, 1);
      return simulateRun(state, plan, 'cap-run', T0).result.crew[0]!.stress;
    };
    assert.ok(stressAfter(true) < stressAfter(false), `${stressAfter(true)} with the cap, ${stressAfter(false)} without`);
  });
});
