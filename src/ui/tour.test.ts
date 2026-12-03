import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, newGame, openSystem, type GameState } from '../engine/index.ts';
import { T0, openGame } from '../engine/test-utils.ts';
import { fastForward } from './dev.ts';
import { memoryStore } from './persist.ts';
import { createPrefsStore } from './prefs.ts';
import { parseRoute, routeHash } from './route.ts';
import { createGameStore } from './store.ts';
import {
  FIRST_STEP,
  TIPS,
  TOUR_PARTS,
  TOUR_STEPS,
  firstBuildSuggestions,
  proseDays,
  proseDuration,
  nextPartStepId,
  nextStepId,
  tipNow,
  tipsFor,
  tipsSeenAtStart,
  tourCard,
  tourSteps,
  tourStep,
} from './tour.ts';

/** Every `data-tour="..."` in the screens and components. */
function tourTargetsInSource(): Set<string> {
  const dir = fileURLToPath(new URL('.', import.meta.url));
  const files = ['App.tsx', ...['screens', 'components'].flatMap((d) => readdirSync(join(dir, d)).map((f) => join(d, f)))];
  const found = new Set<string>();
  for (const f of files.filter((f) => f.endsWith('.tsx'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/data-tour="([a-z-]+)"|tour="([a-z-]+)"/g)) found.add(m[1] ?? m[2]!);
  }
  return found;
}

describe('tour', () => {
  test('steps have unique ids, known parts, and each part is one unbroken run of steps', () => {
    assert.equal(new Set(TOUR_STEPS.map((s) => s.id)).size, TOUR_STEPS.length);
    const parts = TOUR_PARTS.map((p) => p.id);
    const basics = TOUR_STEPS.filter((s) => s.basic);
    assert.deepEqual([...new Set(basics.map((s) => s.part))], parts, 'parts appear in order, each once');
    assert.equal(FIRST_STEP, TOUR_STEPS[0]!.id);
    // Everything else is a tip, with a screen to be shown on (3.25.1).
    for (const t of TIPS) {
      assert.equal(t.part, 'tip', t.id);
      assert.ok(t.on, `${t.id} has no screen`);
    }
    for (const b of basics) assert.ok(!b.on, b.id);
  });

  test('the opening tour is short: the basics, the rest met as it comes (3.25.1)', () => {
    const state = openGame('tour-short');
    assert.ok(tourSteps(state).length <= 16, `${tourSteps(state).length} steps`);
    assert.ok(TIPS.length >= 20);
  });

  test('everything the tour points at is on some screen', () => {
    const inSource = tourTargetsInSource();
    for (const step of TOUR_STEPS) {
      if (step.target) assert.ok(inSource.has(step.target), `nothing has data-tour="${step.target}" (step ${step.id})`);
    }
  });

  test('every step reads cleanly for a new game and an older one', () => {
    const fresh = openGame('tour-new');
    const older = openGame('tour-old');
    fastForward(older, T0, { runs: 6 });
    for (const state of [fresh, older]) {
      for (const step of TOUR_STEPS) {
        const text = step.text(state);
        assert.ok(text.length > 20 && text.length < 400, `${step.id}: ${text}`);
        assert.doesNotMatch(text, /undefined|NaN|\[object|\ba [AEIOU]/, `${step.id}: ${text}`);
        assert.match(text, /[.!?]$/, `${step.id} ends a sentence`);
        // The step's screen is a real route.
        const route = step.route(state);
        assert.deepEqual(parseRoute(routeHash(route)), route, step.id);
      }
    }
  });

  test('a first run is suggested at the safest place the Depot knows', () => {
    const state = openGame('tour-plan');
    const plan = tourStep('plan')!;
    const route = plan.route(state);
    assert.equal(route.screen, 'plan');
    assert.match(plan.text(state), /three people scavenging (the Rail Yard|Maple Street)\./);
  });

  test('the build suggestions follow what has been built', () => {
    const state = openGame('tour-build');
    const before = firstBuildSuggestions(state);
    assert.equal(before.length, 3);
    assert.match(before[0]!, /^Bunks level 2 \(\d+ scrap(, \d+ rations)?\) to make room for a recruit$/);
    assert.match(before[1]!, /^an Infirmary \(/);
    state.resources.scrap = 500;
    state.resources.tech = 50;
    build(state, 'infirmary', 1);
    const after = firstBuildSuggestions(state);
    assert.ok(!after.some((s) => s.includes('Infirmary')));
    // The first week asks for the Workshop itself, so it isn't suggested while that step is ahead (2.8.2).
    assert.ok(!after.some((s) => s.includes('Workshop')));
    delete state.story;
    assert.ok(firstBuildSuggestions(state).some((s) => s.includes('Workshop')), 'without the week, the next idea moves up');
  });

  test('the parts run from the Depot to what comes later, and the text matches the game (2.8.2)', () => {
    assert.deepEqual(TOUR_PARTS.map((p) => p.title), ['The Depot', 'Supplies and food', 'Your people', 'Runs', 'Building']);
    const part = (id: string) => tourStep(id)!.part;
    assert.equal(part('notices'), 'tip', 'asked before the tour instead (3.28.1)');
    assert.equal(part('corners'), 'tip');
    const state = openGame('tour-text');
    const text = (id: string) => tourStep(id)!.text(state);
    assert.match(text('vultures'), /Around game day 40, about five real days in,/);
    state.vultures.arrived = true;
    assert.match(text('vultures'), /has set up camp nearby\./);
    state.vultures.arrived = false;
    assert.match(text('decisions'), /Leave it 24 hours/);
    assert.match(text('radio'), /^Now and then a crew comes to a fork/);
    assert.doesNotMatch(text('radio'), /Radio Tower/, 'forks need no tower (2.8.2)');
    assert.match(text('raids'), /with a Radio Tower, call a crew home/);
    assert.doesNotMatch(text('lead'), /call home|radio/i, 'leading a fight needs no tower');
    assert.doesNotMatch(text('gate'), /floor/, 'nobody joins without a bed');
    assert.match(text('corners'), /^Nobody has been through the old depot yet\..*5 to 20 minutes/);
    // Shown again later from Settings, it says how far the Depot has got (2.8.3).
    state.corners.searched.push('ticket_office', 'signal_box', 'water_tower');
    assert.match(text('corners'), /^Five corners of the old depot are still to search\./);
    state.corners.searched.push('freight_car', 'cellar', 'coal_bunker', 'stationmaster');
    assert.match(text('corners'), /^One corner of the old depot is still to search\./);
    state.corners.searched.push('engine_shed');
    assert.match(text('corners'), /searched them all, so their tab is gone\.$/);
    assert.doesNotMatch(text('plan'), /tries|trial|went down/, 'the tour says how risky, not how that is worked out');
    assert.match(text('build-first'), /^Besides what Getting started asks for, good first goals: /);
  });

  /** A guild that has met everything: every step shows. */
  const everything = (): GameState => {
    const state = openGame('tour-all');
    state.vultures.arrived = true;
    state.elites = { the_switchman: { seen: 1, status: 'atLarge', fights: 0 } };
    return state;
  };

  test('Next walks every basic step, then ends', () => {
    const state = everything();
    const seen: string[] = [];
    for (let id: string | null = FIRST_STEP; id; id = nextStepId(state, id)) seen.push(id);
    assert.deepEqual(
      seen,
      TOUR_STEPS.filter((s) => s.basic).map((s) => s.id),
    );
    assert.equal(nextStepId(state, 'not-a-step'), null);
  });

  test('skipping a part goes to the start of the next part, and past the last part ends the tour', () => {
    const state = everything();
    assert.equal(nextPartStepId(state, 'welcome'), 'supplies');
    assert.equal(nextPartStepId(state, 'roster'), 'reach');
    assert.equal(nextPartStepId(state, 'days'), 'supplies');
    assert.equal(nextPartStepId(state, 'done'), null);
  });

  test('a new game\u2019s tour is its first day: nothing the story hasn\u2019t opened (3.14.0)', () => {
    const state = newGame({ seed: 'tour-new', now: T0, guided: true });
    const ids = tourSteps(state).map((s) => s.id);
    for (const open of ['welcome', 'gear', 'reach', 'plan', 'done']) assert.ok(ids.includes(open), open);
    // Next never lands on a closed step.
    for (let id: string | null = FIRST_STEP; id; id = nextStepId(state, id)) assert.ok(ids.includes(id), id);
    assert.equal(tourCard(state, 'welcome')!.partOf, `Part 1 of ${new Set(tourSteps(state).map((s) => s.part)).size}`);
    // A closed system's tip never shows; once the story opens it, it does.
    const driveIn = { screen: 'reach', id: 'drive_in' } as const;
    assert.ok(!tipsFor(state, driveIn, []).some((t) => t.id === 'market'));
    openSystem(state, 'market', 2);
    assert.ok(tipsFor(state, driveIn, []).some((t) => t.id === 'market'));
  });

  test('the card says where in the tour you are', () => {
    const state = openGame('tour-card');
    const first = tourCard(state, 'welcome')!;
    assert.equal(first.where, 'The Depot: 1 of 4');
    assert.equal(first.partOf, `Part 1 of ${TOUR_PARTS.length}`);
    assert.equal(first.last, false);
    assert.equal(first.lastInPart, false);
    const plan = tourCard(state, 'plan')!;
    assert.equal(plan.where, 'Runs: 2 of 3');
    assert.equal(plan.lastInPart, false);
    assert.equal(tourCard(state, 'out')!.lastInPart, true);
    assert.equal(tourCard(state, 'done')!.last, true);
    assert.equal(tourCard(state, 'gone'), null);
  });
});

describe('first-time tips (3.25.1)', () => {
  const yard = { screen: 'depot' } as const;
  const all = () => true;

  test('a tip shows on its screen once its thing is there, and not once seen', () => {
    const state = openGame('tips');
    const corners = { screen: 'depot', tab: 'corners' } as const;
    assert.equal(tipNow(state, corners, [], all)?.id, 'corners');
    assert.equal(tipNow(state, corners, [], (t) => t !== 'corners')?.id !== 'corners', true, 'not while its thing is off screen');
    assert.notEqual(tipNow(state, corners, ['corners'], all)?.id, 'corners');
    assert.notEqual(tipNow(state, yard, [], all)?.id, 'corners', 'not on the yard: they have a tab');
    assert.equal(tipNow(state, { screen: 'recruits' }, [], all)?.id, 'gate');
    assert.equal(tipNow(state, { screen: 'recruits' }, ['gate'], all), undefined);
    assert.equal(tipNow(state, { screen: 'survivor', id: state.survivors[0]!.id, tab: 'bonds' }, [], all)?.id, 'bonds');
    assert.equal(tipNow(state, { screen: 'plan', locationId: 'rail_yard', step: 'orders' }, [], all)?.id, 'lead');
  });

  test('the cards a tip is about come up only when they are there', () => {
    const state = openGame('tips-cards');
    const today = { screen: 'depot', tab: 'now' } as const;
    assert.equal(tipNow(state, today, [], () => false), undefined, 'no raid, fork, warband or decision on screen');
    assert.equal(tipNow(state, today, [], (t) => t === 'dilemma')?.id, 'decisions');
    assert.equal(tipNow(state, today, [], (t) => t === 'radio')?.id, 'radio');
  });

  test('running out of food is told only when it is short', () => {
    const state = openGame('tips-food');
    state.resources.rations = 500;
    assert.ok(!tipsFor(state, yard, []).some((t) => t.id === 'hungry'));
    state.resources.rations = 0;
    for (const p of state.survivors) delete p.post;
    assert.ok(tipsFor(state, yard, []).some((t) => t.id === 'hungry'));
  });

  test('a Depot that has been going a while has had the whole tour; a new one has seen no tips', () => {
    const fresh = openGame('tips-new');
    assert.deepEqual(tipsSeenAtStart(fresh), []);
    const older = openGame('tips-old');
    fastForward(older, T0, { runs: 6 });
    assert.deepEqual(tipsSeenAtStart(older), TIPS.map((t) => t.id));
  });

  test('tips are on by default and kept with the device settings', () => {
    const kv = memoryStore();
    const prefs = createPrefsStore(kv);
    assert.equal(prefs.get().tips, true);
    assert.equal(prefs.get().tipsSeen, undefined);
    prefs.set({ tipsSeen: ['corners'], tips: false });
    assert.deepEqual(createPrefsStore(kv).get().tipsSeen, ['corners']);
    assert.equal(createPrefsStore(kv).get().tips, false);
  });
});

test('durations read as prose', () => {
  assert.equal(proseDuration(10), '10 minutes');
  assert.equal(proseDuration(60), 'an hour');
  assert.equal(proseDuration(90), '1½ hours');
  assert.equal(proseDuration(150), '2½ hours');
  assert.equal(proseDuration(180), '3 hours');
  assert.equal(proseDays(5), 'five real days');
  assert.equal(proseDays(0.4), 'a real day');
});

describe('the tour and a new game', () => {
  const opts = { now: () => T0, newSeed: () => 'tour-seed' };

  test('a new game starts the tour, on first launch and from Settings', () => {
    const started: string[] = [];
    const kv = memoryStore();
    const store = createGameStore(kv, { ...opts, onNewGuild: (s) => started.push(s.seed) });
    assert.deepEqual(started, ['tour-seed']);
    store.newGuild();
    assert.equal(started.length, 2);
  });

  test('loading a saved guild does not', () => {
    const kv = memoryStore();
    createGameStore(kv, opts);
    let calls = 0;
    createGameStore(kv, { ...opts, onNewGuild: () => calls++ });
    assert.equal(calls, 0);
  });

  test('the tour step is kept with the device settings, off by default', () => {
    const kv = memoryStore();
    const prefs = createPrefsStore(kv);
    assert.equal(prefs.get().tour, null);
    prefs.set({ tour: 'garden' });
    assert.equal(createPrefsStore(kv).get().tour, 'garden');
  });
});
