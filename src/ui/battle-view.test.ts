import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng, becomePartners, commandRound, startRun, takeCommand, type FightAct, type FightMemberView, type FightView, type GameState, type Run } from '../engine/index.ts';
import { bubbleLines, stageSvg } from '../scene/index.ts';
import { T0, openGame, testPlan } from '../engine/test-utils.ts';
import { crewKey, enemyKey, roundFrames, shortName, stageModel, stageTargets, tapOnStage, voiceFrames, type StageFrame } from './battle-view.ts';

const PLACES = ['kessler_farm', 'old_metro', 'drowned_mall', 'st_judes'];

/** A guild with a crew in a fight under command. */
function commanded(seed: string): { state: GameState; run: Run; view: FightView } {
  for (let i = 0; i < 500; i++) {
    const state = openGame(`${seed}-${i % 5}`);
    state.buildings.radio_tower = 1;
    state.rng = new Rng(`${seed}-${i}`).getState();
    const run = startRun(state, { ...testPlan(state, PLACES[i % PLACES.length]!, { job: 'hunt', meds: 2 }), lead: true }, T0);
    const f = run.lead!.fights[0];
    if (!f) continue;
    const view = takeCommand(state, run.id, f.at + 1000);
    if (view && view.enemies.length >= 2) return { state, run: state.runs.find((r) => r.id === run.id)!, view };
  }
  throw new Error('no commanded fight');
}

const member = (id: string, moves: FightMemberView['moves']): FightMemberView => ({ id, name: id === 'a' ? 'Mara' : 'Kai', hp: 10, maxHp: 20, state: 'up', aimed: false, moves, rank: 'front', byRank: { front: moves, back: moves } });
const VIEW: FightView = {
  round: 2,
  maxRounds: 6,
  place: 'Kessler Farm',
  enemies: [
    { index: 0, name: 'Raider Scav 1', type: 'raider', kind: 'raider_scav', hp: 4, maxHp: 10, state: 'up', stunned: false, named: false, nemesis: false, vulture: false, rank: 'front', damage: 3, armor: 0, rises: false, pack: false, heavy: false, leader: false, fearless: false },
    { index: 1, name: 'Raider Scav 2', type: 'raider', kind: 'raider_scav', hp: 6, maxHp: 10, state: 'up', stunned: false, named: false, nemesis: false, vulture: false, rank: 'front', damage: 3, armor: 0, rises: false, pack: false, heavy: false, leader: false, fearless: false },
  ],
  crew: [
    member('a', [
      { move: 'attack', name: 'Shoot', detail: '', target: 'enemy', targets: [0, 1] },
      { move: 'called_shot', name: 'Called shot', detail: '', target: 'enemy', targets: [0, 1] },
      { move: 'cover', name: 'Take cover', detail: '', target: 'none', targets: [] },
      { move: 'patch', name: 'Patch up', detail: '', target: 'ally', targets: ['b'] },
    ]),
    member('b', [{ move: 'attack', name: 'Strike', detail: '', target: 'enemy', targets: [0, 1] }]),
  ],
  meds: 1,
  ammo: 12,
  lines: [],
  acts: [],
};

describe('tapping the stage', () => {
  test('an enemy: the open person attacks it, or their targeted move goes at it', () => {
    let o = tapOnStage(VIEW, { picks: {}, open: 'a' }, enemyKey(1));
    assert.deepEqual(o.picks, { a: { move: 'attack', target: 1 } });
    o = tapOnStage(VIEW, { picks: { a: { move: 'called_shot' } }, open: 'a' }, enemyKey(0));
    assert.deepEqual(o.picks.a, { move: 'called_shot', target: 0 });
    // A move with no target: a tap on an enemy means attack it instead.
    o = tapOnStage(VIEW, { picks: { a: { move: 'cover' } }, open: 'a' }, enemyKey(0));
    assert.deepEqual(o.picks.a, { move: 'attack', target: 0 });
    // Nobody's orders open: nothing.
    assert.deepEqual(tapOnStage(VIEW, { picks: {} }, enemyKey(0)), { picks: {} });
  });

  test('one of the crew: the target of a move that helps, or else their orders open', () => {
    let o = tapOnStage(VIEW, { picks: { a: { move: 'patch' } }, open: 'a' }, crewKey('b'));
    assert.deepEqual(o.picks.a, { move: 'patch', target: 'b' });
    o = tapOnStage(VIEW, { picks: {}, open: 'a' }, crewKey('b'));
    assert.equal(o.open, 'b');
    assert.deepEqual(o.picks, {});
  });

  test('the rings: what a tap can target now, and what was picked', () => {
    assert.deepEqual(stageTargets(VIEW, { picks: {}, open: 'a' }), { targets: ['e:0', 'e:1'] });
    assert.deepEqual(stageTargets(VIEW, { picks: { a: { move: 'patch' } }, open: 'a' }), { targets: ['c:b'] });
    assert.deepEqual(stageTargets(VIEW, { picks: { a: { move: 'attack', target: 1 } }, open: 'a' }), { targets: ['e:0', 'e:1'], picked: 'e:1' });
    assert.deepEqual(stageTargets(VIEW, { picks: { a: { move: 'cover' } }, open: 'a' }), { targets: [] });
    assert.deepEqual(stageTargets(VIEW, { picks: {} }), { targets: [] });
  });

  test('short names: the faction word goes', () => {
    assert.equal(shortName('Raider Scav 2'), 'Scav 2');
    assert.equal(shortName('Vulture Shot'), 'Shot');
    assert.equal(shortName('Rad-hound 3'), 'Hound 3');
    assert.equal(shortName('Rad-hound'), 'Rad-hound');
    assert.equal(shortName('Rad-hound'), 'Rad-hound');
    assert.equal(shortName('Old Notch'), 'Old Notch');
    assert.equal(shortName('Raider'), 'Raider');
  });
});

describe('a round on the stage', () => {
  test('the stage shows the crew in their own colors and gear, and the enemies as they stand', () => {
    const { state, run, view } = commanded('model');
    const m = stageModel(state, { place: run.plan.locationId, seed: run.id }, view, { picks: {}, open: view.crew[0]!.id });
    assert.equal(m.place, run.plan.locationId);
    assert.equal(m.crew.length, view.crew.length);
    assert.ok(m.crew.every((f) => f.look !== undefined));
    assert.equal(m.giving, crewKey(view.crew[0]!.id));
    assert.deepEqual(m.enemies.map((e) => e.kind), view.enemies.filter((e) => e.state !== 'waiting').map((e) => e.kind));
    assert.ok(m.targets.length > 0);
  });

  test('at Haven’s gate (§9.12): the Vultures beside the Depot drawn as Vultures, and the Shepherd’s second blow', () => {
    const { state, run, view } = commanded('gate');
    const ally: FightMemberView = { ...member('v1', []), name: 'Tobias', ally: true };
    const shepherd = { ...view.enemies[0]!, kind: 'the_shepherd', state: 'up' as const, stunned: false, intent: { kind: 'strike' as const, at: view.crew[0]!.id, also: 'v1' } };
    const v: FightView = { ...view, crew: [...view.crew, ally], enemies: [shepherd] };
    const m = stageModel(state, { place: 'haven_gate', seed: run.id }, v, { picks: {} });
    const drawn = m.crew.find((f) => f.key === crewKey('v1'))!;
    assert.equal(drawn.kind, 'vulture_lieutenant');
    assert.equal(drawn.vulture, true);
    assert.equal(drawn.look, undefined);
    const e = m.enemies[0]!;
    assert.equal(e.intent?.at, crewKey(view.crew[0]!.id));
    assert.equal(e.intent?.also, crewKey('v1'));
  });

  test('played back act by act, it ends where the fight stands', () => {
    let checked = 0;
    let drained = 0;
    for (let k = 0; k < 8; k++) {
      const { state, run, view } = commanded(`frames-${k}`);
      const next = commandRound(state, run.id, { moves: {} }, run.lead!.fights[0]!.at + 5000);
      if (!next) continue;
      const frames = roundFrames(view, next);
      assert.equal(frames.length, next.acts.length - view.acts.length);
      const last = frames.at(-1)!;
      for (const e of next.enemies) {
        assert.equal(last.hp[enemyKey(e.index)], e.hp, `${e.name} hp`);
        assert.equal(last.state[enemyKey(e.index)], e.state, `${e.name} state`);
      }
      for (const c of next.crew) assert.equal(last.state[crewKey(c.id)], c.state === 'dead' ? 'down' : c.state, `${c.name} state`);
      assert.deepEqual(frames.map((f) => f.act), next.acts.slice(view.acts.length), 'each frame carries its act, for its sound');
      for (const [i, f] of frames.entries()) {
        assert.ok(f.effect.by.startsWith('c:') || f.effect.by.startsWith('e:'));
        assert.ok(f.line >= view.lines.length && f.line <= next.lines.length, 'its line is in this round');
        // The bar drains from what they had before this act (3.7.0).
        if (f.effect.was !== undefined) {
          const at = f.effect.at!;
          const before = i === 0 ? [...view.crew.map((c) => [crewKey(c.id), c.hp] as const), ...view.enemies.map((e) => [enemyKey(e.index), e.hp] as const)].find(([k]) => k === at)?.[1] : frames[i - 1]!.hp[at];
          assert.equal(f.effect.was, before, 'was is the health before the act');
          assert.notEqual(f.hp[at], f.effect.was);
          drained++;
        }
      }
      const m = stageModel(state, { place: run.plan.locationId, seed: run.id }, next, { picks: {} }, frames[0]);
      assert.ok(m.effect && m.targets.length === 0, 'no rings while a round plays');
      checked++;
    }
    assert.ok(checked >= 5, `rounds checked: ${checked}`);
    assert.ok(drained > 0, 'some bar drained');
  });

  test('nothing to play when the fight hasn’t moved on', () => {
    assert.deepEqual(roundFrames(VIEW, VIEW), []);
  });
});

describe('a job on the stage (2.5.0)', () => {
  const goal: NonNullable<FightView['goal']> = { id: 'hold_door', title: 'Hold the door', move: 'Hold the door', intro: 'More of them are coming through a side door.', detail: '', progress: 0, needed: 3, state: 'open', doneLine: 'The door is shut and wedged. No more get through.', lostLine: 'Another one comes through the door.' };
  const third = { ...VIEW.enemies[0]!, index: 2, name: 'Raider Scav 3', hp: 10, state: 'waiting' as const };
  const before: FightView = { ...VIEW, enemies: [...VIEW.enemies, third], goal, lines: [{ text: 'a' }] };
  const after: FightView = {
    ...before,
    round: 3,
    enemies: [...VIEW.enemies, { ...third, state: 'up' }],
    goal: { ...goal, progress: 1 },
    lines: [{ text: 'a' }, { text: 'Mara puts a shoulder to the door. (1 of 3)' }, { text: 'Another one comes through the door.' }],
    acts: [
      { round: 2, line: 1, by: 'a', kind: 'job', amount: 1 },
      { round: 2, line: 2, by: 2, kind: 'arrive' },
    ],
  };
  const at = { place: 'kessler_farm', seed: 'job' };

  test('one behind the door isn’t on the stage until it comes through', () => {
    assert.deepEqual(stageModel(openGame('job'), at, before, { picks: {} }).enemies.map((e) => e.key), [enemyKey(0), enemyKey(1)]);
    const frames = roundFrames(before, after);
    assert.equal(frames.length, 2);
    assert.equal(frames[0]!.state[enemyKey(2)], 'waiting');
    assert.equal(frames[1]!.state[enemyKey(2)], 'up');
    assert.equal(frames[1]!.effect.pop, 'Comes through');
    assert.equal(stageModel(openGame('job'), at, after, { picks: {} }, frames[1]).enemies.length, 3);
  });

  test('the job’s plate counts the work as the round plays, and says how it ended', () => {
    const frames = roundFrames(before, after);
    assert.equal(frames[0]!.effect.pop, 'Hold the door');
    const shown = stageModel(openGame('job'), at, after, { picks: {} }, frames[0]);
    assert.deepEqual(shown.job, { title: 'Hold the door', needed: 3, progress: 1, state: 'open' });
    const done = stageModel(openGame('job'), at, { ...after, goal: { ...goal, progress: 3, state: 'done' } }, { picks: {} });
    assert.equal(done.job!.state, 'done');
    assert.equal(stageModel(openGame('job'), at, VIEW, { picks: {} }).job, undefined);
  });
});

describe('fights that need thought on the stage (3.8.0)', () => {
  const scav = VIEW.enemies[0]!;
  /** VIEW with the enemies doing what's given. */
  const doing = (...intents: NonNullable<FightView['enemies'][number]['intent']>[]): FightView => ({
    ...VIEW,
    enemies: intents.map((intent, index) => ({ ...scav, index, name: `Raider ${index + 1}`, hp: 10, intent })),
  });

  test('over each of the crew, what is coming at them: a number, red when it could put them down', () => {
    const view = doing({ kind: 'strike', at: 'a' }, { kind: 'heavy', at: 'a' });
    const m = stageModel(openGame('marks'), { place: 'kessler_farm', seed: 'x' }, view, { picks: {} });
    const mara = m.crew.find((f) => f.key === crewKey('a'))!;
    assert.deepEqual(mara.threat, { amount: 9, drop: false, fire: false, next: false });
    assert.equal(m.crew.find((f) => f.key === crewKey('b'))!.threat, undefined, 'nothing at Kai');
    const worse = doing({ kind: 'shot', at: 'a' }, { kind: 'heavy', at: 'a' });
    assert.equal(stageModel(openGame('marks'), { place: 'kessler_farm', seed: 'x' }, worse, { picks: {} }).crew[0]!.threat!.drop, true, '12 on 10 HP');
  });

  test('a firebomb counts on everyone in the rank it is thrown at; a shot lined up at someone shows for next round', () => {
    const bug = { ...scav, burn: 4 };
    const view: FightView = { ...VIEW, enemies: [{ ...bug, intent: { kind: 'throw', at: 'a', rank: 'front' } }, { ...scav, index: 1, intent: { kind: 'aim', at: 'b' } }] };
    const m = stageModel(openGame('bomb'), { place: 'kessler_farm', seed: 'x' }, view, { picks: {} });
    assert.deepEqual(m.crew.map((f) => f.threat), [
      { amount: 4, drop: false, fire: true, next: false },
      { amount: 4, drop: false, fire: true, next: true },
    ]);
    // Sent to the back, the bomb in front misses them.
    const back = { ...view, crew: view.crew.map((c) => (c.id === 'b' ? { ...c, rank: 'back' as const } : c)) };
    assert.deepEqual(stageModel(openGame('bomb'), { place: 'kessler_farm', seed: 'x' }, back, { picks: {} }).crew[1]!.threat, { amount: 0, drop: false, fire: false, next: true });
  });

  test('one of theirs about to be patched up shows how much; someone in a grip is marked', () => {
    const view: FightView = {
      ...VIEW,
      enemies: [{ ...scav, hp: 4 }, { ...scav, index: 1, name: 'Raider Patcher', kind: 'raider_patcher', rank: 'back', mends: 6, intent: { kind: 'mend', ally: 0 } }],
      crew: [{ ...VIEW.crew[0]!, heldBy: 0 }, VIEW.crew[1]!],
    };
    const m = stageModel(openGame('mend'), { place: 'kessler_farm', seed: 'x' }, view, { picks: {} });
    assert.equal(m.enemies[0]!.mending, 6);
    assert.equal(m.enemies[1]!.intent?.ally, enemyKey(0));
    assert.equal(m.crew[0]!.held, true);
    assert.equal(m.crew[1]!.held, undefined);
  });

  test('a round played back: a firebomb burns, a patcher mends, a shove lands', () => {
    const before: FightView = { ...VIEW, enemies: [{ ...scav, hp: 4 }, { ...scav, index: 1, hp: 6 }] };
    const after: FightView = {
      ...before,
      enemies: [{ ...scav, hp: 8 }, { ...scav, index: 1, hp: 2 }],
      crew: [{ ...VIEW.crew[0]!, hp: 6 }, VIEW.crew[1]!],
      acts: [
        { round: 2, line: 0, by: 'b', at: 1, kind: 'shove', ok: true },
        { round: 2, line: 1, by: 1, kind: 'throw' },
        { round: 2, line: 1, by: 1, at: 'a', kind: 'burn', amount: 4 },
        { round: 2, line: 2, by: 1, at: 1, kind: 'burn', amount: 4 },
        { round: 2, line: 3, by: 0, at: 0, kind: 'mend', amount: 4 },
      ],
    };
    const frames = roundFrames(before, after);
    assert.deepEqual(frames.map((f) => f.effect.pop), ['Shoved', 'Firebomb!', '-4', '-4', '+4']);
    assert.equal(frames[2]!.hp[crewKey('a')], 6);
    assert.equal(frames[3]!.hp[enemyKey(1)], 2);
    assert.equal(frames[4]!.hp[enemyKey(0)], 8);
  });
});

describe('the crew shout on the stage (3.19.0)', () => {
  /** A frame of `act`, with `crew` standing (and whoever's in `down` down). */
  const frame = (crew: string[], act: Partial<FightAct>, down: string[] = []): StageFrame => ({
    round: 2,
    line: act.line ?? 0,
    effect: { by: 'e:0', motion: 'none', reaction: 'none', tone: 'plain' },
    hp: Object.fromEntries(crew.map((id) => [crewKey(id), 10])),
    state: Object.fromEntries(crew.map((id) => [crewKey(id), down.includes(id) ? 'down' : 'up'])),
    stunned: {},
    act: { round: 2, line: 0, by: 0, kind: 'miss', ...act },
  });

  test('someone going down gets a shout from their partner first, and it hangs over them for three frames', () => {
    const state = openGame('shout');
    const [a, b, c] = state.survivors;
    becomePartners(state, a!, b!, 1);
    const ids = [a!.id, b!.id, c!.id];
    const frames = voiceFrames(state, [
      frame(ids, { kind: 'hit', by: 0, at: a!.id, down: true, amount: 8, line: 1 }, [a!.id]),
      frame(ids, { kind: 'miss', by: 1, line: 2 }, [a!.id]),
      frame(ids, { kind: 'miss', by: 0, line: 3 }, [a!.id]),
      frame(ids, { kind: 'miss', by: 1, line: 4 }, [a!.id]),
    ]);
    const say = frames[0]!.say!;
    assert.equal(say.key, crewKey(b!.id), 'the partner shouts');
    assert.ok(say.text.length > 0 && say.text.split(' ').length <= 8, say.text);
    assert.deepEqual(frames.slice(1, 3).map((f) => f.say), [{ ...say, age: 1 }, { ...say, age: 2 }]);
    assert.equal(frames[3]!.say, undefined);
  });

  test('a first kill is called out, a friend down is avenged, and nobody down says anything', () => {
    const state = openGame('shout-kill');
    const [a, b, c] = state.survivors;
    const ids = [a!.id, b!.id, c!.id];
    const kill = voiceFrames(state, [frame(ids, { kind: 'kill', by: a!.id, at: 0 })]);
    assert.equal(kill[0]!.say?.key, crewKey(a!.id));
    becomePartners(state, a!, b!, 1);
    const avenged = voiceFrames(state, [frame(ids, { kind: 'kill', by: a!.id, at: 0 }, [b!.id])]);
    assert.ok(avenged[0]!.say?.text, 'something for the friend down');
    // Everyone else down: nobody to shout when the last goes down.
    const alone = voiceFrames(state, [frame(ids, { kind: 'hit', by: 0, at: a!.id, down: true }, ids)]);
    assert.equal(alone[0]!.say, undefined);
  });

  test('the same round shouts the same lines every time it plays', () => {
    const { state, run, view } = commanded('shout-replay');
    const next = commandRound(state, run.id, { moves: {} }, run.lead!.fights[0]!.at + 5000);
    if (!next) return;
    const once = voiceFrames(state, roundFrames(view, next), run.id).map((f) => f.say);
    const twice = voiceFrames(state, roundFrames(view, next), run.id).map((f) => f.say);
    assert.deepEqual(once, twice);
  });

  test('a shout is a bubble over them on the stage, in two lines at most, popped in only when new', () => {
    assert.deepEqual(bubbleLines('Got one!'), ['Got one!']);
    const two = bubbleLines('Stay with me, Kai, stay with me');
    assert.equal(two.length, 2);
    assert.equal(two.join(' '), 'Stay with me, Kai, stay with me');
    const at = { place: 'kessler_farm', seed: 'say' };
    const f = { ...frame(['a', 'b'], { kind: 'miss' }), say: { key: crewKey('a'), text: 'Ha! <Down> you go', age: 0 } };
    const m = stageModel(openGame('say'), at, VIEW, { picks: {} }, f);
    assert.deepEqual(m.say, f.say);
    const svg = stageSvg(m);
    assert.match(svg, /class="bt-say is-new"/);
    assert.match(svg, /&lt;Down&gt;/);
    assert.doesNotMatch(stageSvg({ ...m, say: { ...m.say!, age: 1 } }), /is-new/);
    assert.doesNotMatch(stageSvg(stageModel(openGame('say'), at, VIEW, { picks: {} })), /bt-say/);
  });
});
