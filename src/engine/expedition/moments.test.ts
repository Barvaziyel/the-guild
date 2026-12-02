import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LOCATIONS } from '../content/index.ts';
import { advanceTime } from '../depot/time.ts';
import { Rng } from '../rng.ts';
import { T0, openGame, testPlan } from '../test-utils.ts';
import type { Beat, BeatMark, FightFilm } from '../types.ts';
import type { FightAct } from './command.ts';
import { bestMoment, keyAct, momentOf } from './moments.ts';
import { startRun } from './runs.ts';
import { simulateRun } from './sim.ts';

const FIGHTING = LOCATIONS.filter((l) => !l.market && l.id !== 'corwin_dam').map((l) => l.id);
const mark = (who: string, tags: string[], text = tags.join(' ')): BeatMark => ({ who, text, tags });
const beat = (marks: BeatMark[] = [], fight?: FightFilm): Beat => ({ at: 0, kind: 'travel', title: 't', lines: [{ text: 'line' }], ...(marks.length ? { marks } : {}), ...(fight ? { fight } : {}) });

describe('a run’s biggest moment (§7.17, 3.21.0)', () => {
  test('every line a run writes in a Chronicle is kept on the beat it was written in', () => {
    let seen = 0;
    for (let i = 0; i < 120; i++) {
      const state = openGame(`marks-${i % 6}`);
      const { result, beats } = simulateRun(state, testPlan(state, FIGHTING[i % FIGHTING.length]!, { job: i % 2 ? 'hunt' : 'scavenge', approach: 'aggressive' }), `m${i}`, T0);
      const marks = beats.flatMap((b) => (b.marks ?? []).filter((m) => !m.tags.includes('clue')).map((m) => `${m.who}|${m.text}`));
      const highlights = result.highlights.map((h) => `${h.survivorId}|${h.text}`);
      assert.deepEqual([...marks].sort(), [...highlights].sort(), `run ${i}`);
      seen += marks.length;
    }
    assert.ok(seen > 30, `lines seen: ${seen}`);
  });

  test('the biggest wins: a death over a kill, a kill over a scar, the later of two the same', () => {
    assert.equal(momentOf(mark('a', ['death']))?.kind, 'death');
    assert.equal(momentOf(mark('a', ['elite', 'e1', 'killed']))?.kind, 'elite');
    assert.equal(momentOf(mark('a', ['elite', 'e1']))?.kind, 'sighted');
    assert.equal(momentOf(mark('a', ['nemesis', 'n1', 'named']))?.kind, 'named');
    assert.equal(momentOf(mark('a', ['nemesis', 'n1', 'saw'])), undefined, 'seeing it die is the killer’s moment, not theirs');
    assert.equal(momentOf(mark('a', ['loss', 'b'])), undefined);
    const best = bestMoment([beat([mark('a', ['wound'])]), beat([mark('b', ['nemesis', 'n', 'killed'])]), beat([mark('c', ['trait', 'x'])])]);
    assert.deepEqual([best?.beat, best?.kind, best?.who], [1, 'nemesis', 'b']);
    assert.equal(bestMoment([beat([mark('b', ['nemesis', 'n', 'killed'])]), beat([mark('a', ['death'])])])?.kind, 'death');
    assert.equal(bestMoment([beat([mark('a', ['wound'], 'first')]), beat([mark('b', ['wound'], 'second')])])?.text, 'second');
    assert.equal(bestMoment([beat(), beat([mark('a', ['stat', 'grit'])])]), undefined, 'a stat going up isn’t one');
  });

  test('in a fight, the moment keeps the fight up to the blow that made it', () => {
    const acts: FightAct[] = [
      { round: 1, line: 1, by: 0, kind: 'hit', at: 'a', amount: 3 },
      { round: 1, line: 2, by: 'b', kind: 'hit', at: 0, amount: 4 },
      { round: 2, line: 3, by: 0, kind: 'hit', at: 'a', amount: 6, down: true },
      { round: 2, line: 4, by: 'b', kind: 'kill', at: 0 },
    ];
    const film = { start: { acts: [] }, end: { acts, over: true }, from: 0 } as unknown as FightFilm;
    assert.equal(keyAct(film, 'death', 'a'), 2);
    assert.equal(keyAct(film, 'nemesis', 'b'), 3);
    assert.equal(keyAct(film, 'fight'), 3);
    const best = bestMoment([beat([mark('a', ['death'])], film)])!;
    assert.equal(best.act, 2);
    assert.equal(best.fight?.end.acts.length, 3, 'nothing after the blow');
    // Nothing written at all: the biggest fight.
    const plain = bestMoment([beat([], film)])!;
    assert.deepEqual([plain.kind, plain.act, plain.text], ['fight', 3, 'line']);
  });

  test('a crew home: the report opens on its biggest moment, a fight’s kept to it, no other films', () => {
    let fights = 0;
    let checked = 0;
    for (let i = 0; i < 60 && checked < 12; i++) {
      const state = openGame(`best-${i % 5}`);
      state.rng = new Rng(`best${i}`).getState();
      const run = startRun(state, { ...testPlan(state, FIGHTING[i % FIGHTING.length]!, { job: 'hunt', approach: 'aggressive' }), lead: false }, T0);
      if (run.radio) continue;
      advanceTime(state, run.returnAt + 1);
      const report = state.reports.find((r) => r.id === run.id)!;
      assert.ok(report.beats.every((b) => !b.fight), 'no films on the beats');
      const best = report.best;
      if (!best) continue;
      checked++;
      assert.deepEqual(best, bestMoment(run.beats));
      if (best.fight) {
        fights++;
        assert.equal(best.fight.end.acts.length, best.act! + 1);
      }
    }
    assert.ok(checked >= 8 && fights >= 4, `${checked} moments, ${fights} in fights`);
  });
});
