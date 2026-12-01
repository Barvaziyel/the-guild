import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BROADCAST_NAMES, HAVEN_ON_AIR, broadcastNames, sawHavenRoad, seenBroadcastNight, startHaven, type GameState } from '../engine/index.ts';
import { openGame } from '../engine/test-utils.ts';
import { aheadSketchSvg } from '../scene/index.ts';
import { broadcastShots, journalAhead, listeners } from './broadcast-view.ts';
import { SPRITE } from './sounds.ts';

/** Four at home at the Depot, the third still looking for a sister; the broadcast heard on day 9. */
function heard(seed = 'night'): GameState {
  const state = openGame(seed);
  state.survivors[2]!.backstory = 'Her caravan was scattered by raiders. She is still looking for her sister.';
  startHaven(state, 9);
  return state;
}

const cuesOf = (shots: ReturnType<typeof broadcastShots>): string[] => shots.flatMap((s) => s.sound.cues.map((c) => c.id));

describe('the night of the broadcast (3.17.0, step 5)', () => {
  test('heard on the air: the night is due, and the one looking for her sister is the one who keeps the promise', () => {
    const state = heard();
    assert.equal(state.haven!.tonight, true);
    assert.equal(listeners(state).keeper?.id, state.survivors[2]!.id);
  });

  test('everyone at the radio, the dial turned, the voice line by line, the names, the keeper’s face on the lost one’s, and Haven’s tune', () => {
    const state = heard();
    const shots = broadcastShots(state);
    const lost = state.lost!;
    // Up close at the foot of the tower, the radio on its crate: the four of them walk in along the ground, once,
    // one after another, from out of the picture.
    assert.match(shots[0]!.caption, /^That night everyone at the Depot came to the foot of the new tower/);
    assert.match(shots[0]!.svg!, /viewBox="228 30 172 300" preserveAspectRatio="xMidYMid slice"/);
    assert.equal((shots[0]!.svg!.match(/@keyframes yg[a-z0-9]+-w\{/g) ?? []).length, 4);
    assert.match(shots[0]!.svg!, /animation:yg[a-z0-9]+-w [\d.]+s linear 0s 1 both/);
    assert.deepEqual(shots[0]!.sound.music, [{ id: null, at: 0 }]);
    // The dial: static, its whistle, the squelch, then the four lines as Aviel recorded them, in order, captioned.
    const tuning = shots[1]!;
    assert.match(tuning.svg!, /rd-set is-tuning/);
    assert.deepEqual(
      tuning.sound.cues.map((c) => c.id),
      ['static', 'dial', 'squelch', 'on_air_line_1', 'on_air_line_2', 'on_air_line_3', 'on_air_line_4'],
    );
    assert.deepEqual(
      tuning.then!.map((l) => l.text),
      HAVEN_ON_AIR.lines.map((l) => `“${l}”`),
    );
    for (const shot of shots) {
      let at = 0;
      for (const l of shot.then ?? []) {
        assert.ok(l.at > at && l.at * 1000 < shot.ms, `${l.text} at ${l.at}s in a ${shot.ms} ms shot`);
        at = l.at;
      }
      for (const c of shot.sound.cues) assert.ok((c.delay ?? 0) * 1000 < shot.ms, `${c.id} plays before the shot ends`);
    }
    // The names: two on the radio, then the lost one’s on the keeper’s face, then the last.
    const names = broadcastNames(state);
    assert.equal(names[2], lost.name);
    assert.deepEqual(shots[2]!.then!.map((l) => l.text), [`“${names[0]}.”`, `“${names[0]}. ${names[1]}.”`]);
    assert.match(shots[3]!.svg!, new RegExp(`aria-label="${state.survivors[2]!.firstName}, by the radio"`));
    assert.equal(shots[3]!.caption, `“${lost.name}.”`);
    assert.deepEqual(shots[3]!.sound.cues.map((c) => c.id), [`on_air_${names[2]!.toLowerCase()}`, `on_air_${names[3]!.toLowerCase()}`]);
    // "This is Haven. Come home." and the tune comes in with it.
    const after = shots[4]!;
    assert.equal(after.then![0]!.text, `“${HAVEN_ON_AIR.after[1]}”`);
    assert.deepEqual(after.sound.music, [{ id: 'haven', at: after.then![0]!.at }]);
    // Then who hopes, who doubts, and the keeper: not a word, and the name comes round again on the hour.
    const reactions = shots.slice(5);
    assert.equal(reactions.length, 3);
    assert.match(reactions[0]!.caption, /laughs, once/);
    assert.match(reactions[1]!.caption, /Ask what they want for it/);
    const k = state.survivors[2]!;
    const [they, their] = k.pronouns === 'she' ? ['She', 'her'] : ['He', 'his'];
    assert.equal(reactions[2]!.caption, `${k.firstName} doesn’t say a word. ${they} sits by the radio all night, and every hour ${their} ${state.lost!.relation}’s name comes round again.`);
    // Every sound is in the sprite.
    for (const id of cuesOf(shots)) assert.ok(id in SPRITE, id);
  });

  test('the names: four of the recorded ones, nobody’s at the Depot, the lost one third', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const state = heard(seed);
      const names = broadcastNames(state);
      assert.equal(new Set(names).size, 4);
      assert.equal(names[2], state.lost!.name);
      for (const n of names) {
        assert.ok([...BROADCAST_NAMES.she, ...BROADCAST_NAMES.he].includes(n), n);
        assert.ok(!state.survivors.some((s) => s.firstName === n), `${n} is someone at the Depot`);
      }
    }
  });

  test('with the one who lost her out on a run, the four names come over the radio and nobody’s face is lit by them', () => {
    const state = heard();
    state.survivors[2]!.status = 'away';
    const shots = broadcastShots(state);
    assert.ok(!shots.some((s) => s.caption === `“${state.lost!.name}.”`));
    assert.equal(shots[2]!.then!.length, 4);
    assert.ok(!shots.some((s) => /doesn’t say a word/.test(s.caption)));
  });

  test('alone at the radio, or nobody home: the lines say so, and nobody reacts to anyone', () => {
    const one = heard();
    for (const s of one.survivors.slice(1)) s.status = 'away';
    const solo = broadcastShots(one);
    assert.match(solo[0]!.caption, /^That night \S+ came alone to the foot of the new tower/);
    assert.ok(!solo.some((s) => /laughs, once|Ask what they want/.test(s.caption)));
    const none = heard();
    for (const s of none.survivors) s.status = 'away';
    const empty = broadcastShots(none);
    assert.equal(empty[0]!.caption, 'That night the new radio crackled away to an empty yard.');
    assert.equal(empty[1]!.caption, 'Mostly static. The dial, a hair at a time.');
  });

  test('watched: the night is done, the Haven tab’s first look is still to come, then that too', () => {
    const state = heard();
    seenBroadcastNight(state);
    assert.equal(state.haven!.tonight, undefined);
    assert.equal(state.haven!.firstLook, true);
    seenBroadcastNight(state);
    sawHavenRoad(state);
    assert.equal(state.haven!.firstLook, undefined);
  });

  test('the page for the road east: five things ahead, each a sketch and a word', () => {
    const ahead = journalAhead();
    assert.deepEqual(
      ahead.map((a) => a.label),
      ['Clues', 'The Vultures', 'The Glow', 'The highway', 'The truth'],
    );
    for (const a of ahead) assert.match(aheadSketchSvg(a.id), /^<svg[^>]*viewBox="0 0 64 64"[^>]*>.+<\/svg>$/);
  });
});
