import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng, advanceTime, startRun, type GameState, type RunReport } from '../engine/index.ts';
import { T0, openGame, testPlan } from '../engine/test-utils.ts';
import { roundFrames } from './battle-view.ts';
import { CLIP_BLOWS, MOMENT_WORDS, clipLength, momentClip, momentStampCues, momentView } from './moment-view.ts';

/** Reports of crews home, each with a biggest moment: `fight` ones with a fight to it, or not. */
function reports(fight: boolean, n: number): { state: GameState; report: RunReport }[] {
  const out: { state: GameState; report: RunReport }[] = [];
  for (let i = 0; i < 120 && out.length < n; i++) {
    const state = openGame(`moment-${i % 5}`);
    state.rng = new Rng(`mv${i}`).getState();
    const place = ['kessler_farm', 'maple_street', 'rail_yard', 'old_metro', 'drowned_mall'][i % 5]!;
    const run = startRun(state, { ...testPlan(state, place, { job: fight ? 'hunt' : 'scavenge', approach: 'aggressive' }), lead: false }, T0);
    advanceTime(state, run.returnAt + 1);
    const report = state.reports.find((r) => r.id === run.id);
    if (report?.best && !!report.best.fight === fight) out.push({ state, report });
  }
  return out;
}

describe('the report opens on the run’s biggest moment (§7.17, 3.21.0)', () => {
  test('in a fight: the last few blows up to the one that made it, and nothing after', () => {
    const found = reports(true, 8);
    assert.ok(found.length >= 6, `${found.length}`);
    for (const { state, report } of found) {
      const m = report.best!;
      const clip = momentClip(m)!;
      const all = roundFrames(m.fight!.start, m.fight!.end);
      const played = roundFrames(clip.before, clip.after);
      assert.equal(clip.after.acts.length, m.act! + 1, 'up to the blow');
      assert.equal(played.length, Math.min(CLIP_BLOWS, m.act! + 1), 'a few blows');
      // Played from where the clip starts, it comes out where the whole fight was at that blow.
      assert.deepEqual(played.at(-1)!.hp, all[m.act!]!.hp);
      assert.deepEqual(played.at(-1)!.state, all[m.act!]!.state);
      assert.equal(clip.after.over, undefined, 'not over yet, as far as the stage shows');
      assert.ok(clipLength(m) >= played.length * 720);
      const v = momentView(state, report)!;
      assert.ok(v.clip && !v.trail);
      assert.equal(v.word, m.kind === 'fight' && m.fight!.end.over === 'won' ? 'Won' : MOMENT_WORDS[m.kind]);
      assert.equal(v.text, m.text);
    }
  });

  test('anything else: the crew there, standing, and whose it was', () => {
    const found = reports(false, 4);
    assert.ok(found.length >= 1, 'a moment outside a fight');
    for (const { state, report } of found) {
      const m = report.best!;
      const v = momentView(state, report)!;
      assert.equal(v.clip, undefined);
      assert.equal(v.trail?.doing, 'still');
      assert.equal(v.trail?.stamp, undefined, 'only the moment’s own stamp');
      assert.deepEqual(v.beat, { kind: report.beats[m.beat]!.kind, title: report.beats[m.beat]!.title });
      if (m.who) assert.equal(v.who?.id, m.who);
      const dead = new Set(report.beats.slice(0, m.beat + 1).flatMap((b) => b.dead ?? []));
      assert.ok(v.trail!.crew.every((c) => !dead.has(c.key)), 'nobody who died by then');
    }
  });

  test('every moment has its word, and its sound as the word comes down', () => {
    for (const [kind, word] of Object.entries(MOMENT_WORDS)) {
      assert.ok(word.length > 0 && word.length <= 14, `${kind}: ${word}`);
      assert.equal(word[0], word[0]!.toUpperCase());
    }
    assert.deepEqual(momentStampCues('death').map((c) => c.id), ['stamp', 'death']);
    assert.deepEqual(momentStampCues('wound').map((c) => c.id), ['stamp']);
  });
});
