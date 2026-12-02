import { getLocation, type HappeningKind } from '../../engine/index.ts';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { GameState } from '../../engine/index.ts';
import { navigate, useNow, usePrefs } from '../hooks.ts';
import { crewMarker, DEPOT_SPOT, MAP_SPOTS, reachMap, type CrewMarker, type LabelSide, type MapNode, type MapSpot } from '../reach-map.ts';
import { joinNames } from '../runs-view.ts';
import { mapSmokeAt, omenOf } from '../omen-view.ts';
import { GLYPHS } from '../glyphs.ts';
import { SEASON_GLYPHS, SEASON_NAMES, seasonNow } from '../season-view.ts';
import { warbandOnMap } from '../warband-view.ts';
import { HAPPENING_LOOK } from '../happenings-view.ts';

/** Marker fill by danger, 1 to 5, on paper. */
const DANGER_FILL = ['#8aa77e', '#c2a654', '#c77d3f', '#a64d27', '#7e2a22'];
const INK = '#2b2420';
const PAPER = '#eadfc8';
const LINE_H = 3.6;

interface Props {
  state: GameState;
  selected?: string;
  onPick: (id: string) => void;
  /** Places with something new (3.5.0): a red dot by each. */
  marks?: Record<string, true>;
  /** What's new since the map was last looked at (3.7.0): places that draw in, and rings that fill up from where they were. */
  news?: { fresh: string[]; from: Record<string, number> };
}

/** The Reach, sketched on the journal's map page. */
export function ReachMapSvg({ state, selected, onPick, marks = {}, news }: Props) {
  const { wobble } = usePrefs();
  const map = reachMap(state);
  const fresh = new Set(news?.fresh ?? []);
  const newRoad = (r: { fromId: string; toId: string }): boolean => fresh.has(r.fromId) || fresh.has(r.toId);
  // A question mark is new when every road to it is.
  const newNode = (id: string): boolean => fresh.has(id) || (map.roads.some((r) => r.toId === id) && map.roads.filter((r) => r.toId === id).every(newRoad));
  return (
    <svg className="reach-map" viewBox="0 0 100 100" role="group" aria-label="Map of the Reach">
      <defs>
        <filter id="map-ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.4" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="0.7" />
        </filter>
      </defs>
      <g filter={wobble ? 'url(#map-ink)' : undefined}>
        {map.roads.map((r, i) => (
          <line
            key={i}
            x1={r.from.x}
            y1={r.from.y}
            x2={r.to.x}
            y2={r.to.y}
            stroke={INK}
            strokeWidth={r.known ? 0.55 : 0.4}
            strokeDasharray={r.known ? undefined : '1.2 1.4'}
            opacity={r.known ? 0.75 : 0.45}
            strokeLinecap="round"
            // A road to somewhere new draws itself in (3.7.0); a faint one to somewhere unknown fades in after it.
            {...(newRoad(r) ? (r.known ? { pathLength: 1, className: 'map-draw' } : { className: 'map-fade' }) : {})}
          />
        ))}
      </g>
      <SeasonMark state={state} />
      <Depot />
      <Omen state={state} />
      <WarbandMark state={state} />
      {map.nodes.map((n) => (
        <Node key={n.id} node={n} selected={n.id === selected} onPick={onPick} dot={marks[n.id] === true && n.id !== selected} fresh={newNode(n.id)} from={news?.from[n.id]} />
      ))}
      <Crews state={state} />
    </svg>
  );
}

/** Crews out in the Reach (3.2.0), where they are on the road: walking or driving out, at the place, coming home. */
function Crews({ state }: { state: GameState }) {
  const now = useNow(1000);
  const markers = state.runs
    .map((r) => crewMarker(state, r, now, joinNames(r.plan.crew.map((id) => state.survivors.find((s) => s.id === id)?.firstName ?? '').filter(Boolean))))
    // At the place, the badge on its marker says they're there.
    .filter((m): m is CrewMarker => m !== undefined && m.stage !== 'there');
  if (markers.length === 0) return null;
  return (
    <g className="map-crews">
      {markers.map((m, i) => (
        <g
          key={m.runId}
          className={`map-crew is-${m.stage}`}
          style={{ transform: `translate(${m.x + (i % 2) * 1.2}px, ${m.y - 2.4 - (i % 3) * 0.8}px)` }}
          role="button"
          tabIndex={0}
          aria-label={`${m.label} ${m.stage === 'out' ? 'on the way out' : m.stage === 'back' ? 'on the way home' : 'at work there'}. Open their run.`}
          onClick={() => navigate({ screen: 'run', id: m.runId })}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate({ screen: 'run', id: m.runId });
            }
          }}
        >
          <circle r={4.2} fill="transparent" />
          <ellipse cx={0} cy={-0.4} rx={2.6} ry={3.4} fill={PAPER} opacity={0.75} />
          <g transform={`scale(${m.facing * 1.55} 1.55)`}>{m.ride === 'motorcycle' ? <MapBike /> : m.driving ? <MapCar /> : <MapWalker still={m.stage === 'there'} />}</g>
        </g>
      ))}
    </g>
  );
}

/** A tiny walker in rust ink, legs going while on the road. */
function MapWalker({ still }: { still: boolean }) {
  return (
    <g className={still ? 'map-walker is-still' : 'map-walker'}>
      <circle cx={0} cy={-2.3} r={0.75} fill="#a64d27" stroke={INK} strokeWidth={0.25} />
      <line x1={0} y1={-1.5} x2={0} y2={0.2} stroke={INK} strokeWidth={0.45} strokeLinecap="round" />
      <rect x={-1.3} y={-1.5} width={1} height={1.4} rx={0.2} fill="#7d6c4f" stroke={INK} strokeWidth={0.2} />
      <line className="map-leg" x1={0} y1={0.2} x2={0.6} y2={1.6} stroke={INK} strokeWidth={0.4} strokeLinecap="round" />
      <line className="map-leg map-leg-b" x1={0} y1={0.2} x2={-0.6} y2={1.6} stroke={INK} strokeWidth={0.4} strokeLinecap="round" />
    </g>
  );
}

/** A tiny car for a crew that drove, facing right like the walker: the bonnet ahead, the windscreen sloping back (3.7.2: it faced left, so it drove backwards). */
function MapCar() {
  return (
    <g className="map-car">
      <path d="M 2 0.6 L 2 -0.6 L 0.9 -0.8 L 0.3 -1.7 L -1.1 -1.7 L -1.7 -0.7 L -2.2 -0.5 L -2.2 0.6 Z" fill="#a64d27" stroke={INK} strokeWidth={0.25} strokeLinejoin="round" />
      <circle cx={1.1} cy={0.8} r={0.55} fill={INK} />
      <circle cx={-1.3} cy={0.8} r={0.55} fill={INK} />
    </g>
  );
}

/** A tiny motorcycle with its rider, facing right (3.7.2). */
function MapBike() {
  return (
    <g className="map-car">
      <circle cx={-1.5} cy={0.7} r={0.7} fill="none" stroke={INK} strokeWidth={0.35} />
      <circle cx={1.5} cy={0.7} r={0.7} fill="none" stroke={INK} strokeWidth={0.35} />
      <path d="M -1.5 0.7 L -0.4 -0.5 L 0.9 -0.5 L 1.5 0.7 M 0.9 -0.5 L 1.3 -1.3" fill="none" stroke={INK} strokeWidth={0.3} strokeLinejoin="round" />
      <path d="M -0.9 -0.5 L 0.6 -0.5 L 0.5 -0.9 L -0.7 -0.9 Z" fill="#a64d27" stroke={INK} strokeWidth={0.2} />
      <line x1={-0.3} y1={-0.9} x2={0} y2={-2} stroke="#7d6c4f" strokeWidth={0.7} strokeLinecap="round" />
      <line x1={0.1} y1={-1.6} x2={1.2} y2={-1.3} stroke={INK} strokeWidth={0.3} strokeLinecap="round" />
      <circle cx={0.15} cy={-2.6} r={0.6} fill="#a64d27" stroke={INK} strokeWidth={0.2} />
    </g>
  );
}

/** Water over the road to a low place in spring (§9.15): blue waves under it, moving. */
function Flood({ x, y }: { x: number; y: number }) {
  return (
    <g className="map-flood" aria-hidden="true">
      <ellipse cx={x} cy={y + 3.8} rx={6.8} ry={2.2} fill="#8fb2c6" opacity={0.55} />
      {[0, 1].map((i) => (
        <path
          key={i}
          className="map-flood-wave"
          d={`M ${x - 5.5} ${y + 3.4 + i * 1.3} q 1.4 -0.9 2.75 0 t 2.75 0 t 2.75 0 t 2.75 0`}
          fill="none"
          stroke="#3e6e8a"
          strokeWidth={0.35}
          strokeLinecap="round"
          style={{ animationDelay: `-${i * 0.8}s` }}
        />
      ))}
    </g>
  );
}

/** Something at a place for a while (§9.16): a little stamp by it, popping in; a convoy still smoking. */
const MARK_COLORS: Record<HappeningKind, string> = { convoy: '#a64d27', herd: '#6f7a3a', camp: '#8a6b2e', nest: '#6b1f2a' };

function HappeningMark({ kind, x, y }: { kind: HappeningKind; x: number; y: number }) {
  return (
    <g className={`map-happening is-${kind}`} style={{ transformOrigin: `${x}px ${y}px` }} aria-hidden="true" pointerEvents="none">
      {kind === 'convoy' && (
        <g className="map-happening-smoke">
          <circle cx={x - 0.6} cy={y - 3.6} r={1.1} fill="#6d6a66" opacity={0.45} />
          <circle cx={x + 0.5} cy={y - 5.2} r={1.4} fill="#6d6a66" opacity={0.3} />
        </g>
      )}
      <circle cx={x} cy={y} r={2.5} fill="#f3ead6" stroke={MARK_COLORS[kind]} strokeWidth={0.5} />
      <g transform={`translate(${x - 1.8} ${y - 1.8}) scale(0.15)`} fill="none" stroke={MARK_COLORS[kind]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={GLYPHS[HAPPENING_LOOK[kind].glyph]} />
      </g>
    </g>
  );
}

/** The season on the map's page (§9.15): its picture in ink in the corner, and a little of it falling. */
function SeasonMark({ state }: { state: GameState }) {
  const season = seasonNow(state);
  return (
    <g className={`map-season is-${season}`} aria-label={SEASON_NAMES[season]} role="img">
      <g transform="translate(3 3) scale(0.36)" fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.7}>
        <path d={GLYPHS[SEASON_GLYPHS[season]]} />
      </g>
      <text x={13.4} y={8.4} fontSize={3.2} fontStyle="italic" fill={INK} opacity={0.7}>
        {SEASON_NAMES[season]}
      </text>
      {(season === 'winter' || season === 'autumn') &&
        Array.from({ length: season === 'winter' ? 14 : 6 }, (_, i) => (
          <circle
            key={i}
            className="map-season-fall"
            cx={(i * 37 + 11) % 100}
            cy={-2}
            r={season === 'winter' ? 0.45 : 0.6}
            fill={season === 'winter' ? '#ffffff' : '#c4662e'}
            stroke={season === 'winter' ? INK : 'none'}
            strokeWidth={0.12}
            style={{ animationDelay: `-${(i * 2.3) % 14}s`, animationDuration: `${12 + (i % 5) * 2}s` }}
          />
        ))}
    </g>
  );
}

/**
 * The warband (§9.17): its camp where it is, a cluster of figures under a red banner and their fires' smoke,
 * and the road still ahead of it to what it's after, dashed in red, marching.
 */
function WarbandMark({ state }: { state: GameState }) {
  const w = warbandOnMap(state);
  if (!w) return null;
  const spot = (id: string): { x: number; y: number } => MAP_SPOTS[id] ?? DEPOT_SPOT;
  const at = spot(w.at);
  const road = [at, ...w.ahead.map(spot), spot(w.target === 'depot' ? 'depot' : w.target)];
  const d = road.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  // Its camp just off the place, on the side away from the place's name; drawn half as big again as a mark.
  const label = (MAP_SPOTS[w.at] ?? DEPOT_SPOT).label;
  const x = at.x - 1;
  const y = label === 'above' ? at.y + 9.5 : at.y - 5;
  return (
    <g className="map-warband" aria-label={`The warband, at ${getLocation(w.at).name}`} pointerEvents="none">
      <path className="map-warband-road" d={d} fill="none" stroke="#a62a1e" strokeWidth={0.7} strokeDasharray="1.6 1.2" strokeLinecap="round" opacity={0.85} />
      <g className="map-warband-camp" style={{ transformOrigin: `${x}px ${y}px` }}>
        <g transform={`translate(${x} ${y}) scale(1.45) translate(${-x} ${-y})`}>
        {[0, 1, 2].map((i) => (
          <ellipse key={i} className="map-omen-puff" cx={x + 1.2} cy={y - 6} rx={1.4} ry={1} style={{ animationDelay: `-${i * 1.1}s` }} />
        ))}
        {[-1.6, 0, 1.6].map((dx, i) => (
          <g key={dx} className="map-warband-man" style={{ animationDelay: `-${i * 0.25}s` }}>
            <circle cx={x + dx} cy={y - 1.9} r={0.55} fill={INK} />
            <path d={`M${x + dx} ${y - 1.3}v1.6M${x + dx - 0.6} ${y + 0.9}l0.6-0.6l0.6 0.6`} stroke={INK} strokeWidth={0.45} fill="none" strokeLinecap="round" />
          </g>
        ))}
        <path d={`M${x + 2.6} ${y + 0.9}V${y - 4.6}`} stroke={INK} strokeWidth={0.4} />
        <path className="map-warband-flag" d={`M${x + 2.6} ${y - 4.6}h2.6l-0.8 0.9l0.8 0.9h-2.6Z`} fill="#a62a1e" stroke={INK} strokeWidth={0.25} style={{ transformOrigin: `${x + 2.6}px ${y - 3.7}px` }} />
        </g>
      </g>
    </g>
  );
}

/** Smoke from a camp out past the Depot (§9.13): trouble on its way. */
function Omen({ state }: { state: GameState }) {
  const omen = omenOf(state);
  // A warband shows where it is, not as smoke by the Depot (§9.17).
  if (!omen || state.storyteller?.kind === 'warband') return null;
  const at = mapSmokeAt(DEPOT_SPOT, omen);
  return (
    <g className={`map-omen is-${omen}`} aria-label={omen === 'vultures' ? 'Black smoke near the Depot' : 'Smoke near the Depot'}>
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} className="map-omen-puff" cx={at.x} cy={at.y} rx={1.8} ry={1.3} style={{ animationDelay: `-${i * 0.9}s` }} />
      ))}
    </g>
  );
}

function Depot() {
  const { x, y } = DEPOT_SPOT;
  return (
    <g aria-label="The Depot">
      <rect x={x - 3} y={y - 3} width={6} height={6} fill="#efe6d2" stroke={INK} strokeWidth={0.6} />
      <path d={`M${x - 3} ${y - 3}L${x} ${y - 5.4}L${x + 3} ${y - 3}`} fill="none" stroke={INK} strokeWidth={0.6} strokeLinejoin="round" />
      <Label spot={DEPOT_SPOT} lines={['The Depot']} offset={5} bold />
    </g>
  );
}

function Node({ node: n, selected, onPick, dot, fresh, from }: { node: MapNode; selected: boolean; onPick: (id: string) => void; dot: boolean; fresh: boolean; from: number | undefined }) {
  const { x, y } = n.spot;
  // A place new to the map pops up once its road has drawn in (3.7.0).
  const pop = fresh ? { className: 'map-pop', style: { transformOrigin: `${x}px ${y}px` } } : {};
  const pick = (): void => onPick(n.id);
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick();
    }
  };

  if (!n.known) {
    return (
      <g className={`map-node unknown${fresh ? ' map-pop' : ''}`} style={pop.style} role="button" tabIndex={0} aria-label="An unexplored place" onClick={pick} onKeyDown={onKey}>
        <circle cx={x} cy={y} r={7} fill="transparent" />
        <circle cx={x} cy={y} r={2.8} fill="none" stroke={INK} strokeWidth={0.45} strokeDasharray="1 0.9" opacity={0.6} />
        <text x={x} y={y + 1.25} textAnchor="middle" fontSize={3.4} fontWeight={700} fill={INK} opacity={0.6}>
          ?
        </text>
        {selected && <circle cx={x} cy={y} r={5} fill="none" stroke="#a64d27" strokeWidth={0.7} />}
      </g>
    );
  }

  const r = 3.2;
  const ring = 5;
  const circumference = 2 * Math.PI * ring;
  return (
    <g
      className={`map-node${fresh ? ' map-pop' : ''}`}
      style={pop.style}
      role="button"
      tabIndex={0}
      aria-label={`${n.label.join(' ')}, danger ${n.danger}, ${n.market ? 'a market' : `explored ${n.explored}%`}${n.flooded ? ', the road there is flooded' : ''}${n.outpost ? `, the Depot has an outpost here${n.outpost === 'damaged' ? ' that needs mending' : ''}` : ''}${n.vultureCamp ? ', the Vultures have a camp here' : ''}${n.crewsOut ? `, a crew is there now` : ''}`}
      aria-pressed={selected}
      onClick={pick}
      onKeyDown={onKey}
    >
      <circle cx={x} cy={y} r={7.5} fill="transparent" />
      {selected && <circle cx={x} cy={y} r={ring + 1.6} fill="#a64d27" opacity={0.18} />}
      <circle cx={x} cy={y} r={ring} fill="none" stroke={INK} strokeWidth={0.35} opacity={0.25} />
      {n.explored > 0 && (
        <circle
          cx={x}
          cy={y}
          r={ring}
          fill="none"
          stroke={INK}
          strokeWidth={0.8}
          strokeDasharray={`${(n.explored / 100) * circumference} ${circumference}`}
          transform={`rotate(-90 ${x} ${y})`}
          // Explored further since the last look: the ring fills up from where it was (3.7.0).
          {...(from !== undefined ? { className: 'map-fill', style: { '--from': `${(from / 100) * circumference}`, '--c': `${circumference}` } as CSSProperties } : {})}
        />
      )}
      <circle cx={x} cy={y} r={r} fill={DANGER_FILL[n.danger - 1] ?? INK} stroke={INK} strokeWidth={0.55} />
      <text x={x} y={y + 1.2} textAnchor="middle" fontSize={3.2} fontWeight={700} fill="#efe6d2">
        {n.danger}
      </text>
      {n.flooded && <Flood x={x} y={y} />}
      {(n.happenings ?? []).map((kind, i) => (
        <HappeningMark key={kind} kind={kind} x={x + 5.2 + i * 5} y={y - 4.6} />
      ))}
      {n.outpost && <Flag x={x - 4.4} y={y - 2.4} damaged={n.outpost === 'damaged'} />}
      {n.vultureCamp && <Feather x={x + 4.6} y={y + 3.4} />}
      {n.crewsOut > 0 && (
        <g>
          <circle cx={x + 4.2} cy={y - 4.2} r={2.1} fill="#a64d27" stroke={INK} strokeWidth={0.4} />
          <text x={x + 4.2} y={y - 3.3} textAnchor="middle" fontSize={2.5} fontWeight={700} fill="#efe6d2">
            {n.crewsOut}
          </text>
        </g>
      )}
      {dot && <circle cx={x - 4} cy={y - 4} r={1.5} fill="#e8473a" stroke="#efe6d2" strokeWidth={0.5} />}
      <Label spot={n.spot} lines={n.label} offset={6.6} bold={selected} />
    </g>
  );
}

/** The guild's flag on a pole, planted where it has an outpost. A damaged outpost's flag hangs torn. */
function Flag({ x, y, damaged }: { x: number; y: number; damaged: boolean }) {
  const top = y - 5.4;
  const cloth = damaged ? `M${x} ${top}L${x + 3} ${top + 0.6}L${x + 1.9} ${top + 1.3}L${x + 2.6} ${top + 2.1}L${x} ${top + 2.2}Z` : `M${x} ${top}L${x + 3.4} ${top + 1.1}L${x} ${top + 2.2}Z`;
  return (
    <g aria-hidden="true">
      <path d={cloth} fill={damaged ? '#9aa79f' : '#a64d27'} stroke={INK} strokeWidth={0.35} strokeLinejoin="round" />
      <line x1={x} y1={y} x2={x} y2={top - 0.4} stroke={INK} strokeWidth={0.5} strokeLinecap="round" />
    </g>
  );
}

/** A black feather where the Vultures have a camp (§7.11). */
function Feather({ x, y }: { x: number; y: number }) {
  return (
    <g aria-hidden="true" transform={`rotate(-35 ${x} ${y})`}>
      <path d={`M${x} ${y - 3.2}C${x + 1.5} ${y - 1.8} ${x + 1.3} ${y + 1.2} ${x} ${y + 2}C${x - 1.3} ${y + 1.2} ${x - 1.5} ${y - 1.8} ${x} ${y - 3.2}Z`} fill={INK} stroke="#efe6d2" strokeWidth={0.3} />
      <line x1={x} y1={y - 2.4} x2={x} y2={y + 3.2} stroke="#efe6d2" strokeWidth={0.25} />
    </g>
  );
}

/** Text next to a marker, on the side the layout asks for. */
function Label({ spot, lines, offset, bold }: { spot: MapSpot; lines: string[]; offset: number; bold?: boolean }) {
  const { x, y, label } = spot;
  const pos: Record<LabelSide, { x: number; y: number; anchor: 'start' | 'middle' | 'end' }> = {
    below: { x, y: y + offset + 2.2, anchor: 'middle' },
    above: { x, y: y - offset - LINE_H * (lines.length - 1), anchor: 'middle' },
    left: { x: x - offset, y: y + 1.2 - (LINE_H * (lines.length - 1)) / 2, anchor: 'end' },
    right: { x: x + offset, y: y + 1.2 - (LINE_H * (lines.length - 1)) / 2, anchor: 'start' },
  };
  const p = pos[label];
  return (
    <text
      className="map-label"
      x={p.x}
      y={p.y}
      textAnchor={p.anchor}
      fontSize={3.2}
      fontWeight={bold ? 700 : 400}
      fill={INK}
      // A paper-coloured halo keeps names readable where a road runs under them.
      stroke={PAPER}
      strokeWidth={1.2}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {lines.map((line, i) => (
        <tspan key={i} x={p.x} dy={i === 0 ? 0 : LINE_H}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
