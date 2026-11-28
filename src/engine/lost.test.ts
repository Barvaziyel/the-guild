import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BROADCAST_NAMES, FIRST_WEEK, STORY_SEEDS } from './content/index.ts';
import { applyHavenNews, newGame, playHavenDay, playStoryDay, startHaven } from './index.ts';
import { dreamerWords, LOST_ON_THE_LIST } from './haven.ts';
import { nameTheLost, passThePromise, promiseKeeper } from './lost.ts';
import { adjustRelationship } from './relationships.ts';
import { openGame, testSurvivor } from './test-utils.ts';
import type { GameState } from './types.ts';

const T0 = Date.UTC(2026, 10, 28, 8);

/** Died: out of the Depot and into the memorial. */
function dies(state: GameState, id: string): void {
  const i = state.survivors.findIndex((s) => s.id === id);
  state.memorial.push(state.survivors.splice(i, 1)[0]!);
}

describe('someone the Depot lost (3.17.0, step 5)', () => {
  test('the one whose story says they’re looking for their sister is the one, and she has a name the broadcast reads', () => {
    const state = openGame('caravan');
    const kid = state.survivors[2]!;
    kid.backstory = 'Kid’s caravan was scattered by raiders. She is still looking for her sister.';
    const lost = nameTheLost(state, 3)!;
    assert.equal(lost.of, kid.id);
    assert.equal(lost.relation, 'sister');
    assert.equal(lost.sex, 'she');
    assert.ok(BROADCAST_NAMES.she.includes(lost.name));
    assert.equal(lost.ofLast, kid.lastName);
    assert.equal(kid.backstory, 'Kid’s caravan was scattered by raiders. She is still looking for her sister.', 'it was already part of their story');
    assert.equal(nameTheLost(state, 9), lost, 'settled once');
  });

  test('otherwise a founder, whose story gains it; never a name someone at the Depot already has', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const state = openGame(seed);
      for (const s of state.survivors) s.backstory = 'Came from the south.';
      state.survivors[0]!.joinedDay = 0;
      for (const s of state.survivors.slice(1)) s.joinedDay = 0;
      state.survivors.push(testSurvivor('later', { joinedDay: 5, firstName: 'Maya' }));
      const lost = nameTheLost(state, 3)!;
      const who = state.survivors.find((s) => s.id === lost.of)!;
      assert.notEqual(who.id, 'later', 'a founder first');
      assert.ok(BROADCAST_NAMES[lost.sex].includes(lost.name));
      assert.notEqual(lost.name, 'Maya');
      assert.equal(lost.sex === 'she', lost.relation === 'sister' || lost.relation === 'daughter');
      if (who.age < 40) assert.ok(lost.relation === 'sister' || lost.relation === 'brother', `${who.age}: ${lost.relation}`);
      else assert.ok(lost.relation === 'son' || lost.relation === 'daughter', `${who.age}: ${lost.relation}`);
      assert.match(who.backstory, new RegExp(`${lost.relation}, ${lost.name}, went missing the day the camp burned\\.$`));
    }
  });

  test('in the first week: four hints, each the day after its step, in order; the stranger settles who it is', () => {
    const state = newGame({ seed: 'seeds', now: T0, guided: true });
    let day = 1;
    for (let i = 0; i < FIRST_WEEK.length - 1; i++) {
      claimStoryAnyway(state);
      for (let k = 0; k < 2; k++) {
        day += 1;
        playStoryDay(state, day);
      }
    }
    const seeds = state.story!.seeds!;
    assert.deepEqual(seeds.map((h) => h.id), STORY_SEEDS.map((s) => s.id));
    for (const h of seeds) {
      assert.doesNotMatch(h.text, /[{}]/, h.text);
      assert.ok(state.log.some((l) => l.text === h.text), 'in the news');
    }
    const lost = state.lost!;
    const stranger = seeds.find((h) => h.id === 'stranger')!;
    assert.ok(stranger.text.includes(lost.name) && stranger.text.includes(lost.ofName), stranger.text);
    assert.equal(new Set(seeds.map((h) => h.day)).size, seeds.length, 'one a day');
  });

  test('the broadcast: whoever keeps the promise hears the name, and is the one who will go east', () => {
    const state = openGame('air');
    const lost = nameTheLost(state, 2)!;
    startHaven(state, 8);
    const keeper = promiseKeeper(state)!;
    assert.equal(keeper.id, lost.of);
    assert.equal(state.haven!.dreamer?.id, keeper.id);
    assert.ok(keeper.chronicle.some((c) => c.text === `Heard ${lost.name}’s name on the broadcast from Haven.`));
    // Their lines at the fire and their goodbye are about finding them.
    const words = dreamerWords(state);
    assert.ok(words.lines.every((l) => l.text.includes(lost.name)));
    for (const t of [words.run, words.night, words.said, words.note, words.reason]) assert.ok(t.includes(lost.name), t);
  });

  test('if they die first, their partner keeps the promise, else whoever liked them best; and goes east in their place', () => {
    const state = openGame('heir');
    const lost = nameTheLost(state, 2)!;
    startHaven(state, 8);
    const [friend, other] = state.survivors.filter((s) => s.id !== lost.of);
    adjustRelationship(state, lost.of, friend!.id, 60, { day: 3 });
    adjustRelationship(state, lost.of, other!.id, 20, { day: 3 });
    dies(state, lost.of);
    playHavenDay(state, 10);
    assert.equal(lost.heir?.id, friend!.id);
    assert.equal(promiseKeeper(state)?.id, friend!.id);
    assert.equal(state.haven!.dreamer?.id, friend!.id, 'the one who goes east now');
    assert.ok(friend!.chronicle.some((c) => c.text === `Promised ${lost.ofName} to find ${lost.name} at Haven.`), JSON.stringify(friend!.chronicle.at(-1)));
    assert.ok(state.log.some((l) => l.text.startsWith(`${friend!.firstName} made ${lost.ofName} a promise`)));
    // And if the heir dies too, it passes on again, from them.
    dies(state, friend!.id);
    const next = passThePromise(state, 12)!;
    assert.ok(next && next.id !== friend!.id);
    assert.equal(lost.heir?.from, friend!.id);
    assert.ok(next.chronicle.some((c) => c.text === `Promised ${friend!.firstName} to find ${lost.name} at Haven.`));
  });

  test('their name is on Haven’s intake list, and the one keeping the promise reads it', () => {
    const state = openGame('list');
    const lost = nameTheLost(state, 2)!;
    startHaven(state, 8);
    const keeper = promiseKeeper(state)!;
    applyHavenNews(state, { lead: { clue: LOST_ON_THE_LIST, found: true, by: keeper.id } }, 'checkpoint_bravo', 20);
    assert.ok(state.log.some((l) => l.text === `${lost.name} is on it, near the top, with a tick beside the name.`));
    assert.ok(keeper.chronicle.some((c) => c.text === `Found ${lost.name}’s name on Haven’s intake list.`));
  });
});

/** Past the step under way, however it's met: these tests are about what's heard, not how a step is done. */
function claimStoryAnyway(state: GameState): void {
  state.story!.step += 1;
}
