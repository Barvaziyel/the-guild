import { ROAD_TIME_PER_DAY } from '../engine/index.ts';
import { roadChips } from './runs-view.ts';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DAY_MS, LEAD_WAIT, LOCATIONS, MAX_CREW, Rng, amountOf, completeRun, createVehicle, dayAt, dayStart, maxHp, runDuration, startRun, type RiskEstimate } from '../engine/index.ts';
import { clockTime } from './time.ts';
import { T0, openGame, testGame, testPlan } from '../engine/test-utils.ts';
import { DEPOT_SPOT, MAP_SPOTS, mapLabel, reachMap } from './reach-map.ts';
import {
  departChips,
  tripLine,
  haulView,
  paceNote,
  rationsNote,
  backIn,
  changesByPerson,
  checkLine,
  crewOptions,
  defaultPlan,
  formatCountdown,
  formatDuration,
  joinNames,
  latestBeat,
  locationView,
  lootList,
  noticeNumber,
  noticesFor,
  outcomeHeadline,
  outcomeTone,
  reportItems,
  riskLine,
  runOfSurvivor,
  runProgress,
  suggestedAmmo,
  toggleCrew,
  splitReports,
  unreadCount,
} from './runs-view.ts';

describe('words and times', () => {
  test('names and durations read naturally', () => {
    assert.equal(joinNames([]), '');
    assert.equal(joinNames(['Mara']), 'Mara');
    assert.equal(joinNames(['Mara', 'Dex']), 'Mara and Dex');
    assert.equal(joinNames(['Mara', 'Dex', 'Ava']), 'Mara, Dex and Ava');
    assert.equal(formatDuration(20_000), 'under a minute');
    assert.equal(formatDuration(35 * 60_000), '35 min');
    assert.equal(formatDuration(60 * 60_000), '1 h');
    assert.equal(formatDuration(100 * 60_000), '1 h 40 min');
    assert.equal(formatCountdown(245_000), '4:05');
    assert.equal(formatCountdown(3_729_000), '1:02:09');
    assert.equal(formatCountdown(-5), '0:00');
  });

  test('risk is told as a word, without the numbers behind it (Aviel, 2.8.2)', () => {
    const risk = (label: RiskEstimate['label'], downed: number, death: number): RiskEstimate => ({ label, downed, death, cutShort: 0, samples: 50 });
    assert.equal(riskLine(risk('Low', 0, 0)), 'Low risk.');
    assert.equal(riskLine(risk('Moderate', 0.18, 0.04)), 'Moderate risk.');
    assert.doesNotMatch(riskLine(risk('Deadly', 0.7, 0.2)), /\d|tries/);
  });
});

describe('planning', () => {
  test('starts with nobody picked and a medkit worth of meds', () => {
    const state = testGame();
    const plan = defaultPlan(state, 'maple_street');
    assert.deepEqual(plan.crew, []);
    assert.equal(plan.meds, 1);
    assert.equal(plan.retreat, 'downed');
  });

  test('says who slows the crew on foot, without naming a hidden trait (2.7.1)', () => {
    const state = testGame('pace');
    for (const s of state.survivors) s.traits = s.traits.filter((t) => t.id !== 'cautious' && t.id !== 'bad_leg');
    const plan = testPlan(state, 'rail_yard', {}, 2);
    const [a, b] = plan.crew.map((id) => state.survivors.find((s) => s.id === id)!);
    assert.equal(paceNote(state, plan), undefined);
    assert.equal(runDuration(state, plan), 10 * 60_000);

    a!.traits.push({ id: 'cautious', gainedDay: 1 });
    assert.equal(runDuration(state, plan), 11 * 60_000);
    assert.equal(paceNote(state, plan), `Slower on foot: ${a!.firstName} sets the pace (Cautious).`);

    // The slowest sets the pace, so only the slowest is named.
    b!.traits.push({ id: 'bad_leg', gainedDay: 1 });
    assert.equal(paceNote(state, plan), `Slower on foot: ${b!.firstName} sets the pace (Bad Leg).`);
    assert.equal(paceNote(state, { ...plan, approach: 'sneaky' }), `Slower on foot: ${b!.firstName} sets the pace (Bad Leg), and sneaking takes longer.`);

    b!.traits = b!.traits.filter((t) => t.id !== 'bad_leg');
    a!.traits.find((t) => t.id === 'cautious')!.hidden = true;
    assert.equal(paceNote(state, plan), 'Slower on foot: someone in the crew is slower than they let on.');
  });

  test('the crew never grows past the limit', () => {
    let crew: string[] = [];
    for (let i = 0; i < MAX_CREW + 2; i++) crew = toggleCrew(crew, `s${i}`);
    assert.equal(crew.length, MAX_CREW);
    assert.deepEqual(toggleCrew(crew, 's0'), crew.slice(1));
  });

  test('crew options list who can go first and say why others cannot', () => {
    const state = openGame();
    const away = startRun(state, testPlan(state, 'rail_yard', {}, 1), T0);
    const options = crewOptions(state);
    const last = options[options.length - 1]!;
    assert.equal(last.survivor.id, away.plan.crew[0]);
    assert.match(last.reason ?? '', /already out on a run/);
    assert.match(options[0]!.stats, /^Grit \d+, Brawn \d+, Aim \d+, Wits \d+, Nerve \d+$/);
  });

  test('someone back from a run today says when they can go again', () => {
    const state = openGame();
    const run = startRun(state, testPlan(state, 'rail_yard', {}, 1), T0);
    // The hour on the road used up (3.35.0).
    for (const s of state.survivors) if (s.road) s.road.ms = ROAD_TIME_PER_DAY;
    completeRun(state, run.id, run.returnAt);
    const s = state.survivors.find((x) => x.id === run.plan.crew[0])!;
    // Home whole, whatever the run did to them.
    s.traits = s.traits.filter((t) => t.id !== 'wounded' && t.id !== 'badly_wounded');
    s.hp = maxHp(s);
    const option = crewOptions(state).find((o) => o.survivor === s)!;
    const at = clockTime(dayStart(state, dayAt(state, T0) + 1));
    assert.equal(option.reason, `${s.firstName} has had a full day on the road, and can go again at ${at}.`);
  });

  test("out already today, the crew picker says how much road is left and how much harder it is (3.35.0)", () => {
    const state = openGame();
    const s = state.survivors[0]!;
    const day = dayAt(state, T0);
    assert.deepEqual(roadChips(state, s, T0), [], 'not out yet today');
    s.road = { day, ms: 25 * 60_000, runs: 2 };
    const chips = roadChips(state, s, T0);
    assert.equal(chips[0]!.text, '35 min left');
    assert.equal(chips[1]!.text, '+100%');
    assert.equal(chips[1]!.tone, 'bad');
    assert.deepEqual(roadChips(state, s, dayStart(state, day + 1)), [], 'a new day');
  });

  test('ammo is suggested only for crews with guns', () => {
    const state = openGame();
    const s = state.survivors[0]!;
    s.equipment.weapon = { uid: 'g', defId: 'hunting_rifle', quality: 'common' };
    assert.equal(suggestedAmmo(state, [s.id]), 10);
    s.equipment.weapon = { uid: 'g', defId: 'crossbow', quality: 'common' };
    assert.equal(suggestedAmmo(state, [s.id]), 0);
  });
});

describe('crews out and reports', () => {
  test('progress, latest beat, who is out and the notice for their return', () => {
    const state = openGame('out');
    const run = startRun(state, testPlan(state, 'kessler_farm', {}, 2), T0);
    assert.equal(runProgress(run, T0), 0);
    assert.equal(runProgress(run, run.returnAt + 1), 1);
    assert.equal(latestBeat(run, T0)?.kind, 'depart');
    assert.equal(runOfSurvivor(state, run.plan.crew[0]!)?.id, run.id);
    assert.equal(runOfSurvivor(state, state.survivors[3]!.id), undefined);
    assert.match(backIn(run, T0), /^back in \d+ min$/);
    assert.equal(backIn(run, run.returnAt), 'due back now');

    // A led crew with a fight ahead (2.5.1): told as if it's answered at once; Aviel saw a 10-minute run read 40.
    for (let i = 0; i < 200; i++) {
      const s = openGame(`rail-${i % 5}`);
      s.rng = new Rng(`rail-${i}`).getState();
      const led = startRun(s, { ...testPlan(s, 'rail_yard', {}, 4), lead: true }, T0);
      if (!led.lead?.fights.length) continue;
      assert.equal(backIn(led, T0), `back in ${formatDuration(led.returnAt - LEAD_WAIT - T0)}`);
      assert.ok(led.returnAt - LEAD_WAIT - T0 <= 15 * 60_000, 'a Rail Yard run, a quarter of an hour at most');
      const f = led.lead.fights[0]!;
      assert.equal(backIn(led, f.at), `back in ${formatDuration(led.returnAt - f.at)}`, 'at the fight, the wait counts');
      break;
    }

    assert.equal(noticeNumber('r12'), noticeNumber('r12'));
    assert.notEqual(noticeNumber('r12'), noticeNumber('r13'));
    for (const id of ['r1', 'r999999', 'a-very-long-run-id-indeed']) {
      const n = noticeNumber(id);
      assert.ok(Number.isInteger(n) && n > 0 && n < 2 ** 31, `${id} -> ${n}`);
    }
    const [notice] = noticesFor(state);
    assert.equal(notice!.at, run.returnAt);
    assert.match(notice!.title, / and .* are due back$/);
    assert.match(notice!.body, /Kessler Farm/);
    assert.equal(locationView(state, 'kessler_farm').crewsOut.length, 1);
  });

  test('a report becomes a headline, loot and what changed for each person', () => {
    const state = openGame('report');
    const run = startRun(state, testPlan(state, 'drowned_mall'), T0);
    completeRun(state, run.id, run.returnAt);
    const [item] = reportItems(state);
    assert.ok(item);
    assert.equal(unreadCount(state), 1);
    assert.match(item.headline, /Drowned Mall/);
    assert.equal(item.day, 1 + Math.floor((run.returnAt - T0) / DAY_MS));
    const report = item.report;
    const groups = changesByPerson(report);
    assert.ok(groups.length > 0);
    for (const g of groups) assert.ok(report.plan.crew.includes(g.survivorId));
    const loot = lootList(report.summary);
    for (const r of ['scrap', 'rations', 'meds', 'ammo', 'tech'] as const) {
      if (report.summary.loot[r] > 0) assert.ok(loot.includes(amountOf(r, report.summary.loot[r])));
    }
    assert.deepEqual(lootList({ ...report.summary, loot: { scrap: 4, rations: 1, meds: 1, ammo: 0, tech: 0, gas: 0 }, items: [] }), ['4 scrap', '1 ration', '1 med']);
    // The same as pictures (3.6.0): supplies signed, gear by name with its icon.
    const haul = haulView({ ...report.summary, loot: { scrap: 4, rations: 1, meds: 0, ammo: 0, tech: 0, gas: 0 } });
    assert.deepEqual(haul.supplies.map((c) => [c.glyph, c.text]), [
      ['scrap', '+4'],
      ['rations', '+1'],
    ]);
    assert.equal(haul.items.length, report.summary.items.length);
    const check = report.beats.flatMap((b) => b.lines).find((l) => l.check)?.check;
    if (check) assert.match(checkLine(check, { [check.who]: 'Mara' }), /^Mara: \w+ /);
  });

  test('outcomes have headlines and tones', () => {
    assert.equal(outcomeHeadline('completed', 'Maple Street'), 'Back from Maple Street');
    assert.equal(outcomeHeadline('lost', 'The Glow'), 'Lost at The Glow');
    const base = { loot: { scrap: 0, rations: 0, meds: 0, ammo: 0, tech: 0, gas: 0 }, items: [], leftBehind: 0, medsLeft: 0, ammoLeft: 0, exploredGain: 0, discovered: [], deaths: [], highlights: [], events: [] };
    assert.equal(outcomeTone({ ...base, outcome: 'completed' }), 'good');
    assert.equal(outcomeTone({ ...base, outcome: 'turnedBack' }), 'mixed');
    assert.equal(outcomeTone({ ...base, outcome: 'completed', deaths: [{ survivorId: 'a', name: 'A', cause: 'x' }] }), 'bad');
  });
});

describe('Reach map', () => {
  test('every location has a spot inside the map, and no two crowd each other', () => {
    const spots = [DEPOT_SPOT, ...LOCATIONS.map((l) => MAP_SPOTS[l.id])];
    for (const [i, s] of spots.entries()) {
      assert.ok(s, `${LOCATIONS[i - 1]?.id} has no spot`);
      assert.ok(s.x >= 4 && s.x <= 96 && s.y >= 4 && s.y <= 96, `spot ${i} is off the map`);
    }
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const d = Math.hypot(spots[i]!.x - spots[j]!.x, spots[i]!.y - spots[j]!.y);
        assert.ok(d >= 14, `spots ${i} and ${j} are ${d.toFixed(1)} apart`);
      }
    }
  });

  test('labels are short', () => {
    assert.deepEqual(mapLabel('The Rail Yard'), ['Rail Yard']);
    assert.deepEqual(mapLabel('The Glow'), ['The Glow']);
    assert.deepEqual(mapLabel('Hilltop Radio Station'), ['Hilltop', 'Radio Station']);
    for (const loc of LOCATIONS) for (const line of mapLabel(loc.name)) assert.ok(line.length <= 14, line);
  });

  test('a new game sees three places, the market, and question marks one step beyond', () => {
    const map = reachMap(testGame());
    const known = map.nodes.filter((n) => n.known).map((n) => n.id).sort();
    assert.deepEqual(known, ['drive_in', 'kessler_farm', 'maple_street', 'rail_yard']);
    const unknown = map.nodes.filter((n) => !n.known);
    assert.equal(unknown.length, 6);
    assert.ok(unknown.every((n) => n.label.length === 0), 'unknown places have no name');
    assert.equal(map.roads.filter((r) => r.known).length, 4);
  });
});

test('the planner says what rations go, and what happens when the Depot is short', () => {
  const state = testGame('ration-note');
  for (const s of state.survivors) s.traits = s.traits.filter((t) => t.id !== 'glutton' && t.id !== 'drinker');
  const plan = testPlan(state, 'rail_yard');
  assert.equal(rationsNote(state, { ...plan, crew: [] }), 'Rations are packed for each person automatically.');
  state.resources.rations = 10;
  assert.equal(rationsNote(state, plan), '3 rations packed.');
  assert.equal(rationsNote(state, { ...plan, crew: plan.crew.slice(0, 1) }), '1 ration packed.');
  state.resources.rations = 2;
  assert.equal(rationsNote(state, plan), 'Only 2 of the 3 rations the crew needs: all the Depot has.');
  state.resources.rations = 0;
  assert.equal(rationsNote(state, plan), 'No rations at the Depot. The crew can still go, hungry.');
  // As pictures (3.6.0): away for how long, back when, and the rations, marked when short.
  const at = T0;
  const chips = departChips(state, plan, 2 * 3_600_000, at);
  assert.deepEqual(chips[0], { glyph: 'clock', text: `2 h, back ${clockTime(at + 2 * 3_600_000)}`, label: `Away for 2 h, back at ${clockTime(at + 2 * 3_600_000)}` });
  assert.deepEqual([chips[1]!.text, chips[1]!.tone], ['0 of 3', 'bad']);
  state.resources.rations = 10;
  assert.deepEqual([departChips(state, plan, 1, at)[1]!.text, departChips(state, plan, 1, at)[1]!.tone], ['3', undefined]);
});

describe('the Runs screen’s report list', () => {
  test('the newest few and anything unread up front, the rest folded', () => {
    const item = (id: string, read: boolean) => ({ id, report: { read } });
    const items = [item('a', true), item('b', false), item('c', true), item('d', true), item('e', false)];
    const { recent, older } = splitReports(items, 2);
    assert.deepEqual(recent.map((i) => i.id), ['a', 'b', 'e']);
    assert.deepEqual(older.map((i) => i.id), ['c', 'd']);
  });
});

test('the planner’s header says the ride’s time once a vehicle is picked (3.7.2)', () => {
  const state = testGame('trip-line');
  state.vehicles.push(createVehicle(state, 'motorcycle', 80), createVehicle(state, 'car', 80));
  const [bike, car] = state.vehicles.map((v) => v.id) as [string, string];
  const plan = { ...testPlan(state, 'rail_yard'), crew: state.survivors.slice(0, 2).map((s) => s.id) };
  assert.equal(tripLine(state, plan, 10 * 60_000, 11 * 60_000), 'about 10 min on foot');
  assert.equal(tripLine(state, { ...plan, vehicles: [bike] }, 10 * 60_000, 5 * 60_000), 'about 5 min by motorcycle');
  assert.equal(tripLine(state, { ...plan, vehicles: [bike, car] }, 10 * 60_000, 6 * 60_000), 'about 6 min riding');
});
