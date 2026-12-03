import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ALL_SPECIALS, ELITES, GEAR, RECIPES, WANDER_SPECIALS, getGear } from '../content/index.ts';
import { WANDER_FIND } from '../constants.ts';
import { simulateRun } from './sim.ts';
import { completeRun, startRun } from './runs.ts';
import { wanderOnRun } from './wanderers.ts';
import { T0, testGame, testPlan } from '../test-utils.ts';

describe('specials from elites and from anywhere (3.33.0)', () => {
  test('one of a kind, every one: never in the loot or the Workshop', () => {
    const ids = ALL_SPECIALS.map((g) => g.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const g of ALL_SPECIALS) {
      assert.ok(g.special && g.lootWeight === 0, g.id);
      assert.ok(!GEAR.some((x) => x.id === g.id), g.id);
      assert.ok(!RECIPES.some((r) => r.gear === g.id), g.id);
    }
  });

  test('each elite leaves a special of its own', () => {
    const prizes = ELITES.map((e) => e.elite!.prize.item);
    assert.equal(new Set(prizes).size, prizes.length);
    for (const id of prizes) assert.ok(getGear(id).special, id);
  });

  test('the ones from anywhere each have a name and a story', () => {
    const names = WANDER_SPECIALS.map((g) => g.prize.name);
    assert.equal(new Set(names).size, names.length);
    for (const g of WANDER_SPECIALS) assert.ok(g.prize.story.endsWith('.'), g.id);
  });

  test('very rarely on an ordinary run, and each only once', () => {
    let runs = 0;
    let found = 0;
    for (let i = 0; i < 1500; i++) {
      const state = testGame(`wander-${i}`);
      const sim = simulateRun(state, testPlan(state, 'drowned_mall', {}, 3), `wander-${i}`, T0);
      runs++;
      found += sim.result.specials?.length ?? 0;
    }
    const rate = found / runs;
    assert.ok(rate > WANDER_FIND / 2 && rate < WANDER_FIND * 8, `one in ${Math.round(1 / rate)} runs`);

    // Once one has been found, no run finds it again.
    for (let i = 0; i < 4000; i++) {
      const state = testGame(`once-${i}`);
      state.locations.drowned_mall = { discovered: true, explored: 10, runs: 1 };
      const run = startRun(state, testPlan(state, 'drowned_mall', {}, 3), T0);
      if (!run.result.specials) continue;
      const id = run.result.specials[0]!;
      completeRun(state, run.id, run.returnAt);
      assert.ok(state.found?.includes(id));
      assert.ok(!wanderOnRun(state, 'next')!.left.includes(id));
      assert.ok([...state.stash, ...state.survivors.flatMap((s) => Object.values(s.equipment))].some((it) => it?.defId === id), 'home with them');
      return;
    }
    assert.fail('nothing found in 4000 runs');
  });
});
