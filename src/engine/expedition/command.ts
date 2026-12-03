/**
 * Fights the player commands (§7.13): which moves each person has this round,
 * and what the fight looks like when it stops for the next round's orders.
 * The rounds themselves are played in combat.ts.
 */
import { MAX_COMBAT_ROUNDS } from '../constants.ts';
import { MOVES } from '../content/moves.ts';
import { gearHooks, itemDef } from '../gear.ts';
import { effectiveStats, maxHp } from '../stats.ts';
import { visibleTraits } from '../traits.ts';
import { HAVEN_JOURNEY, getTrait } from '../content/index.ts';
import type { LogLine, MoveId, Rank, StatId, Stats } from '../types.ts';
import type { CombatEnd, Enemy, EnemyIntentKind } from './combat.ts';
import { active, withArticle, type Member, type Sim } from './context.ts';
import { enemyRank, reaches, type EnemyRank } from './reach.ts';
import { canWork, type GoalView } from './goals.ts';

/** A move someone can make this round, and what it can be aimed at. */
export interface MoveChoice {
  move: MoveId;
  /** "Shoot", "Strike" or "Punch" for an attack; the move's name otherwise. */
  name: string;
  detail: string;
  target: 'enemy' | 'ally' | 'none';
  /** Enemy places in the fight, or ally survivor ids. Empty when the move needs no target. */
  targets: (number | string)[];
  /** The stat it rolls, for the fight screen to show beside it (3.29.0); missing for a move that rolls nothing. */
  stat?: StatId;
}

export interface FightEnemyView {
  /** Its place in the fight: what an order's target names. */
  index: number;
  /** "Raider Scav 2", or a nemesis's or a Vulture's name. */
  name: string;
  /** Its kind of enemy: raider, feral, hollow, scrapbot. */
  type: string;
  /** Which enemy it is ('raider_gunner', 'rad_hound'...), for its drawing. */
  kind: string;
  hp: number;
  maxHp: number;
  /** `down`: on the ground, and back up at the end of the round unless someone finishes it (2.4.0). `waiting`: behind a door, not in it yet (2.5.0). */
  state: 'up' | 'down' | 'dead' | 'fled' | 'waiting';
  /** Loses its next attack. */
  stunned: boolean;
  /** A nemesis or one of the Vultures' named people. */
  named: boolean;
  /** A nemesis: an enemy with a name and a grudge (§7.7). */
  nemesis: boolean;
  /** One of the Vultures (§7.11). */
  vulture: boolean;
  /** Where it stands (2.3.0): in front, at the back (it shoots), or in the air (it flies). */
  rank: EnemyRank;
  /**
   * What it means to do this round, chosen before the crew acts (2.3.0): a hit or a big hit at someone (a survivor id),
   * or a run for it; since 3.8.0 lining up a shot (`aim`, for next round) or taking one (`shot`), mending one of its own
   * (`ally`, its place), a firebomb at a rank, a grab, or biting the one it holds (`hold`).
   */
  intent?: { kind: EnemyIntentKind; at?: string; also?: string; ally?: number; rank?: Rank };
  /** The one of the crew in its grip (3.8.0). */
  holding?: string;
  /** What it does besides hitting (3.8.0), for what it is: lines up shots, mends its own (how much), throws firebombs, grabs. */
  aims?: boolean;
  mends?: number;
  throws?: boolean;
  grabs?: boolean;
  /** A firebomb's damage on each one there, before cover (3.8.0). */
  burn?: number;
  /** What one of its hits does, before armor; a big hit does twice that. */
  damage: number;
  /** What comes off every hit on it (2.4.0: a brute's is 3). */
  armor: number;
  /** Gets back up once unless finished (hollows, 2.4.0). */
  rises: boolean;
  /** Strikes twice a round (the Shepherd, §9.12). */
  twice?: boolean;
  /** Hunts as a pack (hounds, 2.4.0). */
  pack: boolean;
  /** Winds up big hits now and then. */
  heavy: boolean;
  /** It leads them: its fall shakes the rest. */
  leader: boolean;
  /** It never breaks and runs. */
  fearless: boolean;
  /** One of a kind (§7.15, 3.12.0): its prize, a Relic (the gear's id and its name). */
  elite?: { prize: { item: string; name: string } };
  /** What elites do (3.12.0): calls more in (how many are still to come), plates left on it, sweeps a rank, goes under, strikes twice at half its HP. */
  calls?: number;
  plates?: number;
  sweeps?: boolean;
  dives?: boolean;
  enrages?: boolean;
  /** Gone under (3.12.0): out of reach this round. */
  under?: boolean;
  /** One that comes when called (3.12.0): `waiting` until it does. */
  reserve?: boolean;
}

/**
 * One thing that happened in a commanded fight, for the battle stage to play:
 * who did it (an ally's survivor id, or an enemy's place in the fight), to whom, and how it went.
 */
export interface FightAct {
  round: number;
  /** The line in `FightView.lines` that tells it; acts with no line of their own (an enemy's miss) point at the next one. */
  line: number;
  by: number | string;
  at?: number | string;
  kind: FightActKind;
  /** Damage dealt, or HP healed. */
  amount?: number;
  /** A shot rather than a blow. */
  shot?: boolean;
  /** The target went down (a person) or reels (a stunned enemy). */
  down?: boolean;
  stun?: boolean;
  /** For talk and withdraw: whether it worked. */
  ok?: boolean;
}

export type FightActKind =
  /** An attack that lands; `kill` when it finishes an enemy. */
  | 'hit'
  | 'miss'
  | 'kill'
  /** Patching someone up; `revive` gets someone down back on their feet. */
  | 'heal'
  | 'revive'
  /** Intimidate, soothe, short out. */
  | 'talk'
  | 'cover'
  | 'aim'
  | 'draw_fire'
  | 'guard'
  | 'spot'
  /** A person losing their nerve and running. */
  | 'flee'
  /** Enemies breaking, a nemesis getting away. */
  | 'break'
  | 'escape'
  /** A stunned enemy losing its attack. */
  | 'reel'
  /** The crew trying to break away. */
  | 'withdraw'
  /** A blow at one on the ground, so it stays down (2.4.0). */
  | 'finish'
  /** One on the ground getting back up (2.4.0): `amount` is its HP. */
  | 'rise'
  /** A turn on the fight's job (2.5.0): `amount` is the work done. */
  | 'job'
  /** One more of them through a door nobody held (2.5.0). */
  | 'arrive'
  /** A shove or a pin down (3.8.0): `ok` when it landed. */
  | 'shove'
  /** One of theirs patching another up (3.8.0): `amount` healed. */
  | 'mend'
  /** A firebomb thrown (3.8.0); a `burn` for each one it catches. */
  | 'throw'
  | 'burn'
  /** A hollow getting someone in its grip (3.8.0), and someone getting out of one (`by` them; `ok` when free). */
  | 'grab'
  | 'free'
  /** A hit that knocks a plate off instead (3.12.0): `amount` is how many are left. */
  | 'plate'
  /** Calling one more of them in (3.12.0); an `arrive` for the one who comes. */
  | 'call'
  /** A sweep at a rank of the crew (3.12.0); a `hit` for each one it catches. */
  | 'sweep'
  /** Going under (3.12.0), and coming up again under someone (`surface`, then a `hit` or a `miss`). */
  | 'dive'
  | 'surface';

export interface FightMemberView {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  state: 'up' | 'down' | 'dead' | 'fled';
  /** Aimed last round: the next shot is better. */
  aimed: boolean;
  /** Empty for anyone who can't act. What they can do where they stand now. */
  moves: MoveChoice[];
  /** Where they stand (2.3.0). */
  rank: Rank;
  /** What they could do from either rank, for an order that moves them. */
  byRank: Record<Rank, MoveChoice[]>;
  /** A lookout shooting from the Watchtower in a raid (§9.8). */
  perch?: boolean;
  /** One of the Vultures, fighting beside the guild at Haven's gate (§9.12). */
  ally?: boolean;
  /** In a hollow's grip (3.8.0): its place in the fight. */
  heldBy?: number;
  /** What they're like right now, gear and wounds counted, for the fight screen (3.29.0). Missing in a film. */
  stats?: Stats;
}

/** A fight stopped for orders: what the player sees on the fight screen. */
export interface FightView {
  /** The round about to be played, and how many there can be. */
  round: number;
  maxRounds: number;
  place: string;
  /** Where on the road east (§9.12), for the backdrop; missing anywhere else. */
  site?: string;
  enemies: FightEnemyView[];
  crew: FightMemberView[];
  /** What's left in the packs. */
  meds: number;
  ammo: number;
  /** The fight so far. */
  lines: LogLine[];
  /** What happened in it, act by act, for the battle stage. */
  acts: FightAct[];
  /** A raid at the Depot: the guild's dog, fighting alongside (§9.8). Its acts are by 'dog'. */
  dog?: string;
  /** How it ended, once it's over. */
  over?: CombatEnd;
  /** Their nerve, 0–100, when any of them can break (2.3.0): at 0 they run. */
  nerve?: number;
  /** The job the fight came with, if any (2.5.0). */
  goal?: GoalView;
  /** Caught off guard (3.8.0): they do nothing this round, and show nothing. */
  caught?: boolean;
  /** Over, and clean (3.10.0): the player led them to a win with nobody down. */
  clean?: boolean;
}

/** Thrown inside a replay when a fight under command needs the next round's orders. */
export class FightPause extends Error {
  view: FightView;
  constructor(view: FightView) {
    super('The fight waits for orders.');
    this.view = view;
  }
}

const living = (enemies: readonly Enemy[]): Enemy[] => enemies.filter((e) => !e.dead && !e.fled && !e.down && !e.waiting);

/** Names to tell enemies apart: "Raider Scav 1", "Raider Scav 2", "Old Notch". */
export function enemyNames(enemies: readonly Enemy[]): string[] {
  const counts = new Map<string, number>();
  for (const e of enemies) if (!e.nemesis && !e.vulture) counts.set(e.def.name, (counts.get(e.def.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return enemies.map((e) => {
    if (e.nemesis) return e.nemesis.name;
    if (e.vulture) return e.vulture.name;
    // One of a kind goes by its name, "the Butcher" (3.12.0), capitalized where a line starts with it.
    if (e.def.name.startsWith('The ')) return withArticle(e.def.name);
    if ((counts.get(e.def.name) ?? 0) < 2) return e.def.name;
    const n = (seen.get(e.def.name) ?? 0) + 1;
    seen.set(e.def.name, n);
    return `${e.def.name} ${n}`;
  });
}

/** Moves traits (that show) and equipped gear add. */
export function grantedMoves(m: Member): Set<MoveId> {
  const out = new Set<MoveId>();
  for (const t of visibleTraits(m.s)) for (const move of getTrait(t.id).hooks?.moves ?? []) out.add(move);
  for (const hooks of gearHooks(m.s)) for (const move of hooks.moves ?? []) out.add(move);
  return out;
}

/** What their weapon does this round: shoot (a gun with ammo, or the crossbow), strike, or punch. */
export function attackKind(sim: Sim, m: Member): 'shoot' | 'strike' | 'punch' {
  const weapon = m.s.equipment.weapon;
  if (!weapon) return 'punch';
  const def = itemDef(weapon);
  if (def.weaponType === 'ranged') return !def.usesAmmo || sim.ammo > 0 ? 'shoot' : 'strike';
  return 'strike';
}

const ATTACK_NAMES = { shoot: 'Shoot', strike: 'Strike', punch: 'Punch' } as const;

/**
 * Where someone stands when a fight starts (2.3.0): everyone in front, so the
 * blows spread as they always have. A lookout on the Watchtower counts as the back.
 * Sending someone back is the commander's call: safe from blows, but whoever is
 * left in front takes them all.
 */
export function defaultRank(_sim: Sim, m: Member): Rank {
  return m.perch ? 'back' : 'front';
}

/** Everything this person can do this round from where they stand (or from `rank`), with what each move can be aimed at. */
export function movesFor(sim: Sim, m: Member, enemies: readonly Enemy[], rank: Rank = m.rank ?? 'front'): MoveChoice[] {
  if (m.down || m.dead || m.fled) return [];
  // In a hollow's grip (3.8.0), there's one thing to do.
  if (m.heldBy) return [{ move: 'break_free', name: MOVES.break_free.name, detail: MOVES.break_free.detail, target: 'none', targets: [], stat: 'brawn' }];
  const foes = living(enemies);
  const kind = attackKind(sim, m);
  const gun = kind === 'shoot';
  // Blows reach only what's close (2.3.0); shots, anything.
  const from: Rank = m.perch ? 'back' : rank;
  const reachable = (shot: boolean): number[] => foes.filter((e) => reaches(shot, from, e, enemies)).map((e) => enemies.indexOf(e));
  const foeIds = reachable(gun);
  const anyFoe = foes.filter((e) => !e.under).map((e) => enemies.indexOf(e));
  const granted = grantedMoves(m);
  const out: MoveChoice[] = [];
  // What each move rolls (combat.ts): a shot is Aim and a blow Brawn; patching up and shorting out, Wits; staring down, Nerve.
  const blow: StatId = gun ? 'aim' : 'brawn';
  const rolls: Partial<Record<MoveId, StatId>> = {
    attack: blow, called_shot: blow, spray: blow, shove: blow, charge: blow, smash: 'brawn', stun: 'brawn',
    patch: 'wits', short_out: 'wits', intimidate: 'nerve', soothe: 'nerve', break_free: 'brawn',
    ...(sim.goal ? { job: sim.goal.def.stat } : {}),
  };
  const add = (move: MoveId, targets: (number | string)[] = [], name?: string, detail?: string): void => {
    const def = MOVES[move];
    if (def.target !== 'none' && targets.length === 0) return;
    const stat = rolls[move];
    out.push({ move, name: name ?? def.name, detail: detail ?? def.detail, target: def.target, targets, ...(stat ? { stat } : {}) });
  };
  // One on the ground that would get back up (2.4.0): anyone who can reach it can finish it.
  add(
    'finish',
    enemies.filter((e) => e.down && !e.dead && reaches(gun, from, e, enemies)).map((e) => enemies.indexOf(e)),
  );
  const ofType = (type: string, unnamed = false): number[] =>
    foes.filter((e) => e.def.type === type && !e.under && (!unnamed || (!e.nemesis && !e.vulture && !e.def.elite))).map((e) => enemies.indexOf(e));

  // A lookout on the Watchtower (§9.8) can only shoot, aim and point things out from up there.
  const PERCHED: readonly MoveId[] = ['attack', 'finish', 'shove', 'aim', 'called_shot', 'spray', 'spot'];
  if (m.perch && kind === 'shoot') {
    return movesFor(sim, { ...m, perch: false }, enemies, 'back').filter((c) => PERCHED.includes(c.move));
  }
  add('attack', foeIds, ATTACK_NAMES[kind]);
  // Anyone can spoil what one of them is winding up (3.8.0): a shove within reach, or a shot to pin it down.
  add('shove', foeIds, gun ? 'Pin down' : 'Shove', gun ? 'A shot to keep its head down: it loses what it was winding up, and the others hit it more easily.' : undefined);
  // The job the fight came with (2.5.0), for anyone on the ground.
  // One at a time: once someone has worked it this round, it isn't anyone else's move until the next.
  if (canWork(sim.goal, m)) add('job', [], sim.goal!.def.move, sim.goal!.def.detail);
  add('cover');
  if (sim.meds > 0) {
    const hurt = sim.members.filter((o) => !o.dead && !o.fled && (o.down || o.s.hp < maxHp(o.s))).map((o) => o.s.id);
    add('patch', hurt);
  }
  if (gun && !m.aimed) add('aim');
  if (granted.has('called_shot') && gun) add('called_shot', foeIds);
  const weapon = m.s.equipment.weapon ? itemDef(m.s.equipment.weapon) : undefined;
  if (granted.has('spray') && gun && foes.length >= 2 && (!weapon?.usesAmmo || sim.ammo >= 2)) add('spray', foeIds);
  if (granted.has('smash') && weapon?.weaponType === 'melee') add('smash', reachable(false));
  if (granted.has('stun') && weapon?.weaponType === 'melee') add('stun', reachable(false));
  if (granted.has('charge')) add('charge', foeIds);
  if (granted.has('draw_fire')) add('draw_fire');
  const others = active(sim).filter((o) => o !== m);
  if (granted.has('guard')) add('guard', others.map((o) => o.s.id));
  if (granted.has('spot') && others.length > 0) add('spot', anyFoe);
  if (granted.has('intimidate')) add('intimidate', ofType('raider', true));
  // An elite (3.12.0) can't be talked down or shorted out.
  if (granted.has('soothe')) add('soothe', ofType('feral').filter((i) => !enemies[i]!.def.elite));
  // Shorting a machine out takes a hand inside it: only what's in reach.
  if (granted.has('short_out')) add('short_out', ofType('scrapbot').filter((i) => !enemies[i]!.def.elite && reaches(false, from, enemies[i]!, enemies)));
  return out;
}

/** The move this person was ordered to make, if they can still make it at that target. */
export function validOrder(sim: Sim, m: Member, enemies: readonly Enemy[], move: MoveId, target: number | string | undefined): MoveChoice | undefined {
  const choice = movesFor(sim, m, enemies).find((c) => c.move === move);
  if (!choice) return undefined;
  if (choice.target !== 'none' && (target === undefined || !choice.targets.includes(target))) return undefined;
  return choice;
}

/** The fight as it stands before `round` (or after it, once it's over), for the fight screen. `nerve`: theirs, when any of them can break. */
export function fightView(sim: Sim, enemies: readonly Enemy[], round: number, fromLine: number, over?: CombatEnd, nerve?: number, goal?: GoalView): FightView {
  const names = enemyNames(enemies);
  const beat = sim.beats.at(-1);
  return {
    round,
    maxRounds: sim.fightRounds ?? MAX_COMBAT_ROUNDS,
    place: sim.site ? (HAVEN_JOURNEY.sites[sim.site] ?? sim.loc.name) : sim.loc.name,
    ...(sim.site ? { site: sim.site } : {}),
    enemies: enemies.map((e, index) => ({
      index,
      name: names[index]!,
      type: e.def.type,
      kind: e.def.id,
      hp: Math.max(0, e.hp),
      maxHp: e.maxHp,
      state: e.dead ? 'dead' : e.fled ? 'fled' : e.down ? 'down' : e.waiting ? 'waiting' : 'up',
      stunned: e.stunned === true,
      named: e.nemesis !== undefined || e.vulture !== undefined || e.def.elite !== undefined,
      nemesis: e.nemesis !== undefined,
      vulture: e.def.id.startsWith('vulture_'),
      rank: enemyRank(e),
      damage: e.damage,
      armor: e.def.armor,
      rises: e.def.rises === true && !e.rose && !e.nemesis,
      ...((e.def.attacks ?? 1) > 1 || (e.def.enrages && e.hp * 2 <= e.maxHp) ? { twice: true } : {}),
      pack: e.def.pack === true,
      heavy: e.def.heavy !== undefined,
      ...(e.intent && !over && !e.dead && !e.fled
        ? {
            intent: {
              kind: e.intent.kind,
              ...(e.intent.at ? { at: e.intent.at.s.id } : {}),
              ...(e.intent.also ? { also: e.intent.also.s.id } : {}),
              ...(e.intent.ally ? { ally: enemies.indexOf(e.intent.ally) } : {}),
              ...(e.intent.rank ? { rank: e.intent.rank } : {}),
            },
          }
        : {}),
      ...(e.holding && !over ? { holding: e.holding.s.id } : {}),
      ...(e.def.aims ? { aims: true } : {}),
      ...(e.def.mends ? { mends: e.def.mends } : {}),
      ...(e.def.throws ? { throws: true } : {}),
      ...(e.def.grabs ? { grabs: true } : {}),
      ...(e.def.throws ? { burn: e.def.throws.damage + (e.damage - e.def.damage) } : {}),
      leader: e.def.leader === true,
      fearless: e.def.morale === 'fearless' || e.nemesis !== undefined,
      ...(e.def.elite ? { elite: { prize: { item: e.def.elite.prize.item, name: e.def.elite.prize.name } } } : {}),
      ...(e.def.calls ? { calls: enemies.filter((o) => o.reserve && o.waiting).length } : {}),
      ...(e.plates !== undefined ? { plates: e.plates } : {}),
      ...(e.def.sweeps ? { sweeps: true } : {}),
      ...(e.def.dives ? { dives: true } : {}),
      ...(e.def.enrages ? { enrages: true } : {}),
      ...(e.under && !over ? { under: true } : {}),
      ...(e.reserve ? { reserve: true } : {}),
    })),
    crew: sim.members.map((m) => ({
      id: m.s.id,
      name: m.s.firstName,
      hp: m.s.hp,
      maxHp: maxHp(m.s),
      state: m.dead ? 'dead' : m.down ? 'down' : m.fled ? 'fled' : 'up',
      aimed: m.aimed === true,
      moves: movesFor(sim, m, enemies),
      rank: m.rank ?? 'front',
      byRank: { front: movesFor(sim, m, enemies, 'front'), back: movesFor(sim, m, enemies, 'back') },
      stats: effectiveStats(m.s),
      ...(m.perch ? { perch: true } : {}),
      ...(m.ally ? { ally: true } : {}),
      ...(m.heldBy && !over ? { heldBy: enemies.indexOf(m.heldBy) } : {}),
    })),
    ...(sim.gate?.dog ? { dog: sim.gate.dog } : {}),
    meds: sim.meds,
    ammo: sim.ammo,
    lines: beat ? beat.lines.slice(fromLine) : [],
    acts: (sim.fightActs?.acts ?? []).map((a) => ({ ...a, line: a.line - fromLine })),
    ...(over ? { over } : {}),
    ...(nerve !== undefined ? { nerve: Math.max(0, Math.round(nerve)) } : {}),
    ...(goal ? { goal } : {}),
    ...(sim.caught && !over ? { caught: true } : {}),
  };
}
