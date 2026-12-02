import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DAY_MS, FROST_DAY, SEASON_DAYS, dayStart, type GameState, type Season } from '../engine/index.ts';
import { T0, testGame } from '../engine/test-utils.ts';
import { baselineSeen, dots, newSeason, seeSeason } from './attention-view.ts';
import { floodLine, floodTag, seasonCard, seasonNow, yardSeason } from './season-view.ts';
import { reachMap } from './reach-map.ts';

/** A Depot `into` days into the year today (day 1). */
function at(into: number): GameState {
  const state = testGame(`season-view-${into}`);
  state.seasons = { offset: into };
  return state;
}

const texts = (state: GameState): string[] => seasonCard(state, T0).chips.map((c) => c.text);

describe('the seasons on screen (§9.15)', () => {
  test('the card: the season, when the next comes, and what it does', () => {
    const spring = at(SEASON_DAYS - 3);
    const card = seasonCard(spring, T0);
    assert.equal(card.name, 'Spring');
    assert.match(card.next, /^Summer comes /);
    assert.deepEqual(texts(spring), ['The low roads flood']);
    assert.deepEqual(texts(at(SEASON_DAYS)), ['Raiders sooner']);
    assert.deepEqual(texts(at(2 * SEASON_DAYS)), ['The Garden gives more', 'More traders']);
    assert.deepEqual(texts(at(2 * SEASON_DAYS + FROST_DAY)), ['The Garden gives more', 'More traders', 'Food keeps'], 'from the first frost');
    const winter = at(3 * SEASON_DAYS);
    winter.buildings.firepit = 1;
    assert.deepEqual(texts(winter), ['The Garden grows half', 'Cold', 'Colder runs', 'Fevers go round', 'Food keeps']);
    winter.buildings.firepit = 3;
    assert.equal(seasonCard(winter, T0).chips[1]!.tone, 'good', 'a big enough Firepit keeps the cold off');
    // Every tag is read out in full.
    for (const into of [0, SEASON_DAYS, 2 * SEASON_DAYS, 3 * SEASON_DAYS]) for (const c of seasonCard(at(into), T0).chips) assert.ok(c.label && c.tone, c.text);
  });

  test('a flooded road shows on the card, the Reach, the map and the yard, and goes', () => {
    const state = at(10);
    state.locations.drowned_mall!.discovered = true;
    assert.deepEqual(yardSeason(state), { season: 'spring' });
    state.seasons!.floods = { drowned_mall: 4 };
    assert.ok(texts(state).includes('The Drowned Mall cut off'));
    assert.equal(floodTag(state, 'drowned_mall'), 'Flooded');
    assert.equal(floodTag(state, 'old_metro'), undefined);
    assert.equal(reachMap(state).nodes.find((n) => n.id === 'drowned_mall')!.flooded, true);
    assert.deepEqual(yardSeason(state), { season: 'spring', rain: true }, 'raining while the creeks are up');
    assert.match(floodLine(state, 'drowned_mall', T0)!, /^The road is under water till .+\.$/);
    assert.equal(floodLine(state, 'old_metro', T0), undefined);
    state.depot.lastDay = 4;
    assert.equal(floodTag(state, 'drowned_mall'), undefined);
    assert.equal(reachMap(state).nodes.find((n) => n.id === 'drowned_mall')!.flooded, undefined);
  });

  test('a season that turns since the last look is a dot on the yard, till it is seen', () => {
    const state = at(SEASON_DAYS - 1);
    let seen = baselineSeen(state);
    assert.equal(newSeason(state, seen), false);
    state.depot.lastDay = 2;
    assert.equal(seasonNow(state), 'summer' satisfies Season);
    assert.equal(newSeason(state, seen), true);
    assert.equal(dots(state, dayStart(state, 2) + 1000, seen).depot.yard, true);
    seen = seeSeason(state, seen);
    assert.equal(newSeason(state, seen), false);
    assert.equal(seeSeason(state, seen), seen);
    const { season: _, ...old } = seen;
    assert.equal(newSeason(state, old), false, 'marks from before 3.23.0');
    void DAY_MS;
  });
});
