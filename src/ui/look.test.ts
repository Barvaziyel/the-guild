import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { lookClasses, rootFontSize, startLighter, textSizeChoices } from './look.ts';
import { memoryStore } from './persist.ts';
import { createPrefsStore } from './prefs.ts';

/** The colours at the top of styles.css. */
function palette(): Record<string, string> {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
  return Object.fromEntries([...root.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
}

/** WCAG's contrast ratio between two colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('how it looks on the phone (3.28.0)', () => {
  test('text sizes grow everything set in rem; normal is the phone’s own', () => {
    assert.equal(rootFontSize('normal'), '100%');
    assert.equal(rootFontSize('large'), '112.5%');
    assert.equal(rootFontSize('largest'), '125%');
    assert.deepEqual(
      textSizeChoices().map((c) => [c.id, c.name, c.description]),
      [
        ['normal', 'Normal', '100%'],
        ['large', 'Larger', '113%'],
        ['largest', 'Largest', '125%'],
      ],
    );
  });

  test('lighter graphics are a class on the root; both are off by default and kept on the phone', () => {
    assert.deepEqual(lookClasses({ lighter: true }), ['is-lighter']);
    assert.deepEqual(lookClasses({ lighter: false }), []);
    const kv = memoryStore();
    const prefs = createPrefsStore(kv);
    assert.equal(prefs.get().textSize, 'normal');
    assert.equal(prefs.get().lighter, false);
    prefs.set({ textSize: 'largest', lighter: true });
    assert.equal(createPrefsStore(kv).get().textSize, 'largest');
    assert.equal(createPrefsStore(kv).get().lighter, true);
  });

  test('an old phone starts on lighter graphics, unless it already chose', () => {
    assert.equal(startLighter(null, 2), true);
    assert.equal(startLighter(null, 1), true);
    assert.equal(startLighter(null, 4), false);
    assert.equal(startLighter(null, undefined), false, 'unknown: no');
    assert.equal(startLighter('{"sound":true}', 2), true, 'never chose');
    assert.equal(startLighter('{"lighter":false}', 2), false, 'chose');
  });

  test('text is readable: every text colour on the surfaces it sits on, and on the buttons and paper', () => {
    const c = palette();
    // Text on the steel surfaces: 4.5 (WCAG AA for normal text).
    for (const fg of ['bone', 'bone-2', 'bone-3', 'rust-hi', 'sage', 'ochre', 'blood-hi', 'teal']) {
      for (const bg of ['steel', 'steel-2']) assert.ok(contrast(c[fg]!, c[bg]!) >= 4.5, `${fg} on ${bg}: ${contrast(c[fg]!, c[bg]!).toFixed(2)}`);
      // On the lightest surface (tags, chips): 3, as large or bold text.
      assert.ok(contrast(c[fg]!, c['steel-3']!) >= 3, `${fg} on steel-3`);
    }
    // Buttons: bone on rust and on blood. The journal's paper: ink, its pencil and rust.
    for (const [fg, bg] of [['bone', 'rust'], ['bone', 'blood'], ['ink', 'paper'], ['ink-2', 'paper'], ['rust', 'paper']] as const) {
      assert.ok(contrast(c[fg]!, c[bg]!) >= 4.5, `${fg} on ${bg}: ${contrast(c[fg]!, c[bg]!).toFixed(2)}`);
    }
    // The red dot is a mark, not text: 3 against the screen.
    assert.ok(contrast(c.dot!, c.steel!) >= 3);
  });

  test('safe areas come from the app’s own insets, never env() alone (3.28.1)', () => {
    // Android's WebView reports env(safe-area-inset-*) as 0; Capacitor injects --safe-area-inset-*, read through --sa-*.
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    const raw = css.split('\n').filter((l) => l.includes('env(safe-area-inset') && !/^\s*--sa-/.test(l));
    assert.deepEqual(raw, []);
  });

  test('lighter graphics still what loops and hide the weather, and the yard stills off screen', () => {
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    assert.match(css, /\.is-lighter \.yard \*,[\s\S]*?\.yard-scene\.is-away \* \{\s*animation-play-state: paused !important;/);
    assert.match(css, /\.is-lighter \.yard-weather,[\s\S]*?display: none;/);
  });
});
