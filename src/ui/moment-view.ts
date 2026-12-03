/**
 * The report opens on the run's biggest moment (§7.17, 3.21.0; Aviel, 2026-12-02: "2 but skippable"): in a fight, the
 * last few blows up to the one that made it, played on the battle stage; otherwise the crew there, standing, with the
 * beat's stamp. Then a stamp word comes down, with whose it was and the line it wrote in their Chronicle. Skippable;
 * then the report, the haul flying home as before.
 */
import { getLocation, type BestMoment, type FightView, type GameState, type MomentKind, type RunReport } from '../engine/index.ts';
import type { TrailModel } from '../scene/index.ts';
import { FRAME_MS, crewKey, enemyKey, roundFrames, type StageFrame } from './battle-view.ts';
import type { Cue } from './sound-view.ts';
import { findAnySurvivor } from './view.ts';
import { figureLook } from './yard-view.ts';

/** The word stamped over the moment. */
export const MOMENT_WORDS: Record<MomentKind, string> = {
  death: 'Lost',
  elite: 'Brought down',
  nemesis: 'Settled',
  clue: 'A clue',
  prize: 'Found',
  rescue: 'Saved',
  fled: 'Ran',
  named: 'Got away',
  trait: 'Changed',
  wound: 'Wounded',
  nickname: 'A name',
  event: 'Remembered',
  held: 'Held on',
  sighted: 'Sighted',
  bond: 'Bonded',
  fight: 'Fought',
};

/** How many blows lead up to the one that made it. */
export const CLIP_BLOWS = 4;
/** The stamp comes down this long after the last blow, and the moment can be left this long after that, ms. */
export const STAMP_AFTER_MS = 500;
export const READ_MS = 2500;

/** The fight as it stood after the first `n` of its acts, from the frame those acts leave (`f`, none for before any). */
function viewAt(film: NonNullable<BestMoment['fight']>, n: number, f: StageFrame | undefined): FightView {
  const end = film.end;
  if (!f) return { ...film.start, acts: [] };
  const { over: _over, ...rest } = end;
  return {
    ...rest,
    acts: end.acts.slice(0, n),
    crew: end.crew.map((c) => ({ ...c, hp: f.hp[crewKey(c.id)] ?? c.hp, state: (f.state[crewKey(c.id)] as typeof c.state) ?? c.state })),
    enemies: end.enemies.map((e) => ({
      ...e,
      hp: f.hp[enemyKey(e.index)] ?? e.hp,
      state: (f.state[enemyKey(e.index)] as typeof e.state) ?? e.state,
      stunned: f.stunned[enemyKey(e.index)] ?? e.stunned,
    })),
  };
}

/**
 * The last few blows of a fight up to the one that made the moment, as the two views the battle stage plays between:
 * how it stood just before them, and just after the blow, with nothing after it shown.
 */
export function momentClip(moment: BestMoment): { before: FightView; after: FightView } | undefined {
  const film = moment.fight;
  if (!film || moment.act === undefined) return undefined;
  const frames = roundFrames(film.start, film.end);
  const act = Math.min(moment.act, frames.length - 1);
  if (act < 0) return undefined;
  const from = Math.max(0, act - CLIP_BLOWS + 1);
  return { before: viewAt(film, from, frames[from - 1]), after: viewAt(film, act + 1, frames[act]) };
}

/** How long the moment plays before the stamp comes down, ms. */
export function clipLength(moment: BestMoment): number {
  const clip = momentClip(moment);
  return clip ? (clip.after.acts.length - clip.before.acts.length) * FRAME_MS + 400 : 900;
}

export interface MomentView {
  word: string;
  /** The beat it happened in: its kind and name. */
  beat: { kind: string; title: string };
  who?: { id: string; name: string };
  /** The line it wrote in their Chronicle (or, for a fight, how it ended). */
  text: string;
  /** In a fight: the blows to play. */
  clip?: { before: FightView; after: FightView };
  /** Anything else: the crew there, standing. */
  trail?: TrailModel;
  cues: Cue[];
}

/** What the report's opening shows of its biggest moment. */
export function momentView(state: GameState, report: RunReport): MomentView | undefined {
  const m = report.best;
  const beat = m ? report.beats[m.beat] : undefined;
  if (!m || !beat) return undefined;
  const s = m.who ? findAnySurvivor(state, m.who) : undefined;
  const clip = momentClip(m);
  // Those still with the crew by then: anyone who died in that beat or before isn't standing there.
  const gone = new Set(report.beats.slice(0, m.beat + 1).flatMap((b) => b.dead ?? []));
  const crew = report.plan.crew
    .filter((id) => !gone.has(id))
    .flatMap((id) => {
      const p = findAnySurvivor(state, id);
      return p ? [{ key: id, look: figureLook(p), ...(p.equipment.weapon ? { weapon: p.equipment.weapon.defId } : {}) }] : [];
    });
  const place = report.plan.job === 'haven' ? 'road' : report.plan.locationId;
  const word = m.kind === 'fight' && m.fight?.end.over === 'won' ? 'Won' : MOMENT_WORDS[m.kind];
  return {
    word,
    beat: { kind: beat.kind, title: beat.title },
    ...(s ? { who: { id: s.id, name: s.firstName } } : {}),
    text: m.text,
    // Out of a fight, the crew there, standing; the moment's own stamp, with the beat's picture, comes down over them.
    ...(clip ? { clip } : { trail: { place, crew, doing: 'still' } }),
    cues: momentStampCues(m.kind),
  };
}

/** The sound of the stamp coming down, and what the moment was. */
export function momentStampCues(kind: MomentKind): Cue[] {
  const cues: Cue[] = [{ id: 'stamp', gain: 0.9 }];
  const after: Partial<Record<MomentKind, Cue['id']>> = { death: 'death', elite: 'victory', nemesis: 'victory', clue: 'clue', prize: 'reward', rescue: 'reward', fight: 'victory' };
  const id = after[kind];
  if (id) cues.push({ id, gain: 0.7, delay: 0.25 });
  return cues;
}

/** Where the place is, for the moment's header. */
export function momentPlace(report: RunReport): string {
  return report.plan.job === 'haven' ? 'The road east' : getLocation(report.plan.locationId).name;
}
