import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { keepStray, sendOffStray } from './animals.ts';
import { decideCaptive, takeCaptive } from './captives.ts';
import { character, characterMods, farGone, leanTowards, leanings, likesIt, playCharacterDay, strength } from './character.ts';
import { CHARACTER_FADE, CHARACTER_FULL, CHARACTER_LEANS } from './constants.ts';
import { DILEMMAS, getDilemma } from './content/index.ts';
import { decideDilemma, startDilemma } from './dilemmas.ts';
import { Rng } from './rng.ts';
import { openGame, testSurvivor } from './test-utils.ts';
import { addTrait } from './traits.ts';
import type { GameState } from './types.ts';

const leaned = (open: number, mercy: number, seed = 'char'): GameState => {
  const state = openGame(seed);
  state.character = { open, mercy };
  return state;
};

describe('what kind of Depot (§9.14, 3.22.0)', () => {
  test('choices lean it, as far as it goes; it’s known for a leaning past the line, full a way past it', () => {
    const state = openGame('lean');
    assert.deepEqual(character(state), { open: 0, mercy: 0 });
    assert.deepEqual(leanings(state), []);
    leanTowards(state, { open: 20 }, 1);
    assert.deepEqual(leanings(state), []);
    leanTowards(state, { open: 10, mercy: -30 }, 1);
    assert.deepEqual(leanings(state), ['welcoming', 'ruthless']);
    assert.ok(state.log.some((l) => l.tags?.includes('character') && /open to anyone/.test(l.text)), 'the road says so');
    for (let i = 0; i < 30; i++) leanTowards(state, { mercy: -10 }, 1);
    assert.equal(character(state).mercy, -100, 'as far as it goes');
    assert.equal(strength(CHARACTER_LEANS), 0);
    assert.equal(strength(CHARACTER_FULL), 1);
    assert.equal(strength(-100), -1);
    assert.ok(Math.abs(strength((CHARACTER_LEANS + CHARACTER_FULL) / 2) - 0.5) < 1e-9);
    assert.deepEqual(farGone(state), ['ruthless']);
  });

  test('it fades back: what it did lately weighs more, and the road notices when it stops', () => {
    const state = leaned(60, 0);
    let days = 0;
    while (character(state).open > 30) {
      playCharacterDay(state, 10 + days);
      days++;
    }
    assert.ok(days > 80 && days < 120, `half gone in ${days} days`);
    assert.ok(Math.abs(Math.log(0.5) / Math.log(CHARACTER_FADE) - 99) < 2);
    while (leanings(state).length > 0) playCharacterDay(state, 10 + ++days);
    assert.ok(state.log.some((l) => /stopped saying the Depot takes anyone in/.test(l.text)));
  });

  test('each end is a trade-off', () => {
    const mid = characterMods(openGame('m'));
    assert.deepEqual(Object.values(mid), [1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0]);
    const welcoming = characterMods(leaned(100, 0));
    assert.ok(welcoming.wanderers > 2 && welcoming.traders > 1.5 && welcoming.rescues > 1.4, 'more at the gate');
    assert.ok(welcoming.raidGap < 1, 'and raiders sooner');
    const wary = characterMods(leaned(-100, 0));
    assert.ok(wary.wanderers < 0.5 && wary.traders < 0.5 && wary.rescues < 0.6, 'fewer at the gate');
    assert.ok(wary.raidGap > 1.2 && wary.raidSize < 1, 'and raiders later, and fewer of them');
    const merciful = characterMods(leaned(0, 100));
    assert.ok(merciful.join > 1.5 && merciful.vultures > 0, 'captives stay, the Vultures warm');
    assert.ok(merciful.toll > 1.3 && merciful.stareDc > 0, 'and raiders ask more, and don’t scare');
    const ruthless = characterMods(leaned(0, -100));
    assert.ok(ruthless.toll < 0.7 && ruthless.stareDc < 0 && ruthless.questionDc < 0 && ruthless.cache > 1.3, 'cheap tolls, captives who talk');
    assert.ok(ruthless.join === 0 && ruthless.vultures < 0 && ruthless.wanderers < 1, 'and none stay, the Vultures cool, strangers keep off');
  });

  test('the Depot’s people take it by their traits: some ease, some can’t stand it, and one may walk out', () => {
    const state = leaned(100, 100, 'mood');
    const [a, b] = state.survivors;
    a!.traits = a!.traits.filter((t) => !['cynic', 'generous', 'paranoid', 'loner', 'cautious', 'curious', 'optimist', 'greedy', 'hothead', 'hardened', 'vengeful', 'calm', 'loyal', 'animal_lover', 'cowardly'].includes(t.id));
    b!.traits = a!.traits.filter(() => false);
    addTrait(a!, 'generous', { day: 1, silent: true, force: true, rng: new Rng('g') });
    addTrait(b!, 'cynic', { day: 1, silent: true, force: true, rng: new Rng('c') });
    assert.equal(likesIt(state, a!), 1);
    assert.equal(likesIt(state, b!), -1);
    a!.stress = 50;
    b!.stress = 50;
    playCharacterDay(state, 5);
    assert.ok(a!.stress < 50 && b!.stress > 50, `${a!.stress} ${b!.stress}`);
    // Far gone, and at the end of their rope: someone who can't stand it walks out, now and then.
    let left = 0;
    for (let i = 0; i < 300 && !left; i++) {
      state.character = { open: 100, mercy: 100 };
      b!.stress = 90;
      playCharacterDay(state, 10 + i);
      if (!state.survivors.includes(b!)) left = i + 1;
    }
    assert.ok(left > 0, 'walked out');
    assert.ok(state.departed.some((d) => d.id === b!.id));
  });

  test('what the Depot does leans it: strays, captives, the decisions', () => {
    const state = openGame('do');
    state.depot.strays = [{ animal: { id: 'an1', kind: 'dog', name: 'Rex', since: 1 } as never, expiresDay: 9 }];
    keepStray(state, 'an1', 2);
    assert.ok(character(state).open > 0);
    state.depot.strays = [{ animal: { id: 'an2', kind: 'goat', name: 'Bea', since: 1 } as never, expiresDay: 9 }];
    sendOffStray(state, 'an2', 2);
    assert.equal(character(state).open, 0);
    const c = takeCaptive(state, 'raiders', 2, new Rng('cap'));
    decideCaptive(state, c.person.id, 'release', 0);
    assert.ok(character(state).mercy > 0, 'letting one go is merciful');
    // A decision's answer, whatever comes of it.
    const def = getDilemma('stranger_at_gate');
    const fresh = openGame('gate');
    fresh.survivors.push(testSurvivor('s9'));
    const d = startDilemma(fresh, 3, new Rng('g'), def.id);
    assert.ok(d, 'a stranger at the gate');
    const turnAway = def.choices.findIndex((ch) => ch.label.startsWith('Turn'));
    decideDilemma(fresh, turnAway, 0);
    assert.ok(character(fresh).open < 0, 'turning someone away is wary');
    for (const dd of DILEMMAS) for (const ch of dd.choices) for (const v of Object.values(ch.lean ?? {})) assert.ok(Math.abs(v as number) <= 12, `${dd.id}: ${ch.label}`);
  });
});
