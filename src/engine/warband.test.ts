import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { RAID_BANDS } from './content/raids.ts';
import { WARBAND_SIZE } from './constants.ts';
import {
  buildOutpost,
  completeRun,
  createItem,
  playStorytellerDay,
  pullOut,
  pullOutProblem,
  raidSize,
  startRun,
  startWarband,
  station,
  warbandAt,
  warbandFor,
  warbandMoves,
  type GameState,
  type RunPlan,
} from './index.ts';
import { Rng } from './rng.ts';
import { neighbours } from './vultures.ts';
import { T0, openGame } from './test-utils.ts';

function everywhere(seed: string): GameState {
  const state = openGame(seed);
  for (const id of Object.keys(state.locations)) state.locations[id]!.discovered = true;
  state.storyteller = { next: 999, count: 0 };
  return state;
}

/** Play the storyteller to `day`, with nothing else happening. */
function playTo(state: GameState, from: number, to: number): void {
  for (let d = from; d <= to; d++) playStorytellerDay(state, d);
}

describe('the warband (§9.17)', () => {
  test('it sets out from far out and walks the roads, place by place, to the last before what it’s after', () => {
    for (let i = 0; i < 12; i++) {
      const state = everywhere(`walk-${i}`);
      const w = startWarband(state, 10, new Rng(`walk-${i}`))!;
      assert.equal(w.target, 'depot');
      assert.ok(w.path.length >= 1);
      for (let k = 1; k < w.path.length; k++) assert.ok(neighbours(w.path[k - 1]!).includes(w.path[k]!), `${w.path.join(' > ')} follows the roads`);
      const last = w.path.at(-1)!;
      assert.ok(['rail_yard', 'maple_street', 'kessler_farm'].includes(last), `ends next to the Depot, not at ${last}`);
      assert.equal(warbandAt(w, w.start), w.path[0]);
      assert.equal(warbandAt(w, w.arrive - 1), last);
      assert.ok(warbandMoves(w, w.start) > w.start && warbandMoves(w, w.start) <= w.arrive);
      assert.ok(w.arrive - w.start >= 8 && w.arrive - w.start <= 16, 'a real day or two');
      assert.ok(state.log.some((e) => e.tags?.includes('warband') && /is on the road/.test(e.text)));
    }
  });

  test('let it come, and it’s a raid at the gate, half as big again, that won’t talk', () => {
    const state = everywhere('gate');
    state.storyteller = { next: 10, count: 0, kind: 'warband' };
    const w = startWarband(state, 2, new Rng('gate'))!;
    state.storyteller.next = w.arrive;
    playTo(state, 3, w.arrive);
    const raid = state.depot.raid!;
    assert.equal(raid.by, 'warband');
    assert.equal(raid.outpost, undefined);
    assert.equal(raid.size, +(raidSize(state) * WARBAND_SIZE).toFixed(3));
    assert.equal(RAID_BANDS.warband.talk, false);
    assert.equal(state.storyteller.warband, undefined);
    assert.ok(state.log.some((e) => /has moved on to/.test(e.text)) || w.path.length === 1);
  });

  test('a hunt where it’s camped strikes first; broken, it never comes', () => {
    let broken = 0;
    for (let i = 0; i < 16; i++) {
      const state = everywhere(`road-${i}`);
      state.resources = { scrap: 300, rations: 100, meds: 20, ammo: 60, tech: 40, gas: 20 };
      const crew = state.survivors.slice(0, 3);
      crew.forEach((x, k) => {
        x.equipment.weapon = createItem(state, k === 2 ? 'hunting_rifle' : 'machete', 'solid');
        x.equipment.armor = createItem(state, 'scrap_vest', 'solid');
        for (const st of ['grit', 'brawn', 'aim', 'wits', 'nerve'] as const) x.stats[st] += 1;
      });
      state.storyteller = { next: 30, count: 0, kind: 'warband', warband: { id: 'w1', target: 'depot', path: ['kessler_farm'], start: 1, arrive: 30, at: 'kessler_farm' } };
      const plan: RunPlan = { locationId: 'kessler_farm', crew: crew.map((x) => x.id), job: 'hunt', meds: 2, ammo: 10, approach: 'balanced', retreat: 'downed' };
      assert.equal(warbandFor(state, plan, 1)?.id, 'w1');
      assert.equal(warbandFor(state, { ...plan, job: 'scavenge' }, 1), undefined, 'only a hunt');
      assert.equal(warbandFor(state, { ...plan, locationId: 'maple_street' }, 1), undefined, 'only where it is');
      const run = startRun(state, plan, T0 + 1000);
      assert.equal(run.plan.warband, 'w1');
      assert.ok(run.beats.some((b) => b.title === 'The warband'));
      completeRun(state, run.id, run.returnAt);
      if (!state.storyteller.warband?.broken) continue;
      broken++;
      assert.ok(run.result.crew.some((s) => s.chronicle.some((c) => c.tags?.includes('warband'))), 'the Chronicle says so');
      playTo(state, 2, 31);
      assert.equal(state.depot.raid, undefined, 'it never came');
    }
    assert.ok(broken >= 6 && broken <= 15, `${broken} of 16`);
  });

  test('after an outpost: pull out, and it breaks the outpost with nobody there', () => {
    const state = everywhere('outpost');
    state.locations.old_metro!.explored = 100;
    state.buildings.radio_tower = 1;
    state.resources = { scrap: 300, rations: 100, meds: 20, ammo: 60, tech: 40, gas: 20 };
    const o = buildOutpost(state, 'old_metro', 1);
    station(state, state.survivors[3]!.id, 'old_metro', 1);
    state.storyteller = { next: 30, count: 0, kind: 'warband', warband: { id: 'w1', target: 'old_metro', path: ['drowned_mall'], start: 1, arrive: 20, at: 'drowned_mall' } };
    assert.equal(pullOutProblem(state), undefined);
    pullOut(state, 5);
    assert.equal(state.survivors[3]!.outpost, undefined, 'home');
    assert.ok(pullOutProblem(state));
    state.storyteller.next = 20;
    playTo(state, 6, 20);
    const raid = state.depot.raid!;
    assert.equal(raid.outpost, 'old_metro');
    assert.deepEqual(raid.defenders, undefined);
    void o;
  });

  test('nowhere far enough to set out from: raiders come instead', () => {
    const state = openGame('near');
    for (const id of Object.keys(state.locations)) state.locations[id]!.discovered = ['rail_yard'].includes(id);
    assert.equal(startWarband(state, 2, new Rng('near')), undefined);
  });
});
