import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng, startRun, type GameState, type Run } from '../engine/index.ts';
import { T0, openGame, testPlan } from '../engine/test-utils.ts';
import { FAR_LOOP, STAGE_W, trailSvg } from '../scene/index.ts';
import { FIGHT_LEAD_MS, LINE_MS, LITTLE_WINDOW_MS, SETTLE_MS, lastLine, littleLine, littleThing, momentCues, momentLength, momentLine, momentNow, trailMarks, watching } from './watch-view.ts';

/** A crew out on a run with a fight on it (and something before it). */
function outWith(kind: 'combat' | 'scavenge', seed: string): { state: GameState; run: Run; k: number } {
  for (let i = 0; i < 200; i++) {
    const state = openGame(`${seed}-${i % 5}`);
    state.rng = new Rng(`${seed}-${i}`).getState();
    const place = ['kessler_farm', 'maple_street', 'rail_yard', 'old_metro'][i % 4]!;
    const run = startRun(state, { ...testPlan(state, place, { job: kind === 'combat' ? 'hunt' : 'scavenge', approach: 'aggressive' }), lead: false }, T0);
    if (run.radio || run.lead) continue;
    const k = run.beats.findIndex((b, j) => j >= 1 && b.kind === kind && (kind === 'combat' ? !!b.fight : !b.fight));
    if (k >= 0) return { state, run, k };
  }
  throw new Error('no such run');
}

describe('watching a run (§7.17, 3.20.0)', () => {
  test('a moment plays only if it comes while watched, and for as long as it takes', () => {
    const { run, k } = outWith('combat', 'w-fight');
    const beat = run.beats[k]!;
    const at = run.departAt + beat.at;
    // Watching since before it came: it plays, from its time to its end.
    assert.equal(momentNow(run, at - 1, at - 60_000), undefined);
    const m = momentNow(run, at + 2000, at - 60_000)!;
    assert.equal(m.index, k);
    assert.equal(m.until, at + momentLength(beat));
    assert.equal(momentLength(beat), FIGHT_LEAD_MS + beat.fight!.end.acts.length * 720 + 3500);
    assert.equal(momentNow(run, m.until, at - 60_000), undefined, 'over');
    // Opened after it came: only live, so nothing plays (a second or so of grace at the moment itself).
    assert.equal(momentNow(run, at + 20_000, at + 10_000), undefined);
    assert.equal(momentNow(run, at + 1000, at + 500)?.index, k);
    // On the screen: the fight, not the trail's stamp.
    const w = watching(openGame('x'), run, at + 2000, at - 60_000);
    assert.equal(w.fight?.index, k);
    assert.equal(w.trail.stamp, undefined);
  });

  test('anything else is a stamp, its lines told one after another, a hazard shaking them', () => {
    const { state, run, k } = outWith('scavenge', 'w-find');
    const beat = run.beats[k]!;
    const at = run.departAt + beat.at;
    const w = watching(state, run, at + 500, at - 60_000);
    assert.equal(w.moment?.index, k);
    assert.equal(w.trail.doing, 'still', 'they stop for it');
    assert.equal(w.trail.stamp?.kind, 'scavenge');
    assert.equal(w.trail.stamp?.title, beat.title);
    assert.equal(w.shake, false);
    assert.equal(momentLine(w.moment!, at + 100), beat.lines[0]!.text);
    if (beat.lines.length > 1) assert.equal(momentLine(w.moment!, at + LINE_MS + 100), beat.lines[1]!.text);
    assert.deepEqual(momentCues(beat).map((c) => c.id), ['stamp', 'loot']);
    assert.deepEqual(momentCues({ ...beat, kind: 'hazard' }).map((c) => c.id), ['stamp', 'fall']);
    assert.equal(watching(state, { ...run, beats: run.beats.map((b, j) => (j === k ? { ...b, kind: 'hazard' as const } : b)) }, at + 500, at - 60_000).shake, true);
    // While it isn't playing, what happened last is under the scene, quietly.
    assert.equal(lastLine(run, at + momentLength(beat) + 1000, at - 60_000), beat.lines.at(-1)!.text);
  });

  test('on the way they walk, with now and then a little thing, the same whenever it is looked at', () => {
    const { state, run } = outWith('combat', 'w-walk');
    const doing = new Map<string, number>();
    for (let t = 0; t < 40 * LITTLE_WINDOW_MS; t += 1000) {
      const now = run.departAt + t;
      if (now >= run.returnAt) break;
      const little = littleThing(run, now, run.plan.crew.length);
      assert.deepEqual(littleThing(run, now, run.plan.crew.length), little);
      if (little) assert.ok(little.from <= now && now < little.to && little.who >= 0 && little.who < run.plan.crew.length);
      const w = watching(state, run, now, run.departAt);
      if (!w.moment && !w.fight) doing.set(w.trail.doing, (doing.get(w.trail.doing) ?? 0) + 1);
    }
    assert.ok((doing.get('walk') ?? 0) > (doing.get('rest') ?? 0) + (doing.get('look') ?? 0) + (doing.get('point') ?? 0), [...doing].join(' '));
    assert.ok(['rest', 'look', 'point'].some((d) => (doing.get(d) ?? 0) > 0), 'some little things');
  });

  test('whoever died doesn’t walk on, and the trail marks what has happened, a dot for what’s ahead', () => {
    const { state, run, k } = outWith('combat', 'w-dead');
    const who = run.plan.crew[0]!;
    const beats = run.beats.map((b, j) => (j === k ? { ...b, dead: [who] } : b));
    const dead = { ...run, beats };
    const after = run.departAt + run.beats[k]!.at + momentLength(run.beats[k]!) + 1000;
    assert.ok(watching(state, dead, after, run.departAt).trail.crew.every((c) => c.key !== who));
    assert.ok(watching(state, dead, run.departAt + 1000, run.departAt).trail.crew.some((c) => c.key === who), 'still with them before');
    const marks = trailMarks(run, run.departAt + run.beats[k]!.at);
    assert.equal(marks.length, run.beats.filter((b) => b.kind !== 'depart' && b.kind !== 'return').length);
    assert.ok(marks.every((m) => m.at >= 0 && m.at <= 1));
    assert.ok(marks.some((m) => m.kind === 'combat'), 'the fight is marked once it has come');
    const playing = trailMarks(run, run.departAt + run.beats[k]!.at, run.beats[k]);
    assert.equal(playing.some((m) => m.kind === 'combat'), false, 'a dot while it plays');
  });

  test('drawn: the place, the crew walking or still, a stamp over them', () => {
    const { state, run, k } = outWith('scavenge', 'w-draw');
    const walk = watching(state, run, run.departAt + 1000, run.departAt);
    const svg = trailSvg({ ...walk.trail, doing: 'walk' }, T0);
    assert.equal(svg.match(/class="tr-person"/g)?.length, walk.trail.crew.length);
    assert.match(svg, /class="tr-leg tr-leg-a"/);
    assert.doesNotMatch(svg, /is-still/);
    const at = run.departAt + run.beats[k]!.at;
    const stamped = trailSvg(watching(state, run, at + 200, at - 1000).trail, at + 200);
    assert.match(stamped, /class="trail is-still"/);
    assert.match(stamped, /class="tr-stamp"/);
    assert.match(trailSvg({ ...walk.trail, doing: 'rest' }, T0), /translate\(0 10\)/, 'down on one knee');
  });

  test('a little thing: they slow to a stop, it says what it is, then they set off again (3.28.2)', () => {
    const { state, run } = outWith('scavenge', 'w-ease');
    let little;
    for (let t = 0; t < 40 * LITTLE_WINDOW_MS && !little; t += 1000) {
      const l = littleThing(run, run.departAt + t, run.plan.crew.length);
      if (l && run.departAt + t === Math.ceil(l.from / 1000) * 1000 && l.to + SETTLE_MS < run.returnAt) little = l;
      else if (l) little = l;
    }
    assert.ok(little, 'a little thing on the way');
    const watch = (at: number) => watching(state, run, at, run.departAt);
    const slowing = watch(little.from + 100);
    assert.equal(slowing.trail.doing, 'walk');
    assert.equal(slowing.trail.pace, 'slowing');
    assert.ok(slowing.aside, 'said while they stop');
    const doing = watch(little.from + SETTLE_MS + 100);
    if (little.from + SETTLE_MS + 100 < little.to && !doing.moment) {
      assert.equal(doing.trail.doing, little.doing);
      assert.equal(doing.aside, slowing.aside);
    }
    const starting = watch(little.to + 100);
    if (!starting.moment) {
      assert.equal(starting.trail.doing, 'walk');
      assert.equal(starting.trail.pace, 'starting');
      assert.equal(starting.aside, undefined);
    }
    assert.equal(watch(little.to + SETTLE_MS + 100).trail.pace, undefined);
  });

  test('each little thing says who and what, solo or crew, the same every time', () => {
    const crew = [
      { first: 'Indy', female: false },
      { first: 'Vera', female: true },
    ];
    assert.match(littleLine({ doing: 'look', from: 0, to: 4000, who: 1 }, crew), /^Vera /);
    assert.match(littleLine({ doing: 'point', from: 0, to: 3500, who: 0 }, crew), /^Indy /);
    assert.equal(littleLine({ doing: 'rest', from: 5000, to: 13000, who: 0 }, crew), littleLine({ doing: 'rest', from: 5000, to: 13000, who: 0 }, crew));
    const solo = littleLine({ doing: 'rest', from: 1000, to: 9000, who: 0 }, [{ first: 'Vera', female: true }]);
    assert.match(solo, /^Vera /);
    assert.doesNotMatch(solo, /\b(They|they|the others)\b/);
  });

  test('the place drifts by behind them, slower than the ground, from where it stood still', () => {
    const { state, run } = outWith('scavenge', 'w-far');
    const trail = watching(state, run, run.departAt + 1000, run.departAt).trail;
    const svg = trailSvg({ ...trail, doing: 'walk' }, T0, T0 - 5000);
    assert.match(svg, /class="tr-far"/);
    assert.match(svg, /scale\(-1 1\)/, 'its mirror beside it');
    // However far it has slid, the stage still looks at drawing (3.28.2: past the mirror it went dark).
    const far = svg.slice(svg.indexOf('class="tr-far"'), svg.indexOf('class="tr-ground"'));
    const starts = [0, ...[...far.matchAll(/translate\((\d+) 0\)( scale\(-1 1\))?/g)].map((m) => Number(m[1]) - (m[2] ? STAGE_W : 0))].sort((x, y) => x - y);
    let reach = 0;
    for (const x of starts) {
      assert.ok(x <= reach, `a gap at ${reach}`);
      reach = Math.max(reach, x + STAGE_W);
    }
    assert.ok(reach >= FAR_LOOP + STAGE_W, 'drawn as far as a whole loop slides it');
    // The ground keeps to its own clock, behind the real one by the stops.
    assert.notEqual(svg, trailSvg({ ...trail, doing: 'walk' }, T0, T0));
    const look = trailSvg({ ...trail, doing: 'look', who: 1 }, T0);
    if (trail.crew.length > 1) assert.match(look, /class="tr-wonder"/);
  });

  test('a fight the crew called home about is one mark on the trail, not two', () => {
    for (let i = 0; i < 300; i++) {
      const state = openGame(`w-led-${i % 5}`);
      state.rng = new Rng(`w-led-${i}`).getState();
      const place = ['kessler_farm', 'maple_street', 'rail_yard', 'old_metro'][i % 4]!;
      const run = startRun(state, { ...testPlan(state, place, { job: 'hunt', approach: 'aggressive' }), lead: true }, T0);
      const stop = run.lead?.fights[0];
      if (!stop) continue;
      const marks = trailMarks(run, run.returnAt);
      const kinds = run.beats.filter((b, j) => b.kind !== 'depart' && b.kind !== 'return' && !run.lead!.fights.some((f) => f.fromBeat === j));
      assert.equal(marks.length, kinds.length);
      assert.equal(marks.length, run.beats.filter((b) => b.kind !== 'depart' && b.kind !== 'return').length - run.lead!.fights.length);
      return;
    }
    assert.fail('no led run');
  });
});
