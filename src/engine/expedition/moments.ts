/**
 * A run's biggest moment (§7.17, 3.21.0; Aviel, 2026-12-02: the report opens on it, skippable). Picked from what the
 * run wrote in the crew's Chronicles, beat by beat (`Beat.marks`): a death above all, then bringing down an elite or a
 * nemesis, a clue to Haven, a life saved, running from a fight, a new nemesis, a new trait, a bad wound, a name...
 * With nothing of that, the run's biggest fight. In a fight, the moment keeps the fight up to the blow that made it.
 */
import type { Beat, BeatMark, BestMoment, FightFilm, MomentKind } from '../types.ts';

/** What a Chronicle line makes of a moment, by its tags, from the biggest down. Anything else isn't one. */
const RANKS: { kind: MomentKind; rank: number; is: (tags: readonly string[]) => boolean }[] = [
  { kind: 'death', rank: 100, is: (t) => t.includes('death') },
  { kind: 'elite', rank: 92, is: (t) => t.includes('elite') && t.includes('killed') },
  { kind: 'nemesis', rank: 88, is: (t) => t.includes('nemesis') && t.includes('killed') },
  { kind: 'clue', rank: 85, is: (t) => t.includes('haven') && t.includes('clue') },
  { kind: 'prize', rank: 80, is: (t) => t.includes('special') },
  { kind: 'rescue', rank: 75, is: (t) => t.includes('rescue') },
  { kind: 'fled', rank: 72, is: (t) => t.includes('fled') },
  { kind: 'named', rank: 70, is: (t) => t.includes('nemesis') && t.includes('named') },
  { kind: 'trait', rank: 65, is: (t) => t.includes('trait') },
  { kind: 'wound', rank: 60, is: (t) => t.includes('wound') },
  { kind: 'nickname', rank: 58, is: (t) => t.includes('nickname') || t.includes('named-gear') },
  { kind: 'event', rank: 50, is: (t) => t.includes('event') },
  { kind: 'held', rank: 45, is: (t) => t.includes('stress') },
  { kind: 'sighted', rank: 42, is: (t) => t.includes('elite') },
  { kind: 'bond', rank: 35, is: (t) => t.includes('relationship') || t.includes('mentor') },
];

/** The biggest fight, when nothing else stood out. */
const FIGHT_RANK = 15;

/** What kind of moment a Chronicle line is, and how big. */
export function momentOf(mark: BeatMark): { kind: MomentKind; rank: number } | undefined {
  const r = RANKS.find((x) => x.is(mark.tags));
  return r ? { kind: r.kind, rank: r.rank } : undefined;
}

/** The blow in a fight that made the moment: someone put down, a kill, a life pulled back, a run for it. */
export function keyAct(film: FightFilm, kind: MomentKind, who?: string): number {
  const acts = film.end.acts;
  const last = (pick: (i: number) => boolean): number => {
    for (let i = acts.length - 1; i >= 0; i--) if (pick(i)) return i;
    return -1;
  };
  const downed = (): number => last((i) => acts[i]!.at === who && acts[i]!.down === true);
  let k = -1;
  switch (kind) {
    case 'elite':
    case 'nemesis':
      k = last((i) => (acts[i]!.kind === 'kill' || acts[i]!.kind === 'finish') && acts[i]!.by === who);
      break;
    case 'rescue':
      k = last((i) => acts[i]!.kind === 'revive' && acts[i]!.by === who);
      break;
    case 'fled':
      k = last((i) => acts[i]!.kind === 'flee' && acts[i]!.by === who);
      break;
    case 'fight':
      break;
    default:
      k = downed();
      if (k < 0) k = last((i) => acts[i]!.at === who || acts[i]!.by === who);
  }
  return k >= 0 ? k : acts.length - 1;
}

/** The run's biggest moment from its beats, if anything stood out. */
export function bestMoment(beats: readonly Beat[]): BestMoment | undefined {
  let best: { beat: number; mark: BeatMark; kind: MomentKind; rank: number } | undefined;
  beats.forEach((b, i) => {
    for (const mark of b.marks ?? []) {
      const m = momentOf(mark);
      // The bigger wins; the same size, the later beat (the first line of it within a beat).
      if (m && (!best || m.rank > best.rank || (m.rank === best.rank && i > best.beat))) best = { beat: i, mark, ...m };
    }
  });
  if (!best) {
    // Nothing written: the biggest fight they had, if they had one.
    let fight: number | undefined;
    beats.forEach((b, i) => {
      if (b.fight && b.fight.end.acts.length > 0 && (fight === undefined || b.fight.end.acts.length > beats[fight]!.fight!.end.acts.length)) fight = i;
    });
    if (fight === undefined) return undefined;
    const b = beats[fight]!;
    return withFight({ beat: fight, kind: 'fight', text: b.lines.at(-1)?.text ?? b.title }, b.fight!);
  }
  const b = beats[best.beat]!;
  const moment: BestMoment = { beat: best.beat, kind: best.kind, who: best.mark.who, text: best.mark.text };
  return b.fight && b.fight.end.acts.length > 0 && best.rank > FIGHT_RANK ? withFight(moment, b.fight) : moment;
}

/** The moment with its fight, kept only up to the blow that made it. */
function withFight(moment: BestMoment, film: FightFilm): BestMoment {
  const act = keyAct(film, moment.kind, moment.who);
  return { ...moment, act, fight: { ...film, end: { ...film.end, acts: film.end.acts.slice(0, act + 1) } } };
}
