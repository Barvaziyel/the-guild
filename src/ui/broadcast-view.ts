/**
 * The night of the broadcast (3.17.0, step 5; DESIGN §9.11): the first week's last step, played as a scene rather
 * than told on a card. Everyone at home crowds round the radio at the foot of the new tower; the dial is turned, the
 * squelch opens, and Haven's voice comes through, line by line, as Aviel recorded it. It reads names of people who
 * reached Haven, and the third is someone the Depot lost: on it, the face of the one who lost them, lit by the dial.
 * "This is Haven. Come home." brings Haven's tune in for the first time; then who hopes, who doubts, and the one who
 * says nothing. Then the page for the road east (`journalPage`). Plain TypeScript, tested in Node.
 */
import { HAVEN_ON_AIR, Rng, atDepot, broadcastNames, fillRoles, hasTrait, lostText, promiseKeeper, type GameState, type Survivor } from '../engine/index.ts';
import { portraitSvg } from '../portrait/portrait.ts';
import { AHEAD, RADIO_SPOTS, radioSetSvg, yardSvg, type AheadId } from '../scene/index.ts';
import { closeUp, type OpeningShot, type ShotLine } from './opening-view.ts';
import { readingTime } from './scene-view.ts';
import type { AmbienceMix, Cue } from './sound-view.ts';
import { figureLook, yardModel } from './yard-view.ts';

/** The foot of the Radio Tower and the ground in front of it, up close: as tall as a phone's screen, to fill it. */
const TOWER_FOOT = { x: 228, y: 30, w: 172, h: 300 };

/** The radio's own sound under its shots: the night outside, low. */
const INSIDE: AmbienceMix = { wind: 0.25, fire: 0, crickets: 0.45, birds: 0 };

/** Each name the broadcast reads, as its sound. */
const nameCue = (name: string, delay: number): Cue => ({ id: `on_air_${name.toLowerCase()}` as Cue['id'], delay });

/** Each shot stays its motion's length, or longer if its line needs it. */
const hold = (text: string, seconds: number): number => Math.max(seconds * 1000, readingTime(text) + 800);

/** Someone's face in the dark, lit from in front by the radio's dial: amber, steady, the dark close round it. */
export function dialLitFace(s: Survivor): string {
  const portrait = portraitSvg(s, { background: false }).replace('<svg ', '<svg x="10" y="110" width="380" height="380" ');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" class="yard opening-shot rd-face" role="img" aria-label="${s.firstName}, by the radio">` +
    `<defs><radialGradient id="rd-facelight" cx="50%" cy="62%" r="62%"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.7"/><stop offset="0.5" stop-color="#b4761f" stop-opacity="0.28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="rd-facedark" cx="50%" cy="50%" r="60%"><stop offset="0.4" stop-color="#07060a" stop-opacity="0"/><stop offset="1" stop-color="#07060a" stop-opacity="0.96"/></radialGradient>` +
    `<filter id="rd-amber"><feColorMatrix type="matrix" values="0.9 0.16 0 0 0.02  0.1 0.7 0.02 0 0  0 0.1 0.36 0 0  0 0 0 1 0"/></filter></defs>` +
    `<rect width="400" height="600" fill="#0b0a0f"/>` +
    `<g filter="url(#rd-amber)">${portrait}</g>` +
    `<rect class="rd-facewash" width="400" height="600" fill="url(#rd-facelight)" style="mix-blend-mode:screen"/>` +
    `<rect width="400" height="600" fill="url(#rd-facedark)"/>` +
    `</svg>`
  );
}

/** Who reacts after: someone who hopes, someone who doubts (a Cynic or the Paranoid if there's one), and the keeper. */
export function listeners(state: GameState): { home: Survivor[]; keeper?: Survivor; hope?: Survivor; doubt?: Survivor; tuner?: Survivor } {
  const home = state.survivors.filter(atDepot);
  const keeper = promiseKeeper(state);
  const here = keeper && home.includes(keeper) ? keeper : undefined;
  const rng = new Rng(`lost:${state.seed}:night`);
  const others = rng.shuffle(home.filter((s) => s !== here));
  // Hope and doubt are said out loud: only with someone there to hear them.
  const talk = home.length > 1 ? others : [];
  const doubt = talk.find((s) => hasTrait(s, 'cynic') || hasTrait(s, 'paranoid')) ?? (talk.length > 1 ? talk[1] : undefined);
  const hope = talk.find((s) => s !== doubt && hasTrait(s, 'optimist')) ?? talk.find((s) => s !== doubt);
  const tuner = others[0] ?? here;
  return { home, ...(here ? { keeper: here } : {}), ...(hope ? { hope } : {}), ...(doubt ? { doubt } : {}), ...(tuner ? { tuner } : {}) };
}

export function broadcastShots(state: GameState): OpeningShot[] {
  const lost = state.lost;
  const { home, keeper, hope, doubt, tuner } = listeners(state);
  const names = broadcastNames(state);
  const [first, second, third, fourth] = names as [string, string, string, string];
  const said = (text: string): string => `“${text}”`;

  // The foot of the tower at night, the radio set out on a crate: everyone at home walks in along the ground one after
  // another, the children with them, and takes a place round it, the furthest places first so nobody walks
  // through anyone. Anyone laid up stays where they are.
  const night = yardModel(state, 22);
  const children = night.people.filter((p) => p.place.kind === 'child');
  const coming = [...home.map((s) => ({ id: s.id, look: figureLook(s), go: '', label: s.firstName })), ...children.map(({ place: _, ...p }) => p)].slice(0, RADIO_SPOTS.length);
  const order = coming.map((_, slot) => slot).sort((a, b) => RADIO_SPOTS[b]!.x - RADIO_SPOTS[a]!.x);
  const gap = Math.min(0.9, 3.2 / Math.max(1, coming.length - 1));
  const gathered = coming.map((p, slot) => {
    const spot = RADIO_SPOTS[slot]!;
    // In along the ground in front of the radio's crate, each a little nearer or further.
    const walkIn = { x: TOWER_FOOT.x - 14, y: 216 + (slot % 3) * 3, after: 0.4 + order.indexOf(slot) * gap };
    return { ...p, place: { kind: 'radio' as const, slot, walkIn } };
  });
  const walking = new Set(gathered.map((p) => p.id));
  const yard = { ...night, people: [...night.people.filter((p) => !walking.has(p.id)), ...gathered], trips: [] };
  const gather =
    home.length === 0
      ? 'That night the new radio crackled away to an empty yard.'
      : home.length === 1
        ? `That night ${home[0]!.firstName} came alone to the foot of the new tower, to hear what the radio could pick up.`
        : 'That night everyone at the Depot came to the foot of the new tower, to hear what the radio could pick up.';
  // Feet on the gravel while they walk in, one after another.
  const steps: Cue[] = gathered.slice(0, 3).map((_, k) => ({ id: 'gravel_walk', gain: 0.35, delay: 0.5 + k * gap }));

  // Turning the dial: static, the whistle sweeping onto the station, the squelch opening, then the voice.
  const tuning = tuner && home.length > 1 ? `Mostly static. ${tuner.firstName} works the dial a hair at a time.` : 'Mostly static. The dial, a hair at a time.';
  const lines = HAVEN_ON_AIR.lines;
  const voice: ShotLine[] = [
    { at: 3.5, text: said(lines[0]!), radio: true },
    { at: 5.3, text: said(lines[1]!), radio: true },
    { at: 11.4, text: said(lines[2]!), radio: true },
    { at: 14.9, text: said(lines[3]!), radio: true },
  ];

  // The names: two read on the radio; the third the lost one's, on the keeper's face if they're here to hear it.
  const onFace = lost !== undefined && keeper !== undefined && third === lost.name;
  const read = onFace ? [first, second] : [first, second, third, fourth];
  const nameLines: ShotLine[] = read.map((n, k) => ({ at: 3.4 + k * 1.4, text: said(read.slice(0, k + 1).join('. ') + '.'), radio: true }));

  const reactions: OpeningShot[] = [];
  if (hope) {
    const text = fillRoles('“Power. Clean water.” {a.first} laughs, once, as if it hurts. “Room for us.”', { a: hope });
    reactions.push({ svg: dialLitFace(hope), caption: text, ms: hold(text, 4.5), push: { x: 50, y: 40 }, sound: { ambience: INSIDE, cues: [] } });
  }
  if (doubt) {
    const text = fillRoles('“Nobody gives away clean water,” says {a.first}. “Not these days. Ask what they want for it.”', { a: doubt });
    reactions.push({ svg: dialLitFace(doubt), caption: text, ms: hold(text, 4.5), push: { x: 50, y: 40 }, sound: { ambience: INSIDE, cues: [] } });
  }
  if (keeper && lost) {
    const theirs = lost.of === keeper.id ? '{a.their} {relation}’s name' : '{lost}’s name';
    const text = lostText(`{a.first} doesn’t say a word. {a.They} sits by the radio all night, and every hour ${theirs} comes round again.`, lost, { a: keeper });
    reactions.push({ svg: dialLitFace(keeper), caption: text, ms: hold(text, 5.5), push: { x: 50, y: 44 }, sound: { ambience: { ...INSIDE, crickets: 0.6 }, cues: [] } });
  }

  const comeHome = 'Then static. On the hour it comes again: the same words, the same names.';
  return [
    {
      svg: closeUp(yardSvg(yard, 0), TOWER_FOOT, true),
      caption: gather,
      ms: hold(gather, 9.5),
      push: { x: 69, y: 57 },
      // No music yet: the night, and the scene's own sounds, until Haven's tune at the end.
      sound: { ambience: { wind: 0.45, fire: 0.3, crickets: 0.8, birds: 0 }, cues: home.length > 0 ? steps : [], music: [{ id: null, at: 0 }] },
    },
    {
      svg: radioSetSvg({ tuning: true }),
      caption: tuning,
      ms: 18600,
      then: voice,
      sound: {
        ambience: INSIDE,
        cues: [
          { id: 'static', gain: 0.5, delay: 0.1 },
          { id: 'dial', delay: 0.6 },
          { id: 'squelch', delay: 3.1 },
          { id: 'on_air_line_1', delay: 3.5 },
          { id: 'on_air_line_2', delay: 5.3 },
          { id: 'on_air_line_3', delay: 11.4 },
          { id: 'on_air_line_4', delay: 14.9 },
        ],
      },
    },
    {
      svg: radioSetSvg({ voice: true }),
      caption: said(HAVEN_ON_AIR.names),
      radio: true,
      ms: onFace ? 6000 : 9400,
      then: nameLines,
      sound: { ambience: INSIDE, cues: [{ id: 'on_air_names', delay: 0.3 }, ...read.map((n, k) => nameCue(n, 3.4 + k * 1.4))] },
    },
    ...(onFace
      ? [
          {
            svg: dialLitFace(keeper),
            caption: said(`${third}.`),
            quote: true,
            radio: true,
            ms: 5400,
            push: { x: 50, y: 40 },
            then: [{ at: 1.8, text: said(`${third}. ${fourth}.`), quote: true, radio: true }],
            sound: { ambience: { ...INSIDE, crickets: 0.2 }, cues: [nameCue(third, 0.2), nameCue(fourth, 1.8)] },
          } satisfies OpeningShot,
        ]
      : []),
    {
      svg: radioSetSvg({ voice: true }),
      caption: said(HAVEN_ON_AIR.after[0]!),
      radio: true,
      ms: hold(comeHome, 10.5),
      then: [
        { at: 3.6, text: said(HAVEN_ON_AIR.after[1]!), radio: true },
        { at: 6.6, text: comeHome },
      ],
      // "This is Haven. Come home." and Haven's tune for the first time (the Haven tab's, §14.1); then the carrier
      // drops and the static comes back.
      sound: {
        ambience: INSIDE,
        cues: [
          // The static goes on under it at the same level: the first bed runs out as this shot starts.
          { id: 'static', gain: 0.5, delay: 0.1 },
          { id: 'on_air_after_1', delay: 0.4 },
          { id: 'on_air_after_2', delay: 3.6 },
          { id: 'squelch', delay: 6.3 },
        ],
        music: [{ id: 'haven', at: 3.6 }],
      },
    },
    ...reactions,
  ];
}

/** What lies ahead on the page for the road east, a sketch each: a word under it, no more. */
export function journalAhead(): { id: AheadId; label: string }[] {
  const labels: Record<AheadId, string> = { clues: 'Clues', vultures: 'The Vultures', glow: 'The Glow', road: 'The highway', truth: 'The truth' };
  return AHEAD.map((id) => ({ id, label: labels[id] }));
}
