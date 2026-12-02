import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { WANT_DONE_RELIEF } from './constants.ts';
import { advanceTime } from './depot/time.ts';
import { completeRun, startRun } from './expedition/runs.ts';
import { adjustRelationship, pairKey, relationshipLabel } from './relationships.ts';
import { Rng } from './rng.ts';
import { T0, openGame, testPlan, testSurvivor } from './test-utils.ts';
import { hasTrait } from './traits.ts';
import type { GameState, Want, WantKind } from './types.ts';
import { grumbleAtDeparture, hauntedThere, playWantsDay, wantDone, wantLapsed, wantOf, wantsAfterRun } from './wants.ts';

const want = (state: GameState, who: string, kind: WantKind, target: string, extra: Partial<Want> = {}): Want => {
  const w: Want = { id: `w-${kind}`, who, kind, target, day: 2, until: 14, ...extra };
  state.wants = [...(state.wants ?? []), w];
  return w;
};

/** A friend of the first survivor's who died at Maple Street. */
function lostFriend(state: GameState): void {
  const dead = testSurvivor('gone', { firstName: 'Rosa', status: 'dead', causeOfDeath: 'Killed by a rad hound at Maple Street' });
  state.memorial.push(dead);
  const a = state.survivors[0]!.id;
  state.relationships[pairKey(a, 'gone')] = { a: a < 'gone' ? a : 'gone', b: a < 'gone' ? 'gone' : a, score: 70, flags: [] };
}

describe('what people want (3.19.0)', () => {
  test('now and then someone wants something, at most a couple at once, each different and told in the news', () => {
    const state = openGame('wants');
    const kinds = new Set<string>();
    for (let day = 2; day < 400; day++) {
      playWantsDay(state, day);
      assert.ok((state.wants?.length ?? 0) <= 2);
      for (const w of state.wants ?? []) kinds.add(w.kind);
      // Seen to at once, so more can come.
      if (day % 7 === 0) for (const w of [...(state.wants ?? [])]) wantDone(state, w, day, new Rng('d'));
    }
    assert.ok(kinds.has('rest') && kinds.has('trinket') && kinds.size >= 3, [...kinds].join(' '));
    assert.ok(state.log.some((l) => l.tags?.includes('want') && / wants /.test(l.text)));
  });

  test('seen to at home: a day off, a post, a trinket worn, a nemesis dead; relief and closeness', () => {
    const state = openGame('done');
    const [a, b] = state.survivors as [NonNullable<GameState['survivors'][0]>, NonNullable<GameState['survivors'][0]>];
    a.stress = 40;
    a.post = undefined;
    want(state, a.id, 'rest', a.id, { day: 3 });
    playWantsDay(state, 3);
    assert.ok(wantOf(state, a.id), 'not the day it was asked');
    playWantsDay(state, 4);
    assert.equal(wantOf(state, a.id), undefined);
    assert.equal(a.stress, 40 - WANT_DONE_RELIEF);
    assert.match(a.chronicle.at(-1)!.text, /Had a day off/);
    want(state, b.id, 'post', 'garden');
    b.post = { building: 'garden' };
    playWantsDay(state, 5);
    assert.equal(wantOf(state, b.id), undefined);
    want(state, a.id, 'trinket', 'old_photo');
    a.equipment.trinket = { id: 'i-photo', defId: 'old_photo', quality: 'standard' } as never;
    playWantsDay(state, 6);
    assert.equal(wantOf(state, a.id), undefined);
    state.nemeses.push({ id: 'n1', name: 'Old Scratch', enemyId: 'rad_hound', locationId: 'maple_street', status: 'dead', downed: [a.id], killed: [], escapes: 0, bornDay: 1, history: [] });
    want(state, a.id, 'nemesis', 'n1');
    playWantsDay(state, 7);
    assert.equal(wantOf(state, a.id), undefined);
    assert.match(a.chronicle.at(-1)!.text, /Saw Old Scratch dead/);
  });

  test('a place: done once a crew home went there with them; back where a friend died, the ghost is laid', () => {
    const state = openGame('place');
    const a = state.survivors[0]!;
    lostFriend(state);
    a.traits.push({ id: 'haunted', gainedDay: 1 });
    want(state, a.id, 'place', 'maple_street', { why: 'lost', dead: 'gone' });
    wantsAfterRun(state, [state.survivors[1]!.id], 'maple_street', 5);
    assert.ok(wantOf(state, a.id), 'not on that crew');
    wantsAfterRun(state, [a.id], 'kessler_farm', 5);
    assert.ok(wantOf(state, a.id), 'somewhere else');
    wantsAfterRun(state, [a.id], 'maple_street', 6);
    assert.equal(wantOf(state, a.id), undefined);
    assert.equal(hasTrait(a, 'haunted'), false);
  });

  test('let lapse: stress and sour days; already sour, they may walk out', () => {
    let left = 0;
    for (let i = 0; i < 40; i++) {
      const state = openGame(`lapse-${i}`);
      const a = state.survivors[0]!;
      want(state, a.id, 'rest', a.id, { until: 5 });
      a.post = { building: 'garden' };
      playWantsDay(state, 6);
      assert.equal(wantOf(state, a.id), undefined);
      assert.ok(hasTrait(a, 'resentful'));
      want(state, a.id, 'trinket', 'music_box', { until: 7 });
      playWantsDay(state, 8);
      if (!state.survivors.includes(a)) left++;
    }
    assert.ok(left > 2 && left < 20, `${left} of 40 walked out`);
  });

  test('they grumble but go: a feud in the crew, someone Haunted sent back; and anyone who asked not to be sent with someone', () => {
    const state = openGame('grumble');
    const [a, b, c] = state.survivors as [any, any, any];
    adjustRelationship(state, a.id, b.id, -90, { day: 1, silent: true });
    assert.equal(relationshipLabel(state, a.id, b.id), 'feud');
    lostFriend(state);
    a.traits.push({ id: 'haunted', gainedDay: 1 });
    assert.equal(hauntedThere(state, a, 'maple_street'), true);
    want(state, c.id, 'apart', b.id);
    const before = [a.stress, b.stress];
    grumbleAtDeparture(state, testPlan(state, 'maple_street', { crew: [a.id, b.id, c.id] }), 3);
    assert.ok(a.stress > before[0] + 15 && b.stress > before[1]);
    assert.match(a.chronicle.map((e: { text: string }) => e.text).join(' '), /still feuding.*Sent back to Maple Street/);
    assert.equal(wantOf(state, c.id), undefined);
    assert.ok(hasTrait(c, 'resentful'));
  });

  test('through a whole run: sent, played and home, the want to go is done', () => {
    const state = openGame('run-want');
    const plan = testPlan(state, 'maple_street');
    want(state, plan.crew[0]!, 'place', 'maple_street', { why: 'see' });
    const run = startRun(state, plan, T0);
    advanceTime(state, run.returnAt + 1);
    if (state.runs.some((r) => r.id === run.id)) completeRun(state, run.id, run.returnAt + 1);
    const back = run.result.crew.find((s) => s.id === plan.crew[0])!;
    if (back.status !== 'dead') assert.equal(wantOf(state, plan.crew[0]!), undefined);
  });
});
