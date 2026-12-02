import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LOCATIONS } from './content/index.ts';
import { addWanderer } from './depot/recruits.ts';
import { newGame } from './game.ts';
import { clueReady, gateHint, getClue, havenLeads, havenWaits, hiddenLeads, playHavenDay, runHaven, startHaven, traderHint, unlockHaven } from './haven.ts';
import { ensureLocationState } from './locations.ts';
import { Rng } from './rng.ts';
import { deserialize, serialize } from './save.ts';
import { T0, testGame } from './test-utils.ts';
import type { GameState } from './types.ts';

/** A Depot that heard the broadcast and waits for the unlock, with a Radio Tower and every place known. */
function waiting(seed: string): GameState {
  const state = testGame(seed);
  state.locked = true;
  state.buildings.radio_tower = 2;
  startHaven(state, 1, false);
  for (const loc of LOCATIONS) ensureLocationState(state, loc.id).discovered = true;
  return state;
}

describe('Haven waits for the unlock (§16, 3.26.0)', () => {
  test('a player’s new Depot waits; one made for tests or bots, and one from before, does not', () => {
    assert.equal(newGame({ seed: 'lock', now: T0, guided: true }).locked, true);
    assert.equal(newGame({ seed: 'lock', now: T0 }).locked, undefined);
    const old = testGame('lock-old');
    assert.equal(deserialize(serialize(old)).locked, undefined);
  });

  test('before the broadcast it waits for nothing: the first week is free', () => {
    const state = testGame('lock-week');
    state.locked = true;
    assert.equal(havenWaits(state), false);
  });

  test('while it waits, nothing more of Haven comes: no leads, hints, clues to work out or the one who goes', () => {
    const state = waiting('lock-days');
    assert.equal(havenWaits(state), true);
    assert.deepEqual(havenLeads(state), []);
    assert.equal(hiddenLeads(state), 0);
    for (const loc of LOCATIONS) assert.equal(runHaven(state, { locationId: loc.id, crew: [state.survivors[0]!.id], job: 'scout', approach: 'balanced', retreat: 'wounded', meds: 0, ammo: 0 }, T0), undefined);
    for (let day = 2; day < 400; day++) playHavenDay(state, day);
    assert.deepEqual(state.haven!.heard, []);
    assert.deepEqual(state.haven!.found, []);
    assert.equal(state.haven!.dreamer, undefined);
    for (let i = 0; i < 30; i++) {
      const c = addWanderer(state, 5, new Rng(`w-${i}`));
      assert.equal(gateHint(state, c.survivor, 5 + i), undefined);
      assert.equal(traderHint(state, 5 + i), undefined);
    }
  });

  test('a clue at a building waits too', () => {
    const state = waiting('lock-clue');
    state.haven!.found.push({ id: 'dropped_radio', day: 1 });
    assert.equal(clueReady(state, getClue('convoy_band')), false);
    unlockHaven(state);
    assert.equal(clueReady(state, getClue('convoy_band')), true);
  });

  test('bought, it goes on from where it waited', () => {
    const state = waiting('lock-open');
    unlockHaven(state);
    assert.equal(state.locked, undefined);
    assert.equal(havenWaits(state), false);
    assert.ok(havenLeads(state).length > 0);
    for (let day = 2; day < 200; day++) playHavenDay(state, day);
    assert.ok(state.haven!.heard.length > 0, 'the radio and the fire');
  });
});
