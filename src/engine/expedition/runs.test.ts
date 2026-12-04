import { roadLeft } from '../road.ts';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DAY_MS, HUNGER_STRESS, MAX_REPORTS, RADIO_WAIT, SAVE_VERSION, ROAD_TIME_PER_DAY } from '../constants.ts';
import { newGame } from '../game.ts';
import { locationState } from '../locations.ts';
import { adjustRelationship, becomePartners } from '../relationships.ts';
import { deserialize, serialize } from '../save.ts';
import { T0, openGame, testGame, testPlan } from '../test-utils.ts';
import { addTrait, hasTrait } from '../traits.ts';
import { addChronicle } from '../chronicle.ts';
import { assignPost, postedTo, trimPosts, workerSlots } from '../depot/buildings.ts';
import { Rng } from '../rng.ts';
import type { GameState, Run } from '../types.ts';
import { hungryCrew, planWarnings, rationsNeeded, rationsPacked, runDuration, unavailableReason, validatePlan } from './plan.ts';
import { advanceTime, dayStart } from '../depot/time.ts';
import { dayAt } from '../game.ts';
import { completeDueRuns, completeRun, dueRuns, estimateRisk, markReportRead, startRun, visibleBeats } from './runs.ts';

describe('planning', () => {
  test('a normal plan is valid', () => {
    const state = openGame();
    assert.deepEqual(validatePlan(state, testPlan(state)), []);
  });

  test('undiscovered locations, bad crews and missing supplies are rejected', () => {
    const state = testGame();
    assert.match(validatePlan(state, testPlan(state, 'the_glow'))[0]!, /not been discovered/);
    assert.match(validatePlan(state, testPlan(state, 'nowhere'))[0]!, /Unknown location/);
    assert.match(validatePlan(state, testPlan(state, 'maple_street', { crew: [] }))[0]!, /at least one/);
    const twice = [state.survivors[0]!.id, state.survivors[0]!.id];
    assert.ok(validatePlan(state, testPlan(state, 'maple_street', { crew: twice })).some((p) => /twice/.test(p)));
    assert.ok(validatePlan(state, testPlan(state, 'maple_street', { ammo: 9999 })).some((p) => /ammo/.test(p)));
  });

  test('an empty larder never stops a run: whoever has no ration goes out hungry', () => {
    const state = testGame('hungry');
    const plan = testPlan(state, 'rail_yard');
    const [a, b, c] = plan.crew.map((id) => state.survivors.find((s) => s.id === id)!);
    for (const s of [a!, b!, c!]) s.traits = s.traits.filter((t) => t.id !== 'glutton' && t.id !== 'drinker');

    state.resources.rations = 1;
    assert.deepEqual(validatePlan(state, plan), []);
    assert.deepEqual(
      hungryCrew(state, plan).map((s) => s.id),
      [b!.id, c!.id],
      'the ration goes to the first in the crew',
    );
    assert.equal(rationsPacked(state, plan), 1);
    assert.ok(planWarnings(state, plan).includes(`Not enough rations for everyone: ${b!.firstName} and ${c!.firstName} go out hungry (+${HUNGER_STRESS} stress each).`));

    state.resources.rations = 0;
    const solo = testPlan(state, 'rail_yard', { crew: [a!.id] });
    assert.ok(planWarnings(state, solo).includes(`No rations at the Depot: ${a!.firstName} goes out hungry (+${HUNGER_STRESS} stress).`));
    const stressBefore = a!.stress;
    const run = startRun(state, solo, T0);
    assert.equal(state.resources.rations, 0, 'nothing packed, nothing owed');
    assert.equal(run.rations, 0);
    assert.ok(run.beats[0]!.lines.some((l) => l.text === `${a!.firstName} goes out on an empty stomach.`));
    assert.ok(run.result.crew[0]!.stress > stressBefore);
  });

  test('the wounded and those already away cannot go', () => {
    const state = openGame();
    addTrait(state.survivors[0]!, 'badly_wounded', { day: 1 });
    assert.match(validatePlan(state, testPlan(state))[0]!, /badly wounded and needs rest/);
    state.survivors[0]!.traits = [];
    state.survivors[1]!.status = 'away';
    assert.match(validatePlan(state, testPlan(state))[0]!, /already out/);
  });

  test('slow crew members and sneaking make runs longer; long runs need more rations', () => {
    const state = openGame();
    for (const s of state.survivors) s.traits = [];
    const base = runDuration(state, testPlan(state, 'kessler_farm'));
    assert.equal(base, 25 * 60_000);
    assert.ok(runDuration(state, testPlan(state, 'kessler_farm', { approach: 'sneaky' })) > base);
    addTrait(state.survivors[0]!, 'bad_leg', { day: 1, force: true });
    assert.ok(runDuration(state, testPlan(state, 'kessler_farm')) > base);
    assert.equal(rationsNeeded(state, testPlan(state, 'rail_yard')), 3);
    assert.equal(rationsNeeded(state, testPlan(state, 'the_glow')), 3 * Math.ceil(runDuration(state, testPlan(state, 'the_glow')) / DAY_MS));
    addTrait(state.survivors[1]!, 'glutton', { day: 1 });
    assert.equal(rationsNeeded(state, testPlan(state, 'rail_yard')), 4);
  });

  test('warnings flag feuds, injuries and empty guns', () => {
    const state = openGame();
    const [a, b] = state.survivors;
    adjustRelationship(state, a!.id, b!.id, -200, { day: 1, silent: true });
    a!.hp = 1;
    a!.equipment.weapon = { uid: 'i900', defId: 'hunting_rifle', quality: 'common' };
    const warnings = planWarnings(state, testPlan(state, 'maple_street', { ammo: 0 }));
    assert.ok(warnings.some((w) => /feuding/.test(w)));
    assert.ok(warnings.some((w) => /is hurt/.test(w)));
    assert.ok(warnings.some((w) => /no ammo/.test(w)));
  });
});

describe('run lifecycle', () => {
  function start(seed = 'life', location = 'maple_street'): { state: GameState; run: Run } {
    const state = openGame(seed);
    const run = startRun(state, testPlan(state, location), T0);
    return { state, run };
  }

  test('starting a run takes supplies, marks the crew away and fixes the outcome', () => {
    const state = openGame('life');
    const before = structuredClone(state);
    const plan = testPlan(state);
    const run = startRun(state, plan, T0);
    assert.equal(state.resources.rations, before.resources.rations - rationsNeeded(before, plan));
    assert.equal(state.resources.meds, before.resources.meds - 2);
    assert.equal(state.resources.ammo, before.resources.ammo - 12);
    for (const id of plan.crew) assert.equal(state.survivors.find((s) => s.id === id)!.status, 'away');
    assert.equal(state.survivors[3]!.status, 'ready');
    assert.deepEqual(state.runs, [run]);
    // A fork on the way adds the half hour they wait on the radio if nobody answers (any crew since 2.8.2).
    assert.ok(run.returnAt > T0 && run.returnAt <= T0 + runDuration(before, plan) + (run.radio ? RADIO_WAIT : 0));
    assert.notDeepEqual(state.rng, before.rng, 'the seed came from the game rng');
    // Away survivors are untouched until the crew is back, but for their time on the road (3.35.0).
    assert.deepEqual(
      state.survivors.slice(0, 3).map(({ road: _road, ...s }) => ({ ...s, status: 'ready' })),
      before.survivors.slice(0, 3),
    );
    assert.throws(() => startRun(state, plan, T0), /already out/);
  });

  test('an hour on the road a game day (3.35.0): out again while there is time, then they rest until the next day', () => {
    const state = openGame('one-a-day');
    const plan = testPlan(state, 'rail_yard');
    const first = startRun(state, plan, T0);
    const day = dayAt(state, T0);
    assert.equal(dayAt(state, first.returnAt), day, 'a short run is back the same day');
    for (const id of plan.crew) assert.deepEqual(state.survivors.find((s) => s.id === id)!.road, { day, ms: first.returnAt - T0, runs: 1 });
    completeRun(state, first.id, first.returnAt);
    const fresh = state.survivors.filter((s) => plan.crew.includes(s.id) && s.status === 'ready');
    for (const s of fresh) assert.ok(!hasTrait(s, 'exhausted'), 'ten minutes out leaves most of the hour');
    assert.equal(roadLeft(fresh[0]!, day), ROAD_TIME_PER_DAY - (first.returnAt - T0));
    // Nearly the whole hour used: they may still set out, and the run may go over; back, they're done for the day.
    for (const s of fresh) s.road = { day, ms: ROAD_TIME_PER_DAY - 60_000, runs: 3 };
    const again = plan.crew.filter((id) => fresh.some((s) => s.id === id && !s.traits.some((t) => t.id === 'wounded' || t.id === 'badly_wounded')));
    const run = startRun(state, { ...plan, crew: again }, first.returnAt + 60_000);
    completeRun(state, run.id, run.returnAt);
    const back = state.survivors.filter((s) => again.includes(s.id) && s.status === 'ready');
    assert.ok(back.length > 0);
    for (const s of back) {
      assert.ok(hasTrait(s, 'exhausted'));
      assert.equal(unavailableReason(s), 'is exhausted and needs rest');
    }
    assert.ok(validatePlan(state, plan).some((p) => /exhausted/.test(p)));
    advanceTime(state, dayStart(state, day + 1));
    for (const s of back) assert.equal(unavailableReason(s), undefined, 'free again the next day');

    // Set out late in the day, back the next: they can go again straight away.
    const late = openGame('one-a-day-late');
    const latePlan = testPlan(late, 'rail_yard');
    const leave = dayStart(late, dayAt(late, T0) + 1) - 60_000;
    const lateRun = startRun(late, latePlan, leave);
    assert.ok(dayAt(late, lateRun.returnAt) > dayAt(late, leave));
    completeRun(late, lateRun.id, lateRun.returnAt);
    for (const s of late.survivors.filter((x) => latePlan.crew.includes(x.id) && x.status === 'ready')) assert.ok(!hasTrait(s, 'exhausted'));
  });

  test('the log is revealed as time passes', () => {
    const { run } = start();
    assert.equal(visibleBeats(run, T0).length, 1);
    assert.equal(visibleBeats(run, run.returnAt - 1).length, run.beats.length - 1);
    assert.equal(visibleBeats(run, run.returnAt).length, run.beats.length);
  });

  test('a run cannot be completed before the crew is back', () => {
    const { state, run } = start();
    assert.deepEqual(dueRuns(state, run.returnAt - 1), []);
    assert.throws(() => completeRun(state, run.id, run.returnAt - 1), /not back yet/);
    assert.deepEqual(dueRuns(state, run.returnAt), [run]);
  });

  test('crews that are back come home in the order they returned, as unread reports', () => {
    const state = openGame('due');
    const near = startRun(state, testPlan(state, 'rail_yard', {}, 1), T0);
    const far = startRun(state, { ...testPlan(state, 'kessler_farm', {}, 2), crew: state.survivors.slice(1, 3).map((s) => s.id) }, T0);
    assert.ok(near.returnAt < far.returnAt);

    assert.deepEqual(completeDueRuns(state, near.returnAt - 1), []);
    assert.deepEqual(
      completeDueRuns(state, near.returnAt).map((r) => r.id),
      [near.id],
    );
    assert.deepEqual(state.runs.map((r) => r.id), [far.id]);

    const later = completeDueRuns(state, far.returnAt + DAY_MS);
    assert.deepEqual(later.map((r) => r.id), [far.id]);
    assert.equal(state.runs.length, 0);
    assert.ok(state.reports.every((r) => !r.read));

    markReportRead(state, near.id);
    assert.equal(state.reports.find((r) => r.id === near.id)!.read, true);
    assert.equal(state.reports.find((r) => r.id === far.id)!.read, false);
    markReportRead(state, 'nope'); // unknown ids are ignored
  });

  test('completing a run applies exactly what was decided at departure', () => {
    const { state, run } = start('apply', 'drowned_mall');
    const before = structuredClone(state);
    const report = completeRun(state, run.id, run.returnAt + 5000);
    const r = run.result;

    assert.equal(state.runs.length, 0);
    assert.deepEqual(state.reports[0], report);
    assert.equal(report.summary.outcome, r.outcome);
    for (const after of r.crew) {
      if (after.status === 'dead') continue;
      const s = state.survivors.find((x) => x.id === after.id)!;
      assert.equal(s.status, 'ready');
      assert.equal(s.counters.runs, 1);
    }
    assert.equal(state.resources.scrap, before.resources.scrap + r.loot.scrap);
    assert.equal(state.resources.meds, before.resources.meds + r.loot.meds + r.medsLeft);
    assert.equal(state.resources.ammo, before.resources.ammo + r.loot.ammo + r.ammoLeft);
    assert.equal(state.stash.length, before.stash.length + r.items.length + r.deaths.length * 0);
    assert.equal(locationState(state, 'drowned_mall').runs, 1);
    assert.equal(locationState(state, 'drowned_mall').explored, r.exploredGain);
    assert.throws(() => completeRun(state, run.id, run.returnAt), /Unknown run/);
    // Nothing breaks when the state goes through a save.
    assert.deepEqual(deserialize(serialize(state)), state);
  });

  test('item ids found on runs never collide', () => {
    const state = openGame('ids');
    const seen = new Set<string>();
    let now = T0;
    for (let i = 0; i < 40; i++) {
      for (const s of state.survivors) {
        s.hp = 30;
        s.traits = s.traits.filter((t) => t.id !== 'wounded' && t.id !== 'badly_wounded' && t.id !== 'exhausted');
      }
      if (state.survivors.length < 3) break;
      const run = startRun(state, testPlan(state, 'checkpoint_bravo', { approach: 'sneaky' }), now);
      now = run.returnAt;
      completeRun(state, run.id, now);
      assert.ok(!seen.has(run.id));
      seen.add(run.id);
    }
    const uids = [...state.stash.map((i) => i.uid), ...state.survivors.flatMap((s) => Object.values(s.equipment).map((i) => i!.uid))];
    assert.equal(new Set(uids).size, uids.length);
    assert.ok(state.stash.length > 3, 'found some gear along the way');
    assert.ok(state.reports.length <= MAX_REPORTS);
  });

  test('scouting discovers new places', () => {
    const state = testGame('scout');
    state.resources.rations = 9999;
    let now = T0;
    for (let i = 0; i < 30 && !locationState(state, 'drowned_mall').discovered; i++) {
      for (const s of state.survivors) {
        s.hp = 30;
        s.traits = s.traits.filter((t) => t.id !== 'wounded' && t.id !== 'badly_wounded' && t.id !== 'exhausted');
      }
      const run = startRun(state, { ...testPlan(state, 'maple_street'), job: 'scout', approach: 'sneaky', meds: 0, ammo: 0 }, now);
      now = run.returnAt;
      completeRun(state, run.id, now);
    }
    assert.ok(locationState(state, 'drowned_mall').discovered || locationState(state, 'st_judes').discovered);
    assert.ok(state.log.some((l) => /^Discovered /.test(l.text)));
    assert.ok(locationState(state, 'maple_street').explored >= 10);
  });
});

describe('death', () => {
  /** Send close friends somewhere deadly until one of them dies. */
  function fatalRun(): { state: GameState; run: Run } {
    for (let i = 0; i < 400; i++) {
      const state = openGame(`fatal-${i}`);
      const ids = state.survivors.map((s) => s.id);
      for (let a = 0; a < ids.length; a++) {
        for (let b = a + 1; b < ids.length; b++) {
          adjustRelationship(state, ids[a]!, ids[b]!, 200, { day: 1, silent: true, useTraitMult: false });
        }
      }
      const run = startRun(state, testPlan(state, 'red_hand_camp', { retreat: 'never', job: 'hunt' }), T0);
      if (run.result.deaths.length === 1 && run.result.outcome !== 'lost') return { state, run };
    }
    throw new Error('no fatal run found');
  }

  test('the dead go to the Memorial, their gear comes home, and their friends are changed', () => {
    const { state, run } = fatalRun();
    const death = run.result.deaths[0]!;
    const gearCount = Object.keys(run.result.crew.find((s) => s.id === death.survivorId)!.equipment).length;
    const stashBefore = state.stash.length;
    const report = completeRun(state, run.id, run.returnAt);

    assert.ok(!state.survivors.some((s) => s.id === death.survivorId));
    const fallen = state.memorial.find((s) => s.id === death.survivorId)!;
    assert.equal(fallen.status, 'dead');
    assert.match(fallen.causeOfDeath!, /Killed by .* at Red Hand Camp/);
    assert.match(fallen.chronicle.at(-1)!.text, /^Died at Red Hand Camp/);
    assert.deepEqual(fallen.equipment, {});
    assert.equal(state.stash.length, stashBefore + gearCount + run.result.items.length);
    assert.equal(report.crewNames[death.survivorId], death.name);

    // Everyone was Bonded with them, including the one who stayed home.
    assert.equal(state.survivors.length, 3);
    for (const s of state.survivors) {
      assert.ok(hasTrait(s, 'grieving'), `${s.firstName} grieves`);
      assert.ok(hasTrait(s, 'haunted') || hasTrait(s, 'vengeful'), `${s.firstName} is marked by it`);
      const vengeful = s.traits.find((t) => t.id === 'vengeful');
      if (vengeful) assert.equal(vengeful.target, death.enemyType);
      assert.ok(s.chronicle.some((c) => c.text === `Mourned ${death.name}.`));
    }
    assert.ok(state.log.some((l) => l.text === `${death.name} died at Red Hand Camp.`));
  });

  test('losing a partner hits harder than losing a friend', () => {
    const { state, run } = fatalRun();
    const death = run.result.deaths[0]!;
    const dead = state.survivors.find((s) => s.id === death.survivorId)!;
    // The one who stayed home (couples form at the Depot, so the run's copy of a crew pair can't know).
    const partner = state.survivors.find((s) => !run.plan.crew.includes(s.id))!;
    becomePartners(state, partner, dead, 1);
    completeRun(state, run.id, run.returnAt);

    const grief = (id: string): number => state.survivors.find((s) => s.id === id)!.traits.find((t) => t.id === 'grieving')!.expiresDay!;
    const others = state.survivors.filter((s) => s.id !== partner.id);
    assert.ok(others.every((o) => grief(partner.id) > grief(o.id)), 'grieves longest');
    const their = partner.pronouns === 'he' ? 'his' : 'her';
    assert.ok(partner.chronicle.some((c) => c.text === `Lost ${death.name}, ${their} partner.`));
    assert.ok(others.every((o) => o.chronicle.some((c) => c.text === `Mourned ${death.name}.`)));
  });
});

describe('risk estimate', () => {
  test('ranks places sensibly and leaves the state alone', () => {
    const state = openGame('risk');
    const before = structuredClone(state);
    const safe = estimateRisk(state, testPlan(state, 'rail_yard'), 80);
    const deadly = estimateRisk(state, testPlan(state, 'the_glow', { retreat: 'never' }), 80);
    assert.deepEqual(state, before);
    assert.equal(safe.label, 'Low');
    assert.ok(deadly.label === 'Deadly' || deadly.label === 'High', deadly.label);
    assert.ok(deadly.downed > safe.downed + 0.3);
    assert.deepEqual(estimateRisk(state, testPlan(state, 'rail_yard'), 80), safe, 'same plan, same estimate');
  });
});

describe('save migration', () => {
  test('a version 3 save marks its old reports as read', () => {
    const state = openGame('v3');
    const run = startRun(state, testPlan(state), T0);
    completeRun(state, run.id, run.returnAt);
    const old = structuredClone(state) as unknown as Record<string, unknown>;
    old.version = 3;
    for (const r of old.reports as Record<string, unknown>[]) delete r.read;
    const loaded = deserialize(JSON.stringify(old));
    assert.equal(loaded.version, SAVE_VERSION);
    assert.equal(loaded.reports[0]!.read, true);
  });

  test('a version 1 save gains locations, runs and reports', () => {
    const state = newGame({ seed: 'old', now: T0 });
    const old: Record<string, unknown> = { ...structuredClone(state), version: 1 };
    delete old.locations;
    delete old.runs;
    delete old.reports;
    const loaded = deserialize(JSON.stringify(old));
    assert.equal(loaded.version, SAVE_VERSION);
    assert.deepEqual(loaded.runs, []);
    assert.deepEqual(loaded.reports, []);
    assert.equal(locationState(loaded, 'rail_yard').discovered, true);
    assert.equal(locationState(loaded, 'the_glow').discovered, false);
    assert.deepEqual(loaded.survivors, state.survivors);
  });
});

describe('coming home', () => {
  test('a post changed while someone was out sticks, and nobody overfills a building', () => {
    const state = openGame('home-post');
    for (const s of state.survivors) delete s.post;
    const [a, b, c] = state.survivors;
    assignPost(state, a!.id, { building: 'garden' });
    assignPost(state, b!.id, { building: 'garden' });
    const run = startRun(state, testPlan(state, 'maple_street', { crew: [a!.id] }), T0);
    assignPost(state, a!.id, undefined);
    assignPost(state, c!.id, { building: 'garden' });
    completeRun(state, run.id, run.returnAt);
    assert.equal(state.survivors.find((s) => s.id === a!.id)!.post, undefined);
    assert.deepEqual(
      postedTo(state, 'garden').map((s) => s.id).sort(),
      [b!.id, c!.id].sort(),
    );
  });

  test('what happened at the Depot meanwhile (grief, news, stress) survives the return', () => {
    const state = openGame('home-merge');
    const plan = testPlan(state, 'maple_street');
    const a = state.survivors.find((s) => s.id === plan.crew[0])!;
    a.traits = a.traits.filter((t) => t.id !== 'grieving');
    a.stress = 40;
    const run = startRun(state, plan, T0);
    const runStress = run.result.crew.find((s) => s.id === a.id)!.stress;
    // While the crew is out, a friend dies on another run and news arrives.
    const away = state.survivors.find((s) => s.id === a.id)!;
    addTrait(away, 'grieving', { day: 1, rng: new Rng('g') });
    addChronicle(away, 1, 'Mourned someone from another crew.');
    away.stress -= 10;
    completeRun(state, run.id, run.returnAt);
    const back = state.survivors.find((s) => s.id === a.id)!;
    assert.ok(hasTrait(back, 'grieving'));
    assert.ok(back.chronicle.some((c) => c.text === 'Mourned someone from another crew.'));
    assert.equal(back.stress, Math.max(0, runStress - 10));
    const days = back.chronicle.map((c) => c.day);
    assert.deepEqual(days, [...days].sort((x, y) => x - y), 'the Chronicle stays in day order');
  });

  test('an over-full building keeps those at home first', () => {
    const state = openGame('trim');
    for (const s of state.survivors) delete s.post;
    const [a, b, c] = state.survivors;
    for (const s of [a!, b!, c!]) s.post = { building: 'garden' };
    a!.status = 'away';
    const removed = trimPosts(state);
    assert.deepEqual(
      removed.map((r) => r.survivor.id),
      [a!.id],
    );
    assert.equal(postedTo(state, 'garden').length, workerSlots(state, 'garden'));
  });

  test('a save with an over-full building is put right when loaded, with a note in the news', () => {
    const state = openGame('v7');
    for (const s of state.survivors) delete s.post;
    for (const s of state.survivors.slice(0, 3)) s.post = { building: 'garden' };
    const old = structuredClone(state) as unknown as Record<string, unknown>;
    old.version = 7;
    const loaded = deserialize(JSON.stringify(old));
    assert.equal(postedTo(loaded, 'garden').length, workerSlots(loaded, 'garden'));
    assert.ok(loaded.log.some((l) => /had more workers than room, so .* is off it now\./.test(l.text)));
  });
});
