import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { getLocation } from './content/index.ts';
import { DAY_MS, NEST_DANGER, NEST_MAX } from './constants.ts';
import {
  advanceTime,
  applyHappeningNews,
  buyProblems,
  completeRun,
  createItem,
  happeningFor,
  happeningsAt,
  happeningsOn,
  nestAt,
  playReachDay,
  startRun,
  validatePlan,
  withNest,
  type GameState,
  type Happening,
  type RunPlan,
} from './index.ts';
import { neighbours } from './vultures.ts';
import { T0, openGame } from './test-utils.ts';

function everywhere(seed: string): GameState {
  const state = openGame(seed);
  for (const id of Object.keys(state.locations)) state.locations[id]!.discovered = true;
  return state;
}

function withHappening(seed: string, h: Omit<Happening, 'id' | 'from'>): GameState {
  const state = openGame(seed);
  state.resources = { scrap: 300, rations: 100, meds: 20, ammo: 60, tech: 40, gas: 20 };
  state.locations[h.at]!.discovered = true;
  state.reach = { happenings: [{ id: 'h1', from: 1, ...h }], next: 999, count: 1 };
  return state;
}

function kitted(state: GameState): string[] {
  const crew = state.survivors.slice(0, 3);
  crew.forEach((x, k) => {
    x.equipment.weapon = createItem(state, k === 2 ? 'hunting_rifle' : 'machete', 'solid');
    x.equipment.armor = createItem(state, 'scrap_vest', 'solid');
    for (const st of ['grit', 'brawn', 'aim', 'wits', 'nerve'] as const) x.stats[st] += 1;
  });
  return crew.map((x) => x.id);
}

const plan = (state: GameState, place: string, job: RunPlan['job'], extra: Partial<RunPlan> = {}): RunPlan => ({
  locationId: place,
  crew: state.survivors.slice(0, 3).map((x) => x.id),
  job,
  meds: 2,
  ammo: 10,
  approach: 'balanced',
  retreat: 'downed',
  ...extra,
});

describe('what comes and goes in the Reach (§9.16)', () => {
  test('something turns up every day or two, at a place the Depot knows, and goes again', () => {
    const state = everywhere('reach-days');
    for (let d = 1; d <= 120; d++) advanceTime(state, T0 + d * DAY_MS);
    const said = state.log.filter((e) => e.tags?.includes('reach'));
    const turned = state.reach!.count;
    assert.ok(turned >= 8 && turned <= 20, `${turned} in 15 real days`);
    for (const h of state.reach!.happenings) {
      assert.ok(!getLocation(h.at).market, 'never the market');
      if (h.kind === 'herd') assert.ok(getLocation(h.at).encounters.some((e) => e.enemies.some((id) => id.includes('hound') || id.includes('stalker'))), `a herd where there are animals, not ${h.at}`);
    }
    assert.ok(said.some((e) => /packed up|moved on|picked clean/.test(e.text)), 'and things go');
    assert.ok(state.reach!.happenings.filter((h) => h.kind === 'camp').length <= 1, 'one camp at a time');
  });

  test('nothing turns up before the market is open', () => {
    const state = everywhere('reach-closed');
    state.opened = {};
    for (let d = 1; d <= 40; d++) playReachDay(state, d);
    assert.equal(state.reach, undefined);
  });

  test('a nest spreads next door, to three places at most', () => {
    const state = everywhere('reach-nest');
    state.reach = { happenings: [{ id: 'h1', kind: 'nest', at: 'maple_street', from: 1, spreads: 2 }], next: 9999, count: 1 };
    for (let d = 2; d <= 200; d++) playReachDay(state, d);
    const nests = state.reach.happenings.filter((h) => h.kind === 'nest');
    assert.ok(nests.length > 1 && nests.length <= NEST_MAX, `${nests.length} nests`);
    for (const n of nests.slice(1)) assert.ok(nests.some((m) => m !== n && neighbours(m.at).includes(n.at)), `${n.at} is next to another nest`);
    assert.ok(state.log.some((e) => /have spread to/.test(e.text)));
  });

  test('a nested place is more dangerous, with hollows in half its fights', () => {
    const loc = getLocation('maple_street');
    const nested = withNest(loc);
    assert.equal(nested.danger, loc.danger + NEST_DANGER);
    const hollows = nested.encounters.filter((e) => e.enemies.includes('hollow')).reduce((n, e) => n + e.weight, 0);
    const all = nested.encounters.reduce((n, e) => n + e.weight, 0);
    assert.ok(hollows / all >= 0.5);
  });

  test('a crashed convoy: the first crew there strips it, and nobody else can go for it meanwhile', () => {
    const state = withHappening('convoy', { kind: 'convoy', at: 'maple_street', until: 30 });
    const p = plan(state, 'maple_street', 'scavenge');
    assert.equal(happeningFor(state, p, 1)?.id, 'h1');
    assert.equal(happeningFor(state, { ...p, job: 'trade' }, 1), undefined, 'not a trading crew');
    const run = startRun(state, p, T0 + 1000);
    assert.equal(run.plan.happening, 'h1');
    assert.equal(state.reach!.happenings[0]!.taken, run.id);
    assert.equal(happeningFor(state, plan(state, 'maple_street', 'scout', { crew: [state.survivors[3]!.id] }), 1), undefined, 'taken');
    const report = completeRun(state, run.id, run.returnAt);
    assert.ok(run.beats.some((b) => b.title === 'The burned convoy'));
    assert.equal(run.result.happenings?.[0]?.reached, true);
    assert.deepEqual(happeningsAt(state, 'maple_street', 2), [], 'gone once stripped');
    void report;
  });

  test('a convoy a crew never got to comes free again', () => {
    const state = withHappening('convoy-back', { kind: 'convoy', at: 'maple_street', until: 30, taken: 'r9' });
    applyHappeningNews(state, [{ id: 'h1', reached: false }], 'r9', 2);
    assert.equal(state.reach!.happenings[0]!.taken, undefined);
    state.reach!.happenings[0]!.taken = 'r8';
    applyHappeningNews(state, undefined, 'r8', 2);
    assert.equal(state.reach!.happenings[0]!.taken, undefined, 'a crew all lost brings no news');
  });

  test('a herd: a hunt brings back rations by the sackful', () => {
    let rations = 0;
    let runs = 0;
    for (let i = 0; i < 20; i++) {
      const state = withHappening(`herd-${i}`, { kind: 'herd', at: 'kessler_farm', until: 30 });
      kitted(state);
      const run = startRun(state, plan(state, 'kessler_farm', 'hunt', { retreat: 'wounded' }), T0 + 1000);
      if (!run.result.happenings?.[0]?.reached) continue;
      runs++;
      rations += run.result.loot.rations;
    }
    assert.ok(runs >= 15, `${runs} got there`);
    assert.ok(rations / runs >= 12, `${(rations / runs).toFixed(1)} rations a hunt`);
  });

  test("a traders' camp: the price goes in the packs, and something prime comes back", () => {
    const state = withHappening('camp', { kind: 'camp', at: 'maple_street', until: 30, offers: [{ item: 'scattergun', quality: 'prime', price: { scrap: 50, tech: 10 } }] });
    const p = plan(state, 'maple_street', 'scavenge', { buy: 0 });
    assert.deepEqual(buyProblems(state, p, 1), []);
    const before = { ...state.resources };
    const run = startRun(state, p, T0 + 1000);
    assert.equal(state.resources.scrap, before.scrap - 50);
    assert.equal(state.resources.tech, before.tech - 10);
    assert.equal(state.reach!.happenings[0]!.offers![0]!.sold, run.id);
    assert.ok(buyProblems(state, { ...p, crew: [state.survivors[3]!.id] }, 1).length > 0, 'sold to another crew');
    completeRun(state, run.id, run.returnAt);
    if (run.result.happenings?.[0]?.reached) {
      assert.ok(run.result.items.some((it) => it.defId === 'scattergun' && it.quality === 'prime'));
      assert.deepEqual(state.reach!.happenings[0]!.offers, [], 'bought');
    }
    const poor = withHappening('camp-poor', { kind: 'camp', at: 'maple_street', until: 30, offers: [{ item: 'scattergun', quality: 'prime', price: { scrap: 50 } }] });
    poor.resources.scrap = 10;
    assert.ok(validatePlan(poor, plan(poor, 'maple_street', 'scavenge', { buy: 0 })).some((x) => /can’t pay/.test(x)));
  });

  test('a nest: a kitted hunt burns it out, most of the time', () => {
    let burnt = 0;
    for (let i = 0; i < 20; i++) {
      const state = withHappening(`nest-${i}`, { kind: 'nest', at: 'maple_street', spreads: 999 });
      kitted(state);
      const run = startRun(state, plan(state, 'maple_street', 'hunt'), T0 + 1000);
      completeRun(state, run.id, run.returnAt);
      if (!nestAt(state, 'maple_street', 2)) {
        burnt++;
        assert.ok(run.beats.some((b) => b.title === 'The nest'));
      }
    }
    assert.ok(burnt >= 6 && burnt <= 19, `${burnt} of 20`);
  });

  test("a run with nothing to go for is the same run as before", () => {
    const a = openGame('same');
    const b = openGame('same');
    b.reach = { happenings: [{ id: 'h1', kind: 'convoy', at: 'old_metro', from: 1, until: 30 }], next: 999, count: 1 };
    const ra = startRun(a, plan(a, 'rail_yard', 'scavenge'), T0 + 1000);
    const rb = startRun(b, plan(b, 'rail_yard', 'scavenge'), T0 + 1000);
    assert.deepEqual(rb.beats.map((x) => x.lines.map((l) => l.text)), ra.beats.map((x) => x.lines.map((l) => l.text)));
    assert.equal(happeningsOn(b, 1).length, 1);
  });
});
