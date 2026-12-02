import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { GameState, Happening, RunPlan } from '../engine/index.ts';
import { T0, openGame } from '../engine/test-utils.ts';
import { baselineSeen, dots, newHappenings, seeHappeningsAt } from './attention-view.ts';
import { happeningCards, happeningTags, withBuy } from './happenings-view.ts';
import { reachMap } from './reach-map.ts';

function at(h: Omit<Happening, 'id' | 'from'>[]): GameState {
  const state = openGame('happenings-view');
  for (const x of h) state.locations[x.at]!.discovered = true;
  state.reach = { happenings: h.map((x, i) => ({ id: `h${i + 1}`, from: 1, ...x })), next: 999, count: h.length };
  return state;
}

const plan = (state: GameState, place: string, job: RunPlan['job']): RunPlan => ({ locationId: place, crew: [state.survivors[0]!.id], job, meds: 0, ammo: 0, approach: 'balanced', retreat: 'wounded' });

describe('what comes and goes, on screen (§9.16)', () => {
  test('a card for each, with when it goes and what it means, and whether this crew goes for it', () => {
    const state = at([
      { kind: 'convoy', at: 'maple_street', until: 6 },
      { kind: 'herd', at: 'kessler_farm', until: 6 },
      { kind: 'nest', at: 'rail_yard', spreads: 9 },
    ]);
    const [convoy] = happeningCards(state, 'maple_street', T0, plan(state, 'maple_street', 'scavenge'));
    assert.equal(convoy!.name, 'A burned convoy');
    assert.match(convoy!.when, /^Gone .+\.$/);
    assert.equal(convoy!.going, true);
    assert.equal(happeningCards(state, 'maple_street', T0, plan(state, 'maple_street', 'trade'))[0]!.going, undefined);
    const herd = happeningCards(state, 'kessler_farm', T0, plan(state, 'kessler_farm', 'scavenge'))[0]!;
    assert.equal(herd.going, undefined);
    assert.ok(herd.chips.some((c) => c.text === 'Only a hunt'));
    assert.equal(happeningCards(state, 'kessler_farm', T0, plan(state, 'kessler_farm', 'hunt'))[0]!.going, true);
    const nest = happeningCards(state, 'rail_yard', T0)[0]!;
    assert.match(nest.when, /^It spreads .+, unless it’s burnt out\.$/);
    for (const c of [convoy!, herd, nest]) for (const chip of c.chips) assert.ok(chip.label, chip.text);
    assert.deepEqual(happeningTags(state, 'rail_yard'), [{ kind: 'nest', text: 'Nest' }]);
    assert.deepEqual(reachMap(state).nodes.find((n) => n.id === 'maple_street')!.happenings, ['convoy']);
  });

  test("a traders' camp: its goods with their prices, what the Depot can't pay, what's gone, what's picked", () => {
    const state = at([
      {
        kind: 'camp',
        at: 'maple_street',
        until: 20,
        offers: [
          { item: 'scattergun', quality: 'prime', price: { scrap: 50, tech: 10 } },
          { item: 'medkit', quality: 'prime', price: { scrap: 9999 } },
          { item: 'lucky_coin', quality: 'prime', price: { rations: 10 }, sold: 'r1' },
        ],
      },
    ]);
    state.resources.scrap = 100;
    state.resources.tech = 20;
    const p = withBuy(plan(state, 'maple_street', 'scavenge'), 0);
    const offers = happeningCards(state, 'maple_street', T0, p)[0]!.offers!;
    assert.equal(offers[0]!.name, 'Scattergun');
    assert.equal(offers[0]!.picked, true);
    assert.equal(offers[1]!.short, true);
    assert.equal(offers[2]!.sold, true);
    assert.deepEqual(offers[0]!.price.map((c) => c.text), ['50', '10']);
    assert.equal(withBuy(p, 0).buy, undefined, 'tapped again, unpicked');
    assert.equal(withBuy(p, 1).buy, 1);
  });

  test('something new is a dot on its place till the place is looked at', () => {
    const state = at([]);
    let seen = baselineSeen(state);
    state.locations.maple_street!.discovered = true;
    seen = { ...seen, places: [...seen.places, 'maple_street'] };
    state.reach!.happenings.push({ id: 'h9', kind: 'convoy', at: 'maple_street', from: 1, until: 9 });
    assert.deepEqual(newHappenings(state, seen).map((h) => h.id), ['h9']);
    assert.equal(dots(state, T0, seen).places.maple_street, true);
    assert.equal(dots(state, T0, seen).tabs.reach, true);
    seen = seeHappeningsAt(state, seen, 'maple_street');
    assert.deepEqual(newHappenings(state, seen), []);
    assert.equal(dots(state, T0, seen).places.maple_street, undefined);
    const { happenings: _, ...old } = seen;
    assert.deepEqual(newHappenings(state, old), [], 'marks from before 3.24.0');
  });
});
