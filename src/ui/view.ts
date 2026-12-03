/**
 * Turns engine state into what the screens show: labels, groupings and the
 * small sentences around them. No React here, so it can be tested in Node.
 */
import {
  baseItemName,
  MOVES,
  NEEDS,
  RESOURCE_IDS,
  STAT_IDS,
  STAT_MAX,
  STRESS_HIGH,
  armorValue,
  carryCapacity,
  effectiveStat,
  getEnemyTypeName,
  getLocation,
  getOrigin,
  getTrait,
  itemDef,
  itemName,
  labelName,
  maxHp,
  partnerOf,
  practiceNeeded,
  pronounForms,
  qualityMod,
  relicStat,
  RELIC_STAT_BONUS,
  relationshipsOf,
  statName,
  stressGainMultiplier,
  visibleTraits,
  weaponDamage,
  type GameState,
  type ItemInstance,
  type RelationshipFlag,
  type RelationshipLabel,
  type ResourceId,
  type Slot,
  type StatId,
  type Survivor,
  type TraitInstance,
  type TraitKind,
} from '../engine/index.ts';

export const capitalize = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- status

export type StatusTone = 'ready' | 'away' | 'hurt' | 'strained' | 'dead';

export interface StatusView {
  label: string;
  tone: StatusTone;
}

/** The one line that says whether a survivor can go out. Pass today's day to date healing wounds. */
export function survivorStatus(s: Survivor, day?: number): StatusView {
  if (s.status === 'dead') return { label: s.diedDay ? `Died on day ${s.diedDay}` : 'Dead', tone: 'dead' };
  if (s.status === 'left') return { label: 'Left the Depot', tone: 'dead' };
  if (s.status === 'away') return { label: 'Out on a run', tone: 'away' };
  if (s.outpost) return { label: `At the outpost at ${getLocation(s.outpost).name}`, tone: 'away' };
  // Laid up first; tired from a run only keeps them off runs, so it says when they can go again.
  const blocking = s.traits.find((t) => getTrait(t.id).blocksRuns && !getTrait(t.id).onlyRuns);
  const tired = s.traits.find((t) => getTrait(t.id).onlyRuns);
  if (!blocking && tired) {
    const name = capitalize(getTrait(tired.id).name.toLowerCase());
    return { label: tired.expiresDay !== undefined ? `${name}, out again on day ${tired.expiresDay}` : name, tone: 'ready' };
  }
  if (blocking) {
    const name = capitalize(getTrait(blocking.id).name.toLowerCase());
    const heals = blocking.expiresDay !== undefined && (day === undefined || blocking.expiresDay > day);
    return { label: heals ? `${name}, heals on day ${blocking.expiresDay}` : name, tone: 'hurt' };
  }
  if (s.stress >= STRESS_HIGH) return { label: 'Close to breaking', tone: 'strained' };
  return { label: 'Ready', tone: 'ready' };
}

// ---------------------------------------------------------------- identity

/** 'Dex "Two-Shot" Arlo', or 'Dex Arlo' before a nickname is earned. */
export function nameWithNickname(s: Survivor): string {
  return s.nickname ? `${s.firstName} “${s.nickname}” ${s.lastName}` : `${s.firstName} ${s.lastName}`;
}

/** "Caravan Kid, 27" */
export function originLine(s: Survivor): string {
  return `${getOrigin(s.origin).name}, ${s.age}`;
}

const SEX_LABEL = { he: 'Male', she: 'Female' } as const;
/** "Male" or "Female". */
export function sexLabel(s: Survivor): string {
  return SEX_LABEL[s.pronouns];
}

/** "Together with Wren Gale." for someone whose partner is in the guild. */
export function partnerLine(state: GameState, s: Survivor): string | undefined {
  const p = partnerOf(state, s.id);
  return p ? `Together with ${p.firstName} ${p.lastName}.` : undefined;
}


/**
 * What a stat is for and how it grows, for the "i" on a sheet's Stats panel
 * (2.8.4, asked for by a playtester). Plain words, no numbers: the player
 * isn't shown how things are worked out behind the scenes (UI rule 6).
 */
export interface StatHelp {
  id: StatId;
  name: string;
  /** What it does. */
  what: string;
  /** How it grows. */
  grows: string;
}

export const STATS_INTRO =
  'Nobody spends points. People get better at what they actually do: each time a stat is put to the test, they practice it, and the bar under it fills toward the next point.';

const STAT_HELP: Record<StatId, Omit<StatHelp, 'id' | 'name'>> = {
  grit: {
    what: 'Toughness. More health, and a better chance of shrugging off wounds, radiation and a blow that would kill.',
    grows: 'Grows by coming through hazards, radiation and bad wounds on runs, and at the Training Yard.',
  },
  brawn: {
    what: 'Strength. Harder blows with blades, clubs and fists, more loot carried home, and doors forced and rubble lifted.',
    grows: 'Grows by fighting up close and forcing or lifting things on runs, and at the Training Yard.',
  },
  aim: {
    what: 'Shooting. Hits with guns and bows, and hunts that bring food home.',
    grows: 'Grows by shooting and hunting on runs, keeping watch on the Watchtower, and at the Training Yard.',
  },
  wits: {
    what: 'Know-how. Better finds when scavenging, traps and ambushes seen in time, people patched up, and good work in the Garden, Workshop, Infirmary and Radio Tower.',
    grows: 'Grows by scavenging, scouting and patching people up on runs, a post in the Garden, Workshop, Infirmary or Radio Tower, and at the Training Yard.',
  },
  nerve: {
    what: 'Steadiness. Less stress from what they go through, a steadier crew, and a better chance of staring down raiders or talking round the Vultures.',
    grows: 'Grows by facing trouble down on runs, a post at the Firepit, and at the Training Yard.',
  },
};

/** Every stat's help, in the sheet's order. */
export function statHelp(): StatHelp[] {
  return STAT_IDS.map((id) => ({ id, name: statName(id), ...STAT_HELP[id] }));
}

/** Days from joining to death (or to `day` for the living), counting both ends. */
export function daysSurvived(s: Survivor, day: number): number {
  return Math.max(1, (s.diedDay ?? s.leftDay ?? day) - s.joinedDay + 1);
}

// ---------------------------------------------------------------- stats

export interface StatRow {
  id: StatId;
  name: string;
  /** What checks use: base plus traits and gear. */
  value: number;
  base: number;
  /** value - base */
  mod: number;
  practice: number;
  /** Practice for the next point of the base stat; 0 when maxed. */
  needed: number;
  maxed: boolean;
}

export function statRows(s: Survivor): StatRow[] {
  return STAT_IDS.map((id) => {
    const base = s.stats[id];
    const value = effectiveStat(s, id);
    const maxed = base >= STAT_MAX;
    return {
      id,
      name: statName(id),
      value,
      base,
      mod: value - base,
      practice: maxed ? 0 : s.practice[id],
      needed: maxed ? 0 : practiceNeeded(base),
      maxed,
    };
  });
}

export interface DerivedView {
  maxHp: number;
  carry: number;
  /** Percent of incoming stress shrugged off (Nerve and traits). Negative means extra stress. */
  stressResist: number;
}

export function derived(s: Survivor): DerivedView {
  return {
    maxHp: maxHp(s),
    carry: carryCapacity(s),
    stressResist: Math.round((1 - stressGainMultiplier(s)) * 100),
  };
}

// ---------------------------------------------------------------- traits

export const TRAIT_KIND_ORDER: readonly TraitKind[] = ['condition', 'personality', 'earned', 'stress', 'scar'];
export const TRAIT_KIND_NAMES: Record<TraitKind, string> = {
  personality: 'Personality',
  earned: 'Earned',
  stress: 'Stress',
  scar: 'Scars',
  condition: 'Right now',
};

export interface TraitView {
  id: string;
  name: string;
  kind: TraitKind;
  description: string;
  /** How and when it was gained: "Day 12: Ten runs and still breathing." */
  gained: string;
  /** Conditions: when it wears off. */
  expires?: string;
}

export function traitName(t: TraitInstance): string {
  const name = getTrait(t.id).name;
  return t.target ? `${name} (${capitalize(getEnemyTypeName(t.target))})` : name;
}

export function traitView(t: TraitInstance): TraitView {
  const def = getTrait(t.id);
  const source = t.source ? `: ${capitalize(t.source)}.` : '';
  return {
    id: t.id,
    name: traitName(t),
    kind: def.kind,
    description: def.description,
    gained: `Day ${t.gainedDay}${source}`,
    ...(t.expiresDay !== undefined ? { expires: `Wears off on day ${t.expiresDay}.` } : {}),
  };
}

export interface TraitGroup {
  kind: TraitKind;
  name: string;
  traits: TraitView[];
}

/** Visible traits by kind, conditions first. Hidden traits never appear. */
export function traitGroups(s: Survivor): TraitGroup[] {
  const visible = visibleTraits(s).map(traitView);
  return TRAIT_KIND_ORDER.map((kind) => ({ kind, name: TRAIT_KIND_NAMES[kind], traits: visible.filter((t) => t.kind === kind) })).filter(
    (g) => g.traits.length > 0,
  );
}

export function hiddenTraitCount(s: Survivor): number {
  return s.traits.length - visibleTraits(s).length;
}

/** The few trait names that best sum someone up on a roster card: earned and scars first, then personality. */
export function headlineTraits(s: Survivor, max = 3): string[] {
  const rank: Record<TraitKind, number> = { earned: 0, scar: 1, stress: 2, personality: 3, condition: 9 };
  return visibleTraits(s)
    .filter((t) => getTrait(t.id).kind !== 'condition')
    .sort((a, b) => rank[getTrait(a.id).kind] - rank[getTrait(b.id).kind])
    .slice(0, max)
    .map(traitName);
}

// ---------------------------------------------------------------- relationships

export interface BondView {
  other: Survivor;
  score: number;
  label: RelationshipLabel;
  labelName: string;
  /** Sentences about special ties: "Owes Mara a life." */
  ties: string[];
  partners: boolean;
}

export function flagText(flag: RelationshipFlag, self: Survivor, other: Survivor): string | undefined {
  switch (flag.kind) {
    case 'owesLife':
      return flag.debtor === self.id
        ? `Owes ${other.firstName} a life.`
        : `${other.firstName} owes ${pronounForms(self.pronouns).them} a life.`;
    case 'mentor':
      return flag.mentor === self.id ? `Mentor to ${other.firstName}.` : `Learning from ${other.firstName}.`;
    case 'partners':
      return 'Partners.';
  }
}

/** Everyone else in the guild, a partner first, then by how close they are. */
export function bonds(state: GameState, s: Survivor): BondView[] {
  const partnersFirst = (r: { flags: readonly RelationshipFlag[] }): number => (r.flags.some((f) => f.kind === 'partners') ? 0 : 1);
  return [...relationshipsOf(state, s.id)].sort((x, y) => partnersFirst(x) - partnersFirst(y)).map((r) => ({
    other: r.other,
    score: r.score,
    label: r.label,
    labelName: labelName(r.label),
    // Partners show as a ring (3.6.0), so the word isn't needed.
    ties: r.flags.filter((f) => f.kind !== 'partners').map((f) => flagText(f, s, r.other)).filter((t): t is string => t !== undefined),
    partners: r.flags.some((f) => f.kind === 'partners'),
  }));
}

// ---------------------------------------------------------------- chronicle

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A life in numbers, skipping what never happened: ["12 runs", "7 kills", "downed twice"]. */
export function lifeSummary(s: Survivor): string[] {
  const c = s.counters;
  const out: string[] = [count(c.runs, 'run')];
  // Veteran counts runs past the easy places (1.7.1), so show them when they differ.
  if (c.hardRuns && c.hardRuns < c.runs) out.push(`${c.hardRuns} past the easy places`);
  if (c.combats) out.push(count(c.combats, 'fight'));
  if (c.kills) out.push(count(c.kills, 'kill'));
  if (c.timesDowned) out.push(c.timesDowned === 1 ? 'downed once' : c.timesDowned === 2 ? 'downed twice' : `downed ${c.timesDowned} times`);
  if (c.nearDeaths) out.push(c.nearDeaths === 1 ? 'one brush with death' : `${c.nearDeaths} brushes with death`);
  if (c.alliesSaved) out.push(`${count(c.alliesSaved, 'ally', 'allies')} saved`);
  if (c.alliesLost) out.push(`${count(c.alliesLost, 'friend')} lost`);
  if (c.scavenges) out.push(count(c.scavenges, 'good find'));
  return out;
}

export interface ChronicleDay {
  day: number;
  entries: string[];
}

/** Chronicle entries grouped by day, oldest first, so it reads as a life story. */
export function chronicleByDay(s: Survivor): ChronicleDay[] {
  const out: ChronicleDay[] = [];
  for (const e of s.chronicle) {
    const last = out[out.length - 1];
    if (last && last.day === e.day) last.entries.push(e.text);
    else out.push({ day: e.day, entries: [e.text] });
  }
  return out;
}

// ---------------------------------------------------------------- gear

export const SLOT_NAMES: Record<Slot, string> = { weapon: 'Weapon', armor: 'Armor', head: 'Head', tool: 'Tool', trinket: 'Trinket' };

/** The numbers that matter for an item, in a few words: "5 damage, uses ammo". */
export function itemStats(item: ItemInstance): string {
  const def = itemDef(item);
  const parts: string[] = [];
  if (def.slot === 'weapon') {
    parts.push(`${weaponDamage(item)} damage`);
    parts.push(def.weaponType === 'ranged' ? 'ranged' : 'melee');
    const toHit = (def.toHit ?? 0) + qualityMod(item);
    if (toHit !== 0) parts.push(`${toHit > 0 ? '+' : ''}${toHit} to hit`);
    if (def.usesAmmo) parts.push('uses ammo');
    if (item.kills) parts.push(`${item.kills} ${item.kills === 1 ? 'kill' : 'kills'}`);
  } else if (def.armor !== undefined) {
    parts.push(`armor ${armorValue(item)}`);
  }
  for (const [stat, n] of Object.entries(def.statMods ?? {}) as [StatId, number][]) if (n) parts.push(`${n > 0 ? '+' : ''}${n} ${statName(stat)}`);
  // What headwear does, in a word or two (3.31.0): each does something different.
  // What headwear and the specials do, in a word or two (3.31.0, 3.32.0): each does something different.
  if (def.slot === 'head' || def.special) {
    const h = def.hooks ?? {};
    if (h.radMult !== undefined) parts.push(h.radMult <= 0.5 ? 'half the rads' : 'fewer rads');
    if (h.warm) parts.push('warm on winter roads');
    if (h.scavengeBonus) parts.push(`+${h.scavengeBonus} scavenging`);
    if (h.stashBonus) parts.push('finds stashes');
    if (def.special) {
      if (h.ambushBonus) parts.push('sees ambushes coming');
      if (h.stressRelief || h.crewStressRelief) parts.push(h.crewStressRelief ? 'calms the crew' : 'calming');
      if (h.rerollFails) parts.push('second chances');
      if (h.silent) parts.push('silent');
      for (const k of [...(h.needCover ?? []), ...(h.needHelp ?? [])]) parts.push(`${NEEDS[k].name.toLowerCase()}: helps`);
      for (const m of h.moves ?? []) parts.push(MOVES[m].name);
    }
  }
  const perk = relicStat(item);
  if (perk) parts.push(`+${RELIC_STAT_BONUS} ${statName(perk)}`);
  return parts.join(', ');
}

export interface ItemView {
  uid: string;
  /** What it is and how good, for its icon (3.3.0). */
  defId: string;
  quality: ItemInstance['quality'];
  name: string;
  /** What a named weapon is: "Solid Machete". */
  kind?: string;
  stats: string;
  description: string;
  cherished: boolean;
  /** A named weapon's story: "Day 14: Named after its tenth kill, ..." */
  story: string[];
}

export function itemView(item: ItemInstance): ItemView {
  return {
    uid: item.uid,
    defId: item.defId,
    quality: item.quality,
    name: itemName(item),
    ...(item.name ? { kind: baseItemName(item) } : {}),
    stats: itemStats(item),
    description: itemDef(item).description,
    cherished: item.cherishedBy !== undefined,
    story: (item.history ?? []).map((l) => `Day ${l.day}: ${l.text}`),
  };
}

/** Stash items that fit a slot, best quality first. */
export function stashFor(state: GameState, slot: Slot): ItemInstance[] {
  return state.stash.filter((i) => itemDef(i).slot === slot).sort((a, b) => qualityMod(b) - qualityMod(a) || itemName(a).localeCompare(itemName(b)));
}

// ---------------------------------------------------------------- resources

export const RESOURCE_NAMES: Record<ResourceId, string> = { scrap: 'Scrap', rations: 'Rations', meds: 'Meds', ammo: 'Ammo', tech: 'Tech', gas: 'Gas' };

export function resourceList(state: GameState): { id: ResourceId; name: string; amount: number }[] {
  return RESOURCE_IDS.map((id) => ({ id, name: RESOURCE_NAMES[id], amount: state.resources[id] }));
}

// ---------------------------------------------------------------- roster

/** Living survivors: ready first, then hurt, then out on runs, then at outposts; by name within each. */
export function rosterOrder(state: GameState): Survivor[] {
  const rank: Record<StatusTone, number> = { ready: 0, strained: 1, hurt: 2, away: 3, dead: 4 };
  const of = (s: Survivor): number => rank[survivorStatus(s).tone] + (s.outpost ? 0.5 : 0);
  return [...state.survivors].sort((a, b) => of(a) - of(b) || a.firstName.localeCompare(b.firstName));
}

/** The Memorial Wall, most recent loss first. */
export function memorialOrder(state: GameState): Survivor[] {
  return [...state.memorial].sort((a, b) => (b.diedDay ?? 0) - (a.diedDay ?? 0));
}

export function findAnySurvivor(state: GameState, id: string): Survivor | undefined {
  return [...state.survivors, ...state.children, ...state.memorial, ...state.departed].find((s) => s.id === id);
}
