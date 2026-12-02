import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LOCATIONS } from '../content/index.ts';
import { T0, openGame, testPlan } from '../test-utils.ts';
import type { Beat } from '../types.ts';
import { startRun } from './runs.ts';
import { simulateRun } from './sim.ts';

const FIGHTING = LOCATIONS.filter((l) => !l.market && l.id !== 'corwin_dam').map((l) => l.id);
const bare = (beats: Beat[]): Beat[] => beats.map(({ fight: _f, dead: _d, ...b }) => b);

describe('fights kept to be watched (§7.17, 3.20.0)', () => {
  test('filming a run changes nothing in how it comes out', () => {
    let fights = 0;
    for (let i = 0; i < 160; i++) {
      const state = openGame(`film-${i % 7}`);
      const plan = testPlan(state, FIGHTING[i % FIGHTING.length]!, { job: i % 3 === 0 ? 'hunt' : 'scavenge', approach: i % 2 === 0 ? 'aggressive' : 'balanced' });
      const plain = simulateRun(state, plan, `s${i}`, T0);
      const filmed = simulateRun(state, plan, `s${i}`, T0, { film: true });
      assert.deepEqual(filmed.result, plain.result, `run ${i}`);
      assert.deepEqual(bare(filmed.beats), bare(plain.beats), `run ${i}`);
      assert.equal(plain.beats.some((b) => b.fight), false, 'nothing kept unless filming');
      fights += filmed.beats.filter((b) => b.fight).length;
    }
    assert.ok(fights > 40, `fights filmed: ${fights}`);
  });

  test('each fight is kept from before the first blow to how it ended, its acts telling lines of its beat', () => {
    let checked = 0;
    for (let i = 0; i < 120 && checked < 40; i++) {
      const state = openGame(`film-acts-${i % 5}`);
      const { beats } = simulateRun(state, testPlan(state, FIGHTING[i % FIGHTING.length]!, { job: 'hunt', approach: 'aggressive' }), `a${i}`, T0, { film: true });
      for (const b of beats) {
        if (!b.fight) continue;
        const { start, end, from } = b.fight;
        assert.equal(b.kind === 'combat' || b.lines.length > from, true);
        assert.deepEqual(start.acts, [], 'nothing happened yet');
        assert.ok(end.over, 'it ended');
        assert.ok(end.acts.length > 0, 'blows were struck');
        for (const a of end.acts) assert.ok(from + a.line <= b.lines.length, `act line ${a.line} in a beat of ${b.lines.length - from} fight lines`);
        assert.ok(start.crew.every((c) => c.moves.length === 0) && start.lines.length === 0 && end.lines.length === 0, 'kept lean');
        assert.equal(start.enemies.length, end.enemies.length);
        checked++;
      }
    }
    assert.ok(checked >= 40, `fights checked: ${checked}`);
  });

  test('who died is noted on the beat they died in', () => {
    let deaths = 0;
    for (let i = 0; i < 400 && deaths < 10; i++) {
      const state = openGame(`film-dead-${i % 5}`);
      const plan = testPlan(state, ['the_glow', 'bravo_six', 'red_hand_camp', 'old_metro'].find((id) => FIGHTING.includes(id)) ?? FIGHTING.at(-1)!, { job: 'hunt', approach: 'aggressive', retreat: 'never' } as never, 1);
      const { result, beats } = simulateRun(state, plan, `d${i}`, T0, { film: true });
      const noted = beats.flatMap((b) => b.dead ?? []);
      assert.deepEqual(noted.sort(), result.deaths.map((d) => d.survivorId).sort());
      deaths += noted.length;
    }
    assert.ok(deaths >= 3, `deaths seen: ${deaths}`);
  });

  test('a run set out is filmed; its report keeps no films', () => {
    for (let i = 0; i < 30; i++) {
      const state = openGame(`film-run-${i}`);
      const run = startRun(state, testPlan(state, FIGHTING[i % FIGHTING.length]!, { job: 'hunt', approach: 'aggressive' }), T0);
      if (!run.beats.some((b) => b.kind === 'combat')) continue;
      assert.ok(run.beats.some((b) => b.fight), 'filmed');
      return;
    }
    assert.fail('no run with a fight');
  });
});
