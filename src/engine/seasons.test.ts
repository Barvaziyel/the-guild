import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DAY_MS, FROST_DAY, SEASON_DAYS, SEASON_START, SEASON_YEAR } from './constants.ts';
import { advanceTime, deserialize, serialize } from './index.ts';
import { gardenYield, playDepotDay, emptySummary } from './depot/day.ts';
import { validatePlan } from './expedition/plan.ts';
import { dayAt } from './game.ts';
import { Rng } from './rng.ts';
import {
  coldOn,
  floodedPlaces,
  floodedUntil,
  floodProblem,
  frostOn,
  gardenSeason,
  nextSeasonDay,
  playSeasonDay,
  roadColdOn,
  seasonDayOn,
  seasonMods,
  seasonOffsetFor,
  seasonOn,
} from './seasons.ts';
import { T0, testGame } from './test-utils.ts';
import type { GameState } from './types.ts';

/** A Depot whose day 1 is `into` days into the year (0: the first day of spring). */
function at(seed: string, into: number): GameState {
  const state = testGame(seed);
  state.seasons = { offset: into, last: seasonOn({ ...state, seasons: { offset: into } }, 1) };
  return state;
}

describe('the seasons (§9.15)', () => {
  test('a new Depot starts a little way into spring, and the year turns on time', () => {
    const state = testGame('calendar');
    assert.equal(seasonOn(state, 1), 'spring');
    assert.equal(seasonDayOn(state, 1), SEASON_START);
    const summer = nextSeasonDay(state, 1);
    assert.equal(summer, 1 + SEASON_DAYS - SEASON_START);
    assert.equal(seasonOn(state, summer - 1), 'spring');
    assert.equal(seasonOn(state, summer), 'summer');
    assert.equal(seasonOn(state, summer + SEASON_DAYS), 'autumn');
    assert.equal(seasonOn(state, summer + 2 * SEASON_DAYS), 'winter');
    assert.equal(seasonOn(state, summer + 3 * SEASON_DAYS), 'spring', 'and round again');
    assert.equal(seasonOn(state, 1 + SEASON_YEAR), 'spring');
    assert.equal(seasonDayOn(state, 1 + SEASON_YEAR), SEASON_START);
    for (const day of [1, 40, 400, 1000]) assert.equal(seasonDayOn({ ...state, seasons: { offset: seasonOffsetFor(day) } }, day), SEASON_START, `day ${day}`);
  });

  test('the news says when a season comes, and not on the first day', () => {
    const state = testGame('news');
    playSeasonDay(state, 1);
    assert.ok(!state.log.some((e) => e.tags?.includes('season')));
    const summer = nextSeasonDay(state, 1);
    for (let d = 2; d <= summer; d++) playSeasonDay(state, d);
    const said = state.log.filter((e) => e.tags?.includes('season') && !e.tags.includes('flood'));
    assert.equal(said.length, 1);
    assert.equal(said[0]!.day, summer);
    assert.match(said[0]!.text, /^Summer\./);
  });

  test('the Garden grows half in winter and half as much again in autumn', () => {
    const state = at('garden', 0);
    const spring = gardenYield(state, 1);
    assert.ok(spring > 0);
    assert.equal(gardenYield(state, 1 + 2 * SEASON_DAYS), spring * 1.5);
    assert.equal(gardenYield(state, 1 + 3 * SEASON_DAYS), spring * 0.5);
    assert.equal(gardenSeason(state, 1 + SEASON_DAYS), 1);
  });

  test("winter's cold takes off a day's rest, less with a bigger Firepit, and chills a run", () => {
    const state = at('cold', 3 * SEASON_DAYS);
    state.buildings.firepit = 0;
    assert.equal(coldOn(state, 1), 3);
    state.buildings.firepit = 2;
    assert.equal(coldOn(state, 1), 1);
    state.buildings.firepit = 3;
    assert.equal(coldOn(state, 1), 0);
    assert.equal(coldOn(state, 1 + SEASON_DAYS), 0, 'not in spring');
    assert.equal(roadColdOn(state, 1), 1);
    assert.equal(roadColdOn(state, 1 + SEASON_DAYS), 0);

    // A day's rest in winter with no Firepit: worse than the same day in spring.
    const rest = (into: number): number => {
      const s = at('rest', into);
      s.buildings.firepit = 0;
      for (const p of s.survivors) p.stress = 50;
      playDepotDay(s, 2, new Rng('rest'), emptySummary());
      return s.survivors.reduce((n, p) => n + p.stress, 0);
    };
    assert.ok(rest(3 * SEASON_DAYS) > rest(0));
  });

  test('from the first frost till spring, what is put by keeps', () => {
    const state = at('frost', 2 * SEASON_DAYS + FROST_DAY);
    assert.ok(frostOn(state, 1));
    assert.ok(!frostOn(at('before-frost', 2 * SEASON_DAYS + FROST_DAY - 1), 1), 'the day before the frost');
    assert.ok(!frostOn(at('thaw', 0), 1));
    state.resources.rations = 500;
    state.depot.pantry = [{ day: 1, n: 500 }];
    const sum = emptySummary();
    for (let d = 2; d <= 40; d++) playDepotDay(state, d, new Rng(`frost-${d}`), sum);
    assert.equal(sum.spoiled, 0, 'nothing went off');
    assert.ok(state.resources.rations > 0);
    // Come spring, the oldest are no older than when the frost came.
    const oldest = state.depot.pantry![0]!;
    assert.ok(40 - oldest.day <= 1, `aged ${40 - oldest.day} days`);
  });

  test('summer brings raiders, winter fevers, autumn traders', () => {
    const state = at('mods', 0);
    assert.deepEqual(seasonMods(state, 1), { troubleGap: 1, raiders: 1, fever: 1, traders: 1 });
    assert.ok(seasonMods(state, 1 + SEASON_DAYS).troubleGap < 1);
    assert.ok(seasonMods(state, 1 + SEASON_DAYS).raiders > 1);
    assert.ok(seasonMods(state, 1 + 2 * SEASON_DAYS).traders > 1);
    assert.ok(seasonMods(state, 1 + 3 * SEASON_DAYS).fever > 1);
  });

  test('spring floods the low roads now and then, and the water goes down', () => {
    const state = at('floods', 0);
    for (const id of ['old_metro', 'drowned_mall', 'water_plant', 'blackwater']) state.locations[id]!.discovered = true;
    let seen = 0;
    for (let d = 1; d <= SEASON_DAYS; d++) {
      playSeasonDay(state, d);
      for (const id of floodedPlaces(state, d)) {
        seen++;
        assert.ok(['old_metro', 'drowned_mall', 'water_plant', 'blackwater'].includes(id), `${id} isn't low`);
        assert.ok(floodedUntil(state, id, d)! > d);
        assert.match(floodProblem(state, id, d)!, /under water/);
      }
    }
    assert.ok(seen > 0, 'something flooded');
    assert.ok(state.log.some((e) => e.text.startsWith('The water has gone down')));
    // Summer: whatever was left drains, and nothing new floods.
    for (let d = SEASON_DAYS + 1; d <= 2 * SEASON_DAYS; d++) playSeasonDay(state, d);
    assert.deepEqual(floodedPlaces(state, 2 * SEASON_DAYS), []);
    assert.equal(state.seasons!.floods, undefined);
  });

  test('a crew cannot set out for a flooded place', () => {
    const state = at('flooded-plan', 0);
    state.locations.drowned_mall!.discovered = true;
    state.seasons!.floods = { drowned_mall: 5 };
    const plan = { locationId: 'drowned_mall', crew: [state.survivors[0]!.id], job: 'scavenge' as const, meds: 0, ammo: 0, approach: 'balanced' as const, retreat: 'wounded' as const };
    assert.ok(validatePlan(state, plan).some((p) => /under water/.test(p)));
    state.depot.lastDay = 5;
    assert.ok(!validatePlan(state, plan).some((p) => /under water/.test(p)), 'clear again');
  });

  test('an older Depot gets the seasons a little way into spring', () => {
    const state = testGame('migrate');
    state.depot.lastDay = 200;
    const old = JSON.parse(serialize(state)) as Record<string, unknown>;
    old.version = 40;
    delete old.seasons;
    const back = deserialize(JSON.stringify(old));
    assert.equal(seasonOn(back, 200), 'spring');
    assert.equal(seasonDayOn(back, 200), SEASON_START);
    assert.equal(back.seasons!.last, 'spring');
  });
});

describe('a winter at the Depot (Monte Carlo)', () => {
  test('an idle Depot of four mostly gets through on what autumn put by', () => {
    // Measured on 3.23.0 (20 Depots): about 200 rations put by when winter comes, 9 hungry days in a winter on
    // average, 6 Depots in 20 hungry at all, nobody lost.
    let hungry = 0;
    let lost = 0;
    for (let i = 0; i < 8; i++) {
      const state = at(`winter-${i}`, 2 * SEASON_DAYS);
      let winter = 0;
      for (let d = 1; d <= 2 * SEASON_DAYS; d++) {
        const r = advanceTime(state, T0 + d * DAY_MS);
        if (d <= SEASON_DAYS) assert.equal(r.depot.hungryDays, 0, `Depot ${i} hungry in autumn`);
        else winter += r.depot.hungryDays;
      }
      lost += 4 - state.survivors.length;
      assert.equal(seasonOn(state, dayAt(state, T0 + (2 * SEASON_DAYS - 1) * DAY_MS)), 'winter');
      hungry += winter;
    }
    assert.ok(hungry / 8 < 25, `${(hungry / 8).toFixed(1)} hungry days a winter`);
    // Since 3.25.0 a warband may take the autumn's stores first, and someone may walk out of a hungry winter: rarely.
    assert.ok(lost <= 1, `${lost} lost in 8 Depots`);
  });
});
