import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { GameState, RunPlan } from '../engine/index.ts';
import { T0, openGame } from '../engine/test-utils.ts';
import { todayReasons } from './attention-view.ts';
import { warbandCard, warbandOnMap, warbandPlaceCard, withWarband } from './warband-view.ts';

function onRoad(target: 'depot' | string = 'depot'): GameState {
  const state = openGame('warband-view');
  for (const id of Object.keys(state.locations)) state.locations[id]!.discovered = true;
  state.depot.lastDay = 5;
  state.storyteller = { next: 20, count: 0, kind: 'warband', warband: { id: 'w1', target, path: ['blackwater', 'kessler_farm'], start: 1, arrive: 20, at: 'blackwater' } };
  return state;
}

const plan = (state: GameState, place: string, job: RunPlan['job']): RunPlan => ({ locationId: place, crew: [state.survivors[0]!.id], job, meds: 0, ammo: 0, approach: 'balanced', retreat: 'wounded' });

describe('the warband on screen (§9.17)', () => {
  test('the Today card: where it is, its road, when it gets there, how to meet it', () => {
    const state = onRoad();
    const card = warbandCard(state, T0)!;
    assert.equal(card.at, 'Blackwater Swamp');
    assert.equal(card.target, 'the Depot');
    assert.match(card.arrives, /^Gets to the Depot .+\.$/);
    assert.deepEqual(card.road.map((r) => [r.name, r.here, r.passed]), [['Blackwater Swamp', true, false], ['Kessler Farm', false, false], ['The Depot', false, false]]);
    assert.equal(card.pullOut, undefined, 'nothing to pull out of');
    assert.ok(todayReasons(state, T0).includes('warband'));
    state.depot.lastDay = 15;
    assert.deepEqual(warbandCard(state, T0)!.road.map((r) => r.passed), [true, false, false]);
    state.storyteller!.warband!.broken = 'r1';
    assert.equal(warbandCard(state, T0), undefined, 'broken: gone');
    assert.ok(!todayReasons(state, T0).includes('warband'));
  });

  test('where it’s camped: a card on the place and in the planner, which starts as a hunt', () => {
    const state = onRoad();
    assert.equal(warbandPlaceCard(state, 'kessler_farm', T0), undefined);
    const c = warbandPlaceCard(state, 'blackwater', T0, plan(state, 'blackwater', 'hunt'))!;
    assert.equal(c.going, true);
    assert.match(c.when, /^Camped here till .+\.$/);
    const scav = warbandPlaceCard(state, 'blackwater', T0, plan(state, 'blackwater', 'scavenge'))!;
    assert.ok(scav.chips.some((x) => x.text === 'Only a hunt'));
    assert.equal(withWarband(state, plan(state, 'blackwater', 'scavenge')).job, 'hunt');
    assert.equal(withWarband(state, plan(state, 'kessler_farm', 'scavenge')).job, 'scavenge');
    assert.deepEqual(warbandOnMap(state), { at: 'blackwater', ahead: ['kessler_farm'], target: 'depot' });
  });
});
