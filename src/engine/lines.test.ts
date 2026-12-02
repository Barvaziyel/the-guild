import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BOND_LINES, FIGHT_LINES, FIGHT_TRAIT_LINES, LINE_MAX_WORDS, MOOD_LINES, PLACE_WANT_LINES, POST_LINES, TRAIT_LINES, WANT_LINES } from './content/lines.ts';
import { TRAITS } from './content/index.ts';
import { fightLine, wantValues, withArticle, yardLine } from './lines.ts';
import { Rng } from './rng.ts';
import { openGame } from './test-utils.ts';

const ALL: [string, readonly string[]][] = [
  ...Object.entries(TRAIT_LINES),
  ...Object.entries(MOOD_LINES),
  ...Object.entries(BOND_LINES),
  ...Object.entries(POST_LINES),
  ...Object.entries(WANT_LINES),
  ...Object.entries(PLACE_WANT_LINES),
  ...Object.entries(FIGHT_LINES),
  ...Object.entries(FIGHT_TRAIT_LINES).flatMap(([id, m]) => Object.entries(m).map(([k, v]) => [`${id}.${k}`, v ?? []] as [string, readonly string[]])),
];

describe('what people say (3.19.0)', () => {
  test('a place is "the Rail Yard" in a want, and no line starts with one', () => {
    const state = openGame('the-place');
    assert.equal(wantValues(state, { id: 'w', who: 's1', kind: 'place', target: 'rail_yard', why: 'see', day: 1, until: 9 }).place, 'the Rail Yard');
    for (const [key, lines] of ALL) for (const line of lines) assert.doesNotMatch(line, /^\{(place|nemesis|thing|athing)\}/, `${key}: "${line}"`);
  });

  test('a trinket takes the article it should', () => {
    assert.deepEqual(['lucky coin', 'old photo', 'dog tags', 'music box', 'rabbit’s foot'].map(withArticle), ['a lucky coin', 'an old photo', 'dog tags', 'a music box', 'a rabbit’s foot']);
  });

  test('every personality, earned and stress trait has lines of its own', () => {
    for (const t of TRAITS) {
      if (t.kind === 'personality' || t.kind === 'earned' || t.kind === 'stress') assert.ok((TRAIT_LINES[t.id]?.length ?? 0) >= 2, `${t.id} has lines`);
    }
  });

  test(`every line is ${LINE_MAX_WORDS} words at most, ends like speech, and uses only the placeholders it may`, () => {
    const may: Record<string, string[]> = { grieving: ['dead'], place: ['place'], lost: ['place', 'dead'], see: ['place'], trinket: ['thing', 'athing'], nemesis: ['nemesis'], post: ['building'], apart: ['b'] };
    for (const [key, lines] of ALL) {
      for (const line of lines) {
        assert.ok(line.split(/\s+/).length <= LINE_MAX_WORDS, `${key}: "${line}" is too long`);
        assert.match(line, /[.!?…]$/, `${key}: "${line}"`);
        for (const [, name] of line.matchAll(/\{(\w+)\}/g)) {
          const ok = (may[key.split('.').at(-1)!] ?? []).includes(name!) || (name === 'b' && /^(partner|bonded|rival|feud|down|save|avenge|brave\.down|calm\.down|cowardly\.down)$/.test(key));
          assert.ok(ok, `${key}: {${name}} in "${line}"`);
        }
      }
    }
  });

  test('in the yard: everyone has something to say, a want comes up often, and nothing is left unfilled', () => {
    const state = openGame('lines');
    for (const s of state.survivors) {
      for (let i = 0; i < 40; i++) {
        const line = yardLine(state, s, new Rng(`y${i}`));
        assert.ok(line, `${s.firstName} says something`);
        assert.doesNotMatch(line, /\{/);
      }
    }
    const s = state.survivors[0]!;
    state.wants = [{ id: 'w1', who: s.id, kind: 'rest', target: s.id, day: 2, until: 14 }];
    const said = Array.from({ length: 60 }, (_, i) => yardLine(state, s, new Rng(`w${i}`)));
    assert.ok(said.filter((l) => WANT_LINES.rest.includes(l!)).length > 15, 'the want comes up');
  });

  test('in a fight: who it’s about filled in, and now and then their own words', () => {
    const state = openGame('fight-lines');
    const s = state.survivors[0]!;
    s.traits = [{ id: 'hothead', gainedDay: 1 }];
    const kills = Array.from({ length: 80 }, (_, i) => fightLine(s, 'kill', new Rng(`k${i}`)));
    assert.ok(kills.some((l) => FIGHT_TRAIT_LINES.hothead!.kill!.includes(l)) && kills.some((l) => FIGHT_LINES.kill.includes(l as never)));
    assert.match(fightLine(s, 'save', new Rng('s'), 'Rosa'), /Rosa/);
  });
});
