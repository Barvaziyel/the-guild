import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { FORKS, PRESS_ON, SEASON_DAYS, createItem, startRun, type FightAct, type FightActKind, type FightView, type GameState, type Run, type RunReport } from '../engine/index.ts';
import { T0, openGame, testGame, testPlan } from '../engine/test-utils.ts';
import { actCues, alertCues, alertsAt, ambienceFor, callCue, callMood, endCue, enemyVoice, gainOf, musicFor, stateCues, tapCue, type Alerts } from './sound-view.ts';
import { AMBIENCE, MUSIC, SPRITE } from './sounds.ts';

const NOON = 12;
const MIDNIGHT = 0;

const enemy = (index: number, type: string, kind: string): FightView['enemies'][number] => ({
  index,
  name: kind,
  type,
  kind,
  hp: 5,
  maxHp: 10,
  state: 'up',
  stunned: false,
  named: false,
  nemesis: false,
  vulture: false,
  rank: 'front',
  damage: 3,
  armor: 0,
  rises: false,
  pack: false,
  heavy: false,
  leader: false,
  fearless: false,
});

function fight(state: GameState): FightView {
  const [a, b] = state.survivors;
  return {
    round: 1,
    maxRounds: 6,
    place: 'Kessler Farm',
    enemies: [enemy(0, 'raider', 'raider_gunner'), enemy(1, 'feral', 'rad_hound'), enemy(2, 'scrapbot', 'scrap_drone')],
    crew: [a!, b!].map((s) => ({ id: s.id, name: s.id, hp: 10, maxHp: 20, state: 'up' as const, aimed: false, moves: [], rank: 'front' as const, byRank: { front: [], back: [] } })),
    meds: 0,
    ammo: 10,
    lines: [],
    acts: [],
  };
}

const act = (kind: FightActKind, by: number | string, at?: number | string, more: Partial<FightAct> = {}): FightAct => ({ round: 1, line: 0, kind, by, ...(at !== undefined ? { at } : {}), ...more });

describe('music (3.1.0)', () => {
  test('the Depot by day, softer at night, a fight’s own, and Haven’s', () => {
    const state = openGame('music');
    assert.equal(musicFor({ screen: 'depot' }, state, NOON), 'depot');
    assert.equal(musicFor({ screen: 'roster' }, state, MIDNIGHT), 'night');
    assert.equal(musicFor({ screen: 'roster' }, state, 19), 'night', 'dusk is night’s music');
    assert.equal(musicFor({ screen: 'fight', id: 'r1' }, state, NOON), 'fight');
    assert.equal(musicFor({ screen: 'haven' }, state, NOON), 'haven');
    // A raid screen with nothing on it is just the Depot.
    assert.equal(musicFor({ screen: 'raid' }, state, NOON), 'depot');
  });

  test('Haven’s tune is hopeful until the Depot has been there; then the truth', () => {
    const state = openGame('truth');
    state.haven = { found: [] } as unknown as GameState['haven'];
    assert.equal(musicFor({ screen: 'haven' }, state, NOON), 'haven');
    state.haven = { found: [], end: { day: 40, won: true, freed: 3, withVultures: 0 } } as unknown as GameState['haven'];
    assert.equal(musicFor({ screen: 'haven' }, state, NOON), 'truth');
    assert.equal(musicFor({ screen: 'roster' }, state, NOON), 'depot', 'only on the Haven tab');
  });

  test('the whole time the Depot is on the road east, it’s Haven’s tune', () => {
    const state = openGame('road');
    state.haven = { road: { runId: 'r1', children: [] } } as unknown as GameState['haven'];
    assert.equal(musicFor({ screen: 'roster' }, state, NOON), 'haven');
    assert.deepEqual(ambienceFor({ screen: 'depot' }, state, NOON), { wind: 0.8, fire: 0, crickets: 0, birds: 0 });
  });
});

describe('the opening scene (3.14.0)', () => {
  test('dusk into night whatever the hour, until it has been watched', () => {
    const state = openGame('intro');
    state.intro = true;
    assert.equal(musicFor({ screen: 'depot' }, state, NOON), 'night');
    delete state.intro;
    assert.equal(musicFor({ screen: 'depot' }, state, NOON), 'depot');
  });
});

describe('the yard’s ambience (3.1.0)', () => {
  const state = openGame('amb');
  test('birds by day, crickets at night, wind and the fire always', () => {
    const day = ambienceFor({ screen: 'roster' }, state, NOON);
    const night = ambienceFor({ screen: 'roster' }, state, MIDNIGHT);
    assert.ok(day.birds > 0 && day.crickets === 0);
    assert.ok(night.crickets > 0 && night.birds === 0);
    for (const m of [day, night]) assert.ok(m.wind > 0 && m.fire > 0);
  });

  test('watching a crew out there (3.20.0): the air of the place, no fire', () => {
    const out = structuredClone(state);
    out.runs = [{ id: 'r9' } as (typeof out.runs)[number]];
    const there = ambienceFor({ screen: 'run', id: 'r9' }, out, NOON);
    assert.equal(there.fire, 0);
    assert.ok(there.wind > 0 && there.birds > 0);
    assert.ok(ambienceFor({ screen: 'run', id: 'gone' }, out, NOON).fire > 0, 'a report is read at home');
  });

  test('the fire is nearer on the yard itself', () => {
    assert.ok(ambienceFor({ screen: 'depot' }, state, NOON).fire > ambienceFor({ screen: 'depot', tab: 'buildings' }, state, NOON).fire);
  });

  test('a fight has its music alone', () => {
    assert.deepEqual(ambienceFor({ screen: 'fight', id: 'r1' }, state, NOON), { wind: 0, fire: 0, crickets: 0, birds: 0 });
  });
});

describe('the game changing (3.1.0)', () => {
  test('a crew setting out, on foot or with an engine', () => {
    const before = openGame('send');
    const after = structuredClone(before);
    const run = startRun(after, testPlan(after, 'maple_street'), T0);
    assert.deepEqual(stateCues(before, after).map((c) => c.id), ['send']);
    const driving = structuredClone(after);
    driving.runs.find((r) => r.id === run.id)!.plan.vehicles = ['v1'];
    assert.deepEqual(stateCues(before, driving).map((c) => c.id), ['engine']);
  });

  test('a building going up, someone new, and a crew home', () => {
    const before = openGame('changes');
    const built = structuredClone(before);
    built.buildings.workshop = 1;
    assert.deepEqual(stateCues(before, built).map((c) => c.id), ['build']);
    const joined = structuredClone(before);
    joined.survivors.push({ ...structuredClone(before.survivors[0]!), id: 'new-one' });
    assert.deepEqual(stateCues(before, joined).map((c) => c.id), ['recruit']);
    const home = structuredClone(before);
    home.reports.push({ id: 'r9', plan: testPlan(before) } as unknown as RunReport);
    assert.deepEqual(stateCues(before, home).map((c) => c.id), ['home']);
  });

  test('a death comes first, and no more than two sounds at once, the second a beat later', () => {
    const before = openGame('death');
    const after = structuredClone(before);
    after.memorial.push(after.survivors.pop()!);
    after.buildings.workshop = 1;
    after.reports.push({ id: 'r9', plan: testPlan(before) } as unknown as RunReport);
    after.survivors.push({ ...structuredClone(before.survivors[0]!), id: 'new-one' });
    const cues = stateCues(before, after);
    assert.equal(cues.length, 2);
    assert.equal(cues[0]!.id, 'death');
    assert.ok((cues[1]!.delay ?? 0) > 0);
  });

  test('making something at the Workshop, or a trade', () => {
    const before = openGame('craft');
    const made = structuredClone(before);
    made.resources.scrap -= 4;
    made.stash.push(createItem(made, 'pipe'));
    assert.deepEqual(stateCues(before, made).map((c) => c.id), ['craft']);
    // Buying a trader's gear is a trade, not making something.
    const traded = structuredClone(before);
    traded.depot.offers = [{ id: 'o1', give: {}, get: {}, expiresDay: 9 }];
    const bought = structuredClone(traded);
    bought.depot.offers = [];
    bought.resources.scrap += 0;
    bought.resources.rations -= 10;
    bought.stash.push(createItem(bought, 'machete'));
    assert.deepEqual(stateCues(traded, bought).map((c) => c.id), ['trade']);
    // Giving gear from the stash to someone changes nothing to hear.
    const given = structuredClone(before);
    given.stash.push(createItem(given, 'pipe'));
    assert.deepEqual(stateCues(before, given), []);
  });

  test('a different guild (a new game, an import) is silent', () => {
    const before = openGame('one');
    const after = openGame('two');
    assert.deepEqual(stateCues(before, after), []);
  });
});

describe('alerts while looking (3.1.0)', () => {
  const quiet: Alerts = { raid: 0 };
  test('raiders seen, then at the gate, each ring the bell; a call comes in on the radio', () => {
    assert.deepEqual(alertCues(quiet, { raid: 1 }).map((c) => c.id), ['alarm']);
    assert.deepEqual(alertCues({ raid: 1 }, { raid: 2 }).map((c) => c.id), ['alarm']);
    assert.deepEqual(alertCues(quiet, { radio: 'radio_call_f3', raid: 0 }).map((c) => c.id), ['radio_call_f3']);
    assert.deepEqual(alertCues(quiet, { fight: true, raid: 0 }).map((c) => c.id), ['radio']);
    assert.deepEqual(alertCues({ radio: 'radio_call_m1', raid: 2 }, { radio: 'radio_call_m1', raid: 2 }), []);
  });

  /** A crew of the given voice on the radio about a fork or a press-on teaser, waiting. */
  function onTheRadio(pronouns: 'he' | 'she', forkId: string, teaser?: string): { state: GameState; run: Run } {
    const state = openGame(`radio-voice-${pronouns}-${forkId}`);
    const run = startRun(state, testPlan(state), T0);
    const by = state.survivors.find((s) => s.id === run.plan.crew[0])!;
    by.pronouns = pronouns;
    run.radio = {
      forkId, title: '', by: by.id, intro: '', ask: '', orders: [{ id: 'press', label: 'Press on' }, { id: 'home', label: 'Come home' }], at: T0 + 1000, until: T0 + 600_000, fromBeat: 0,
      ...(teaser ? { deeper: { teaser, level: 2, risk: 'High' as const, haul: {}, items: 0, crew: [] } } : {}),
    };
    return { state, run };
  }

  test('the call is in the caller’s own voice, a man’s or a woman’s, and sounds like what it’s about (3.11.0)', () => {
    const { state, run } = onTheRadio('she', 'press_on', 'big');
    assert.equal(alertsAt(state, T0 + 2000).radio, 'radio_call_f3', 'something big: tense');
    assert.equal(alertsAt(state, T0 + 500).radio, undefined, 'not before the call comes in');
    assert.equal(callCue(onTheRadio('he', 'press_on', 'stash').state, onTheRadio('he', 'press_on', 'stash').run.radio!), 'radio_call_m2');
    assert.equal(callMood(onTheRadio('he', 'press_on', 'voice').run.radio!), 'uneasy');
    assert.equal(callMood(onTheRadio('he', 'storm').run.radio!), 'calm');
    assert.equal(callMood(onTheRadio('he', 'sealed_door').run.radio!), 'excited');
    void run;
  });

  test('every fork and every teaser has a voice in the sound files', () => {
    for (const fork of FORKS) for (const p of ['he', 'she'] as const) assert.ok(callCue(onTheRadio(p, fork.id).state, onTheRadio(p, fork.id).run.radio!) in SPRITE, fork.id);
    for (const teaser of Object.keys(PRESS_ON)) assert.ok(callCue(onTheRadio('she', 'press_on', teaser).state, onTheRadio('she', 'press_on', teaser).run.radio!) in SPRITE, teaser);
  });

  test('answering keys the mic and a word comes back in the caller’s voice; nobody answering makes no sound (3.11.0)', () => {
    const { state, run } = onTheRadio('she', 'press_on', 'stash');
    const before = structuredClone(state);
    const after = structuredClone(state);
    Object.assign(after.runs.find((r) => r.id === run.id)!.radio!, { answer: 'press', answeredAt: T0 + 5000 });
    const [cue] = stateCues(before, after).map((c) => c.id);
    assert.match(cue ?? '', /^radio_answer_f[123]$/);
    assert.ok(cue! in SPRITE);
    assert.deepEqual(stateCues(before, structuredClone(after)).map((c) => c.id), [cue], 'the same word every time for that call');
    const late = structuredClone(state);
    Object.assign(late.runs.find((r) => r.id === run.id)!.radio!, { answer: 'none' });
    assert.deepEqual(stateCues(before, late), []);
  });
});

describe('elites in a fight (3.12.0)', () => {
  test('a plate clangs off; going under and coming up splash; each call is the elite’s own; a gun’s sweep is a burst', () => {
    const state = openGame('elite-sounds');
    const [a] = state.survivors;
    const view = fight(state);
    view.enemies = [
      { ...enemy(0, 'scrapbot', 'the_switchman'), plates: 2 },
      enemy(1, 'feral', 'old_mother'),
      enemy(2, 'hollow', 'the_conductor'),
      enemy(3, 'hollow', 'the_matron'),
      { ...enemy(4, 'scrapbot', 'the_warden'), rank: 'back' },
      enemy(5, 'raider', 'the_red_hand'),
      { ...enemy(6, 'scrapbot', 'bravo_six'), rank: 'back' },
      enemy(7, 'feral', 'the_snapper'),
      { ...enemy(8, 'feral', 'rad_hound'), reserve: true },
      enemy(9, 'hollow', 'the_glass_man'),
    ];
    const ids = (cues: { id: string }[]): string[] => cues.map((c) => c.id);
    assert.ok(ids(actCues(state, view, act('plate', a!.id, 0, { amount: 1 })).cues).includes('clang'));
    assert.deepEqual([1, 2, 3, 4, 5].map((i) => ids(actCues(state, view, act('call', i)).cues)[0]), ['howl', 'bell', 'clap', 'klaxon', 'whistle']);
    assert.deepEqual(ids(actCues(state, view, act('dive', 7)).cues), ['splash']);
    assert.deepEqual(ids(actCues(state, view, act('surface', 7)).cues), ['surface']);
    assert.deepEqual(ids(actCues(state, view, act('sweep', 6)).cues), ['burst']);
    // The glowing ones snarl, low; a plain hollow still groans (3.16.0).
    const blow = (i: number): { id: string; rate?: number } => actCues(state, view, act('hit', i, a!.id, { amount: 2 })).cues[0]!;
    assert.match(blow(3).id, /^snarl/);
    assert.ok(blow(3).rate! < enemyVoice(3).rate);
    assert.match(blow(9).id, /^snarl/);
    assert.match(blow(2).id, /^groan/);
    assert.deepEqual(ids(actCues(state, view, act('sweep', 9)).cues), ['swing', 'chime']);
    assert.deepEqual(actCues(state, view, act('arrive', 8)).cues, [], 'one that came to a call is heard in the call');
    for (const id of ['clang', 'splash', 'surface', 'howl', 'bell', 'clap', 'klaxon', 'whistle', 'burst', 'chime']) assert.ok(id in SPRITE, id);
  });
});

describe('fights (3.1.0)', () => {
  const state = openGame('fight-sounds');
  const view = fight(state);
  const [a, b] = state.survivors;
  a!.equipment.weapon = createItem(state, 'hunting_rifle');
  b!.equipment.weapon = createItem(state, 'machete');

  const ids = (cues: readonly { id: string }[]): string[] => cues.map((c) => c.id.replace(/^hurt\d$/, 'hurt'));

  test('a shot sounds like the gun, and lands or flies wide', () => {
    assert.deepEqual(ids(actCues(state, view, act('hit', a!.id, 0, { shot: true, amount: 4 })).cues), ['rifle', 'hurt']);
    assert.deepEqual(actCues(state, view, act('miss', a!.id, 0, { shot: true })).cues.map((c) => c.id), ['rifle', 'ricochet']);
    assert.deepEqual(ids(actCues(state, view, act('hit', 0, a!.id, { shot: true, amount: 2 })).cues), ['rifle', 'hurt']);
    assert.deepEqual(ids(actCues(state, view, act('hit', 2, a!.id, { shot: true, amount: 2 })).cues), ['laser', 'hurt']);
  });

  test('eight of the same enemy each sound like themselves (3.4.1)', () => {
    const voices = Array.from({ length: 8 }, (_, i) => enemyVoice(i));
    assert.equal(new Set(voices.map((v) => `${v.variant}@${v.rate}`)).size, 8, 'no two of the first eight alike');
    for (let i = 1; i < 8; i++) assert.ok(voices[i]!.variant !== voices[i - 1]!.variant || voices[i]!.rate !== voices[i - 1]!.rate, 'never the same twice in a row');
    assert.ok(voices.every((v) => v.rate >= 0.85 && v.rate <= 1.15));
    // A hound's snarl is its own voice, at its own pitch.
    const cue = actCues(state, view, act('hit', 1, a!.id, { amount: 2 })).cues[0]!;
    assert.equal(cue.id, 'snarl2');
    assert.equal(cue.rate, enemyVoice(1).rate);
  });

  test('a blow swings, then lands by the weapon; a kill falls', () => {
    assert.deepEqual(actCues(state, view, act('kill', b!.id, 0, { amount: 5 })).cues.map((c) => c.id), ['swing2', 'blade', 'fall']);
    assert.deepEqual(actCues(state, view, act('kill', b!.id, 2, { amount: 5 })).cues.map((c) => c.id), ['swing2', 'blade', 'door'], 'a machine crashes down');
  });

  test('a hound bites; one of ours going down buzzes the phone hard, a big hit lightly', () => {
    const down = actCues(state, view, act('hit', 1, a!.id, { amount: 3, down: true }));
    assert.deepEqual(down.cues.map((c) => c.id), ['snarl2', 'bite', 'fall']);
    assert.equal(down.buzz, 'heavy');
    assert.equal(actCues(state, view, act('hit', 1, a!.id, { amount: 5 })).buzz, 'light');
    assert.equal(actCues(state, view, act('hit', 1, a!.id, { amount: 2 })).buzz, undefined);
    assert.equal(actCues(state, view, act('hit', a!.id, 1, { amount: 9, shot: true })).buzz, undefined, 'hurting them doesn’t buzz');
  });

  test('our side on the left, theirs on the right', () => {
    const [shot, hurt] = actCues(state, view, act('hit', a!.id, 0, { shot: true, amount: 4 })).cues;
    assert.ok(shot!.pan! < 0 && hurt!.pan! > 0);
  });

  test('every kind of act is handled', () => {
    const kinds: FightActKind[] = ['hit', 'miss', 'kill', 'heal', 'revive', 'talk', 'cover', 'aim', 'draw_fire', 'guard', 'spot', 'flee', 'break', 'escape', 'reel', 'withdraw', 'finish', 'rise', 'job', 'arrive'];
    for (const k of kinds) for (const cue of actCues(state, view, act(k, a!.id, 0)).cues) assert.ok(cue.id in SPRITE, `${k}: ${cue.id}`);
    assert.deepEqual(actCues(state, view, act('hit', 'dog', 0, { amount: 2 })).cues.map((c) => c.id), ['bark', 'bite']);
  });

  test('how a fight ends', () => {
    assert.equal(endCue('won')?.id, 'victory');
    assert.equal(endCue('routed')?.id, 'defeat');
    assert.equal(endCue('stalemate'), undefined);
  });
});

describe('taps (3.1.0)', () => {
  const el = (matches: string[]) => ({ closest: (sel: string) => (sel.split(',').some((s) => matches.includes(s.trim())) ? {} : null) });
  test('the tab bar turns a page, buttons click, the rest is silent', () => {
    assert.equal(tapCue(el(['.tab', 'button']))?.id, 'tab');
    assert.equal(tapCue(el(['button']))?.id, 'tap');
    assert.equal(tapCue(el([])), undefined);
    assert.equal(tapCue(null), undefined);
  });
});

describe('the sound files (3.1.0)', () => {
  test('every piece of music, ambience and the effects are in public/audio', () => {
    for (const name of [...Object.keys(MUSIC), ...Object.keys(AMBIENCE).map((a) => `amb-${a}`), 'sfx']) {
      assert.ok(existsSync(new URL(`../../public/audio/${name}.ogg`, import.meta.url)), name);
    }
  });

  test('the effects follow one another in the sprite without overlapping', () => {
    const spans = Object.values(SPRITE) as readonly (readonly [number, number])[];
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i]![0] >= spans[i - 1]![0] + spans[i - 1]![1], `effect ${i}`);
  });

  test('the music credits are in Settings and the README', () => {
    assert.match(readFileSync(new URL('./screens/Settings.tsx', import.meta.url), 'utf8'), /FluidR3/);
    assert.match(readFileSync(new URL('../../README.md', import.meta.url), 'utf8'), /FluidR3/);
  });

  test('volumes: the middle of a slider is a quarter of the power, and nothing beyond the ends', () => {
    assert.equal(gainOf(0), 0);
    assert.equal(gainOf(1), 1);
    assert.equal(gainOf(0.5), 0.25);
    assert.equal(gainOf(2), 1);
    assert.equal(gainOf(-1), 0);
  });
});

describe('the seasons in the air (3.23.0)', () => {
  const NOON_ = new Date(2026, 0, 1, 12).getHours();
  const into = (days: number): GameState => {
    const s = testGame('season-air');
    s.seasons = { offset: days };
    return s;
  };
  test('winter is wind and nothing singing; spring rains while a road is flooded; summer hums', () => {
    const spring = ambienceFor({ screen: 'roster' }, into(10), NOON_);
    const winter = ambienceFor({ screen: 'roster' }, into(3 * SEASON_DAYS + 10), NOON_);
    const summer = ambienceFor({ screen: 'roster' }, into(SEASON_DAYS + 10), NOON_);
    assert.ok(winter.wind > spring.wind);
    assert.equal(winter.birds, 0);
    assert.equal(spring.rain, undefined);
    assert.ok(summer.crickets > 0, 'insects by day');
    const flooded = into(10);
    flooded.seasons!.floods = { drowned_mall: 5 };
    const wet = ambienceFor({ screen: 'roster' }, flooded, NOON_);
    assert.ok((wet.rain ?? 0) > 0);
    assert.ok(wet.birds < spring.birds);
    for (const m of [spring, winter, summer, wet]) for (const v of Object.values(m)) assert.ok(v >= 0 && v <= 1);
  });
});
