import { describe, expect, it } from 'vitest';
import {
  HEADLINE_MOTIONS, MARKER_BOX, ROTATE_HOLD_MS, SHORT_WORD, fadeDelay, headlineFor, headlineItemsOf, headlineMotionOf, markedTail,
  markerPath, seedOf, splitWords,
} from '../../../components/Layout/heroes/headline';

/** LT-758 (round 2): how the hero's title moves, the rules and the maths (heroes/headline.ts). */

describe('the stored value', () => {
  it('is one of the four, anything else the plain title', () => {
    expect(HEADLINE_MOTIONS).toEqual(['none', 'rotate', 'highlight', 'wordfade']);
    for (const m of HEADLINE_MOTIONS) expect(headlineMotionOf(m)).toBe(m);
    for (const bad of [undefined, null, '', 'sparkle', 'ROTATE', 3, {}]) expect(headlineMotionOf(bad)).toBe('none');
  });
});

describe('which hero draws which', () => {
  it('every hero draws the three, but the pendulum none and the fan only the rotating line', () => {
    const heroes = ['image-right', 'centered', 'split', 'text-first', 'poster-split', 'poster-statement', 'fullbleed', 'parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'floating'];
    for (const hero of heroes) {
      for (const m of ['rotate', 'highlight', 'wordfade'] as const) expect({ hero, m, drawn: headlineFor(hero, m, 3) }).toEqual({ hero, m, drawn: m });
    }
    for (const m of ['rotate', 'highlight', 'wordfade'] as const) expect(headlineFor('pendulum', m, 5)).toBe('none');
    expect(headlineFor('fan', 'rotate', 3)).toBe('rotate');
    expect(headlineFor('fan', 'highlight', 3)).toBe('none');
    expect(headlineFor('fan', 'wordfade', 3)).toBe('none');
    expect(headlineFor('centered', 'none', 9)).toBe('none');
  });

  it('a rotating line needs two items or more; the others need none', () => {
    expect(headlineFor('centered', 'rotate', 1)).toBe('none');
    expect(headlineFor('centered', 'rotate', 0)).toBe('none');
    expect(headlineFor('centered', 'rotate', 2)).toBe('rotate');
    expect(headlineFor('centered', 'highlight', 0)).toBe('highlight');
    expect(headlineFor('centered', 'wordfade', 0)).toBe('wordfade');
  });
});

describe('words', () => {
  it('split at spaces, never inside a word: Hebrew, Arabic (its letters stay joined) and Latin', () => {
    expect(splitWords('  קרמיקה   בעבודת יד ')).toEqual(['קרמיקה', 'בעבודת', 'יד']);
    // An Arabic word is one piece: no letter is split off (the joining forms stay whole).
    const arabic = 'خزف مصنوع يدويا';
    expect(splitWords(arabic)).toEqual(['خزف', 'مصنوع', 'يدويا']);
    expect(splitWords(arabic).join(' ')).toBe(arabic);
    expect(splitWords('Handmade\nceramics,\tfor you!')).toEqual(['Handmade', 'ceramics,', 'for', 'you!']);
    expect(splitWords('')).toEqual([]);
    expect(splitWords(undefined)).toEqual([]);
    expect(splitWords('   ')).toEqual([]);
  });
});

describe('the marker goes under the last word', () => {
  it('or the last two when the last is short (three letters or fewer, punctuation aside)', () => {
    expect(SHORT_WORD).toBe(3);
    expect(markedTail('קרמיקה בעבודת יד')).toEqual(['קרמיקה', 'בעבודת יד']);
    expect(markedTail('Handmade ceramics')).toEqual(['Handmade', 'ceramics']);
    expect(markedTail('Studio Ora.')).toEqual(['', 'Studio Ora.']);
    expect(markedTail('The best pizza in town')).toEqual(['The best pizza in', 'town']);
    expect(markedTail('מספרת דני')).toEqual(['', 'מספרת דני']);
    expect(markedTail('خزف مصنوع يدويا')).toEqual(['خزف مصنوع', 'يدويا']);
    // Gershayim and quotes are not letters: "ד״ר" is short.
    expect(markedTail('מרפאת ד״ר')).toEqual(['', 'מרפאת ד״ר']);
  });

  it('a single word is all of it; nothing, nothing', () => {
    expect(markedTail('Ceramics')).toEqual(['', 'Ceramics']);
    expect(markedTail('יד')).toEqual(['', 'יד']);
    expect(markedTail('')).toEqual(['', '']);
    expect(markedTail(undefined)).toEqual(['', '']);
  });
});

describe('the marker\'s stroke', () => {
  const xs = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

  it('runs from the reading start: left to right, and right to left in Hebrew and Arabic (mirrored)', () => {
    const ltr = markerPath(false, 0.3);
    const rtl = markerPath(true, 0.3);
    const a = xs(ltr.d);
    const b = xs(rtl.d);
    expect(ltr.d.startsWith('M3 ')).toBe(true);
    expect(rtl.d.startsWith('M97 ')).toBe(true);
    expect(a[a.length - 1][0]).toBe(97);
    expect(b[b.length - 1][0]).toBe(3);
    // The same stroke, mirrored: every point's x, its height the same.
    expect(b.length).toBe(a.length);
    a.forEach(([x, y], i) => {
      expect(b[i][0]).toBeCloseTo(MARKER_BOX.w - x, 1);
      expect(b[i][1]).toBeCloseTo(y, 5);
    });
  });

  it('wobbles a little and rises a little, inside its box, its own way per title', () => {
    for (const seed of [0, 0.25, 0.5, 0.99, seedOf('Handmade ceramics'), seedOf('בעבודת יד')]) {
      const { d, length } = markerPath(false, seed);
      const pts = xs(d);
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(MARKER_BOX.w);
        expect(y).toBeGreaterThan(4);
        expect(y).toBeLessThan(16);
      }
      const ys = pts.map(([, y]) => y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1);
      // About as long as the box is wide: a dash of that length draws all of it.
      expect(length).toBeGreaterThan(94);
      expect(length).toBeLessThan(105);
    }
    expect(markerPath(false, 0.1).d).not.toBe(markerPath(false, 0.6).d);
    expect(markerPath(false, seedOf('abc')).d).toBe(markerPath(false, seedOf('abc')).d);
    expect(seedOf('abc')).toBeGreaterThanOrEqual(0);
    expect(seedOf('abc')).toBeLessThan(1);
  });
});

describe('the words\' entrance', () => {
  it('in reading order, a short pause first, the whole headline under two seconds', () => {
    expect(fadeDelay(0, 5)).toBe(0.2);
    const six = Array.from({ length: 6 }, (_, i) => fadeDelay(i, 6));
    for (let i = 1; i < six.length; i++) expect(six[i]).toBeGreaterThan(six[i - 1]);
    // Few words: 0.12 s apart; many: down to 0.06 s; the last always starts within about 1.5 s.
    expect(fadeDelay(1, 3) - fadeDelay(0, 3)).toBeCloseTo(0.12, 5);
    expect(fadeDelay(1, 40) - fadeDelay(0, 40)).toBeCloseTo(0.06, 5);
    for (const total of [1, 4, 9, 14, 18]) expect(fadeDelay(total - 1, total)).toBeLessThanOrEqual(1.5);
  });
});

describe('the rotating line\'s items', () => {
  const site = (services: (string | undefined)[], products: string[], highlights: string[]) => ({
    appointmentTypes: services.map((name) => ({ name })),
    products: { total: products.length, pages: false, items: products.map((name) => ({ name })) },
    components: { about: { features: highlights.map((title) => ({ title })) } },
  }) as unknown as Parameters<typeof headlineItemsOf>[0];

  it('are the services, else the products, else the highlights, each once (the curtain marquee\'s order), the first with two or more', () => {
    expect(headlineItemsOf(site(['Cut', ' Cut ', 'Beard'], ['Mug'], ['Fast']))).toEqual(['Cut', 'Beard']);
    expect(headlineItemsOf(site([undefined, ' '], ['Mug', 'Bowl'], ['Fast']))).toEqual(['Mug', 'Bowl']);
    expect(headlineItemsOf(site([], [], ['Fast', 'Warm', '']))).toEqual(['Fast', 'Warm']);
    // One service (or the same one twice) turns nothing: the products, else the highlights.
    expect(headlineItemsOf(site(['Cut'], ['Mug', 'Bowl'], ['Fast', 'Warm']))).toEqual(['Mug', 'Bowl']);
    expect(headlineItemsOf(site(['Cut', ' Cut'], ['Mug'], ['Fast', 'Warm']))).toEqual(['Fast', 'Warm']);
    expect(headlineItemsOf(site(Array.from({ length: 20 }, (_, i) => `s${i}`), [], []))).toHaveLength(12);
    expect(headlineItemsOf(site([], [], []))).toEqual([]);
    expect(headlineItemsOf(null)).toEqual([]);
    // No list with two: nothing to rotate (the hero then draws the plain title).
    expect(headlineFor('centered', 'rotate', headlineItemsOf(site(['Cut'], ['Mug'], ['Fast'])).length)).toBe('none');
  });

  it('turn every few seconds', () => {
    expect(ROTATE_HOLD_MS).toBeGreaterThanOrEqual(2000);
    expect(ROTATE_HOLD_MS).toBeLessThanOrEqual(3500);
  });
});
