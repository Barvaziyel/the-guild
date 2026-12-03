import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dayStart, pairKey, type GameState, type Want, type WantKind } from '../engine/index.ts';
import { T0, openGame, testSurvivor } from '../engine/test-utils.ts';
import { baselineSeen, dots, newWants, seeWants, seeWantsOf } from './attention-view.ts';
import { wantFor, wantRows } from './wants-view.ts';

const want = (state: GameState, who: string, kind: WantKind, target: string, extra: Partial<Want> = {}): Want => {
  const w: Want = { id: `w-${kind}-${who}`, who, kind, target, day: 1, until: 8, ...extra };
  state.wants = [...(state.wants ?? []), w];
  return w;
};

describe('what people want, on screen (3.19.0)', () => {
  test('each reads after a name, soonest to lapse first, with somewhere to see to it', () => {
    const state = openGame('wants-view');
    const [a, b, c] = state.survivors;
    const dead = testSurvivor('gone', { firstName: 'Rosa', status: 'dead' });
    state.memorial.push(dead);
    state.relationships[pairKey(a!.id, 'gone')] = { a: a!.id < 'gone' ? a!.id : 'gone', b: a!.id < 'gone' ? 'gone' : a!.id, score: 60, flags: [] };
    want(state, a!.id, 'place', 'maple_street', { why: 'lost', dead: 'gone', until: 9 });
    want(state, b!.id, 'rest', '', { until: 5 });
    want(state, c!.id, 'apart', a!.id, { until: 7 });
    const now = dayStart(state, 2);
    const rows = wantRows(state, now);
    assert.deepEqual(
      rows.map((r) => r.who),
      [b!.id, c!.id, a!.id],
    );
    assert.equal(rows[2]!.text, 'wants to go back to Maple Street, where Rosa died.');
    assert.deepEqual(rows[2]!.go?.to, { screen: 'plan', locationId: 'maple_street' });
    assert.equal(rows[0]!.text, 'wants a day off at home, with no post.');
    assert.deepEqual(rows[0]!.go?.to, { screen: 'survivor', id: b!.id, tab: 'stats' });
    assert.equal(rows[1]!.text, `doesn’t want to go out with ${a!.firstName} again.`);
    assert.equal(rows[1]!.go, undefined);
    for (const r of rows) assert.match(r.until, /^until /);
    // On the sheet it starts the line.
    assert.equal(wantFor(state, b!.id, now)?.text, 'Wants a day off at home, with no post.');
    assert.equal(wantFor(state, 'nobody', now), undefined);
    // On the sheet (3.34.2): a sentence of its own, what seeing to it and letting it lapse do, and no button to the sheet it's on.
    const sheet = wantFor(state, b!.id, now)!;
    assert.match(sheet.until, /^Until .+\.$/);
    assert.doesNotMatch(sheet.until, /until in /i, 'a moment after "until", not "in 2 days"');
    assert.deepEqual(sheet.chips.map((c) => c.tone), ['good', 'bad']);
    assert.equal(sheet.go, undefined, 'a day off is seen to from their own sheet');
    assert.equal(wantFor(state, a!.id, now)?.go?.to.screen, 'plan');
  });

  test('a post is named as it stands, and a want of someone gone isn’t shown', () => {
    const state = openGame('wants-post');
    const [a, b] = state.survivors;
    state.buildings.firepit = 2;
    want(state, a!.id, 'post', 'firepit');
    want(state, 'gone', 'rest', '');
    assert.deepEqual(
      wantRows(state, T0).map((r) => r.text),
      ['wants to work the Bar.'],
    );
    assert.ok(b);
  });

  test('a new want is a dot on the Now tab and on whoever wants it, until the tab is seen', () => {
    const state = openGame('wants-dot');
    let seen = baselineSeen(state);
    const a = state.survivors[0]!;
    const before = dots(state, T0, seen);
    want(state, a.id, 'rest', '');
    assert.deepEqual(newWants(state, seen), [a.id]);
    let d = dots(state, T0, seen);
    assert.equal(d.depot.now, true);
    assert.equal(d.survivors[a.id], true);
    seen = seeWants(state, seen);
    assert.deepEqual(newWants(state, seen), []);
    d = dots(state, T0, seen);
    assert.equal(d.survivors[a.id], before.survivors[a.id], 'their dot is back to what it was');
    assert.equal(d.depot.now, before.depot.now);
    assert.equal(seeWants(state, seen), seen, 'nothing to mark twice');
    // Marks from before 3.19.0 have no record: nothing lights up until the tab is opened.
    const old = { ...seen };
    delete old.wants;
    assert.deepEqual(newWants(state, old), []);
  });

  test("opening someone's sheet reads their want, and only theirs (3.34.2)", () => {
    const state = openGame('wants-sheet');
    let seen = baselineSeen(state);
    const [a, b] = state.survivors;
    const before = dots(state, T0, seen);
    want(state, a!.id, 'rest', '');
    want(state, b!.id, 'rest', '');
    seen = seeWantsOf(state, seen, a!.id);
    assert.deepEqual(newWants(state, seen), [b!.id]);
    assert.equal(dots(state, T0, seen).survivors[a!.id], before.survivors[a!.id], 'their dot is back to what it was');
    assert.equal(dots(state, T0, seen).depot.now, true, 'the Now tab still has the other');
    assert.equal(seeWantsOf(state, seen, a!.id), seen, 'nothing to mark twice');
  });
});
