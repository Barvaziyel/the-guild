import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CRISIS_GAP, CRISIS_WARN_DAYS } from './constants.ts';
import { getEnemy } from './content/index.ts';
import { emptySummary, playDepotDay } from './depot/day.ts';
import { raidEnemies } from './expedition/raid.ts';
import { deserialize, serialize } from './save.ts';
import { FEVER_TRAIT, feverSpread, playStorytellerDay, raidSize, troubleQuiet } from './storyteller.ts';
import { openGame } from './test-utils.ts';
import { expireConditions, hasTrait } from './traits.ts';
import type { GameDifficulty, GameState } from './types.ts';
import { Rng } from './rng.ts';
import { playVulturesDay } from './vultures.ts';

/** 8 game days to a real day. */
const WEEK = 56;

/** Play the storyteller alone for `days`: each raid is over by the next day, so only its rhythm counts. */
function play(state: GameState, days: number): { day: number; kind: string }[] {
  const crises: { day: number; kind: string }[] = [];
  for (let day = 2; day <= days; day++) {
    delete state.depot.raid;
    for (const s of state.survivors) expireConditions(s, day);
    const before = state.storyteller?.count ?? 0;
    const kind = state.storyteller?.kind;
    playStorytellerDay(state, day);
    if ((state.storyteller?.count ?? 0) > before) crises.push({ day, kind: kind ?? '?' });
  }
  return crises;
}

function guild(seed: string, d: GameDifficulty = 'standard'): GameState {
  const state = openGame(seed);
  state.settings.difficulty = d;
  return state;
}

describe('the storyteller (3.18.0)', () => {
  test('a crisis every 3–5 real days on Standard; Gentle less often, Hard more; never two close together', () => {
    const perWeek: Record<GameDifficulty, number[]> = { gentle: [], standard: [], hard: [] };
    for (const d of ['gentle', 'standard', 'hard'] as const) {
      for (let i = 0; i < 30; i++) {
        const crises = play(guild(`rhythm-${d}-${i}`, d), 5 * WEEK);
        perWeek[d].push(crises.length / 5);
        for (let k = 1; k < crises.length; k++) {
          const gap = crises[k]!.day - crises[k - 1]!.day;
          assert.ok(gap >= Math.round(CRISIS_GAP[d][0] * 0.8), `${d}: ${gap} game days apart`);
        }
      }
    }
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    const [gentle, standard, hard] = [mean(perWeek.gentle), mean(perWeek.standard), mean(perWeek.hard)];
    assert.ok(standard >= 1.4 && standard <= 2.3, `Standard: ${standard.toFixed(2)} a real week`);
    assert.ok(gentle < standard && standard < hard, `${gentle.toFixed(2)} < ${standard.toFixed(2)} < ${hard.toFixed(2)}`);
    assert.ok(hard <= 3.6, `Hard: ${hard.toFixed(2)} a real week`);
  });

  test('raiders, the Vultures and fevers all come; its signs show in the news two days before each', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const state = guild(`signs-${i}`);
      state.vultures.arriveDay = 1;
      playVulturesDay(state, 1, new Rng(`arrive-${i}`));
      state.vultures.standing = -60;
      const crises = play(state, 4 * WEEK);
      for (const c of crises) {
        kinds.add(c.kind);
        // A warband's sign is the warband setting out, a day or two before it gets there (3.25.0).
        const omen =
          c.kind === 'warband'
            ? state.log.find((l) => l.tags?.includes('omen') && l.tags.includes('warband') && l.day < c.day - CRISIS_WARN_DAYS)
            : state.log.find((l) => l.tags?.includes('omen') && l.day === c.day - CRISIS_WARN_DAYS);
        assert.ok(omen, `a sign before the ${c.kind} on day ${c.day}`);
        assert.ok(omen.tags?.includes(c.kind));
      }
    }
    assert.deepEqual([...kinds].sort(), ['fever', 'raiders', 'vultures', 'warband']);
  });

  test('the quiet stretch: the outposts are left alone after a crisis, and while one is on its way', () => {
    const state = guild('quiet');
    state.storyteller = { next: 10, count: 0 };
    for (let day = 2; state.storyteller.last === undefined; day++) {
      delete state.depot.raid;
      playStorytellerDay(state, day);
    }
    const last = state.storyteller.last!;
    assert.ok(last >= 10);
    assert.equal(troubleQuiet(state, last + 1), true);
    state.storyteller.next = last + 40;
    assert.equal(troubleQuiet(state, last + 20), false);
    playStorytellerDay(state, last + 38);
    assert.equal(troubleQuiet(state, last + 38), true, 'the signs are showing');
  });

  test('a raid it sends is bigger on Hard and at a richer Depot', () => {
    const state = guild('size');
    state.resources = { scrap: 0, rations: 0, meds: 0, ammo: 0, tech: 0, gas: 0 };
    const small = raidSize(state);
    state.settings.difficulty = 'hard';
    const hard = raidSize(state);
    state.resources = { scrap: 500, rations: 400, meds: 40, ammo: 200, tech: 60, gas: 0 };
    const rich = raidSize(state);
    assert.ok(small === 1.15 && hard > small && rich > hard && rich <= 1.69, `${small} ${hard} ${rich}`);
    state.settings.difficulty = 'gentle';
    state.resources = { scrap: 0, rations: 0, meds: 0, ammo: 0, tech: 0, gas: 0 };
    assert.ok(raidSize(state) < 1);
    // The band is bought with it.
    const threat = (size: number): number => {
      let t = 0;
      for (let i = 0; i < 40; i++) {
        const raid = { id: `r${i}`, by: 'raiders' as const, seed: `size-${i}`, day: 2, arrive: 0, until: 0, size };
        t += raidEnemies(state, raid, 3).reduce((sum, id) => sum + getEnemy(id).threat, 0);
      }
      return t;
    };
    assert.ok(threat(1.4) > threat(0.8) * 1.3, `${threat(1.4)} against ${threat(0.8)}`);
  });

  test('a fever goes round those at home, keeps them in bed, burns out; the Infirmary slows it and treats it', () => {
    let caught = 0;
    for (let i = 0; i < 20; i++) {
      const state = guild(`fever-${i}`);
      state.storyteller = { next: 3, kind: 'fever', warned: 1, count: 0 };
      playStorytellerDay(state, 3);
      assert.ok(state.storyteller.fever, 'it starts');
      const sick = (): number => state.survivors.filter((s) => hasTrait(s, FEVER_TRAIT)).length;
      assert.equal(sick(), 1);
      let most = 1;
      for (let day = 4; day <= 12; day++) {
        playStorytellerDay(state, day);
        most = Math.max(most, sick());
      }
      caught += most;
      assert.equal(state.storyteller.fever, undefined, 'it burns out');
      assert.ok(state.log.some((l) => l.text === 'The fever has burned itself out.'));
    }
    assert.ok(caught / 20 > 1.5, `${(caught / 20).toFixed(1)} down with it at once, on average`);
    const state = guild('infirmary');
    const open = feverSpread(state);
    state.buildings.infirmary = 3;
    assert.ok(feverSpread(state) < open);
    // Treated, a med each, by whoever works the Infirmary.
    const patient = state.survivors[1]!;
    patient.traits.push({ id: FEVER_TRAIT, gainedDay: 2, expiresDay: 9 });
    state.survivors[0]!.post = { building: 'infirmary' };
    state.resources.meds = 5;
    playDepotDay(state, 3, new Rng('treat'), emptySummary());
    assert.equal(hasTrait(patient, FEVER_TRAIT), false);
    assert.ok(state.resources.meds < 5);
  });

  test('older games: mercy on is Gentle, off is Standard', () => {
    for (const mercy of [true, false]) {
      const state = guild('old');
      const save = JSON.parse(serialize(state));
      save.version = 35;
      save.settings = { mercyMode: mercy };
      delete save.storyteller;
      const loaded = deserialize(JSON.stringify(save));
      assert.equal(loaded.settings.difficulty, mercy ? 'gentle' : 'standard');
    }
  });
});
