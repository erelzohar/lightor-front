import { describe, expect, it } from 'vitest';
import {
  DEPTH, GAP, GUESS, MIN_SLOT, PAD, driftOf, easeToward, isWide, maxPictures, placeFloating, pointerOffset, shiftOf,
  type Rect, type Slot,
} from '../../../components/Layout/heroes/floating';
import { FLOATING_MAX, fanPictures } from '../../../components/Layout/heroes/fan';

/** LT-758 'floating' (Fancy Components' parallax floating, rebuilt): where the pictures go and how they move. */

const overlaps = (s: Slot, r: Rect, by = 0) => s.x < r.x1 + by && s.x + s.w > r.x0 - by && s.y < r.y1 + by && s.y + s.h > r.y0 - by;
const inside = (s: Slot, w: number, h: number) => s.x >= 0 && s.y >= 0 && s.x + s.w <= w && s.y + s.h <= h;

// A desktop: the words in a 640px column; a phone: the words full width between two bands.
const DESKTOP = { box: { w: 1280, h: 800 }, words: { x0: 320, y0: 250, x1: 960, y1: 600 }, top: 80 };
const PHONE = { box: { w: 390, h: 980 }, words: { x0: 0, y0: 330, x1: 390, y1: 720 }, top: 72 };
const TABLET = { box: { w: 820, h: 1180 }, words: { x0: 122, y0: 420, x1: 698, y1: 800 }, top: 80 };

describe('where the floating pictures go', () => {
  it.each([
    ['desktop', DESKTOP, 7],
    ['phone', PHONE, 4],
    ['tablet', TABLET, 6],
  ] as const)('on a %s none comes within the gap of the words, under the bar or off the hero', (_, at, n) => {
    for (const rtl of [false, true]) {
      const slots = placeFloating(n, at.box, at.words, at.top, rtl);
      expect(slots.length).toBe(n);
      for (const s of slots) {
        expect(overlaps(s, at.words, GAP - 1)).toBe(false);
        expect(s.y).toBeGreaterThanOrEqual(at.top + PAD - 0.01);
        expect(inside(s, at.box.w, at.box.h)).toBe(true);
        expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(MIN_SLOT);
      }
    }
  });

  it('never lays two pictures on top of each other', () => {
    for (const at of [DESKTOP, PHONE, TABLET]) {
      const slots = placeFloating(8, at.box, at.words, at.top);
      for (let i = 0; i < slots.length; i++) {
        for (let j = i + 1; j < slots.length; j++) {
          const r: Rect = { x0: slots[j].x, y0: slots[j].y, x1: slots[j].x + slots[j].w, y1: slots[j].y + slots[j].h };
          expect({ i, j, overlap: overlaps(slots[i], r) }).toEqual({ i, j, overlap: false });
        }
      }
    }
  });

  it('a wide screen puts them beside the words, a phone above and below them', () => {
    expect(isWide(DESKTOP.box, DESKTOP.words)).toBe(true);
    expect(isWide(PHONE.box, PHONE.words)).toBe(false);
    const side = placeFloating(6, DESKTOP.box, DESKTOP.words, DESKTOP.top);
    for (const s of side) expect(s.x + s.w <= DESKTOP.words.x0 - GAP || s.x >= DESKTOP.words.x1 + GAP).toBe(true);
    const bands = placeFloating(4, PHONE.box, PHONE.words, PHONE.top);
    expect(bands.filter((s) => s.y + s.h <= PHONE.words.y0)).toHaveLength(2);
    expect(bands.filter((s) => s.y >= PHONE.words.y1)).toHaveLength(2);
  });

  it('three pictures already show the three depths and stand on both sides of the words', () => {
    const three = placeFloating(3, DESKTOP.box, DESKTOP.words, DESKTOP.top);
    expect(three.map((s) => s.depth).sort()).toEqual([0, 1, 2]);
    const cx = (DESKTOP.words.x0 + DESKTOP.words.x1) / 2;
    expect(three.some((s) => s.x + s.w / 2 < cx)).toBe(true);
    expect(three.some((s) => s.x + s.w / 2 > cx)).toBe(true);
    // The nearer, the larger its share of its place.
    expect(DEPTH.size[0]).toBeGreaterThan(DEPTH.size[1]);
    expect(DEPTH.size[1]).toBeGreaterThan(DEPTH.size[2]);
  });

  it('is the mirror image on a right-to-left page', () => {
    const ltr = placeFloating(5, DESKTOP.box, DESKTOP.words, DESKTOP.top, false);
    const rtl = placeFloating(5, DESKTOP.box, DESKTOP.words, DESKTOP.top, true);
    ltr.forEach((s, i) => {
      expect(rtl[i].x).toBeCloseTo(DESKTOP.box.w - s.x - s.w, 6);
      expect(rtl[i].y).toBe(s.y);
      expect(rtl[i].depth).toBe(s.depth);
      expect(rtl[i].out[0]).toBeCloseTo(-s.out[0], 6);
    });
  });

  it('leaves out what has no room: short bands, a hero not laid out, none asked', () => {
    // Words almost the whole height of a phone: no band holds a picture.
    expect(placeFloating(4, { w: 390, h: 700 }, { x0: 0, y0: 120, x1: 390, y1: 650 }, 72)).toEqual([]);
    expect(placeFloating(4, { w: 0, h: 0 }, PHONE.words, 72)).toEqual([]);
    expect(placeFloating(0, DESKTOP.box, DESKTOP.words, 80)).toEqual([]);
    // Before measuring, the guess places a desktop's six beside the words, and one under them (the band above is short).
    expect(placeFloating(8, GUESS.box, GUESS.words, GUESS.top)).toHaveLength(7);
  });

  it('shows fewer on a phone and on an older device', () => {
    expect(maxPictures(true, false)).toBe(8);
    expect(maxPictures(true, true)).toBe(6);
    expect(maxPictures(false, false)).toBe(4);
    expect(maxPictures(false, true)).toBe(3);
  });
});

describe('how the floating pictures move', () => {
  it('reads the mouse as -1..1 from the hero\'s centre, held in at the edges', () => {
    const rect = { left: 100, top: 50, width: 1000, height: 600 };
    expect(pointerOffset(600, 350, rect)).toEqual([0, 0]);
    expect(pointerOffset(100, 50, rect)).toEqual([-1, -1]);
    expect(pointerOffset(1100, 650, rect)).toEqual([1, 1]);
    expect(pointerOffset(5000, -5000, rect)).toEqual([1, -1]);
    expect(pointerOffset(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual([0, 0]);
  });

  it('eases toward the mouse the same at any frame rate, and arrives', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = easeToward(a, 1, 1000 / 60);
    let b = 0;
    for (let i = 0; i < 30; i++) b = easeToward(b, 1, 1000 / 30);
    expect(a).toBeCloseTo(b, 2);
    let c = 0;
    for (let i = 0; i < 600; i++) c = easeToward(c, 1, 1000 / 60);
    expect(c).toBe(1);
  });

  it('follows the mouse by its depth, the near ones most', () => {
    const near = shiftOf({ depth: 0, out: [1, 0] }, [1, 1], 0);
    const far = shiftOf({ depth: 2, out: [1, 0] }, [1, 1], 0);
    expect(near).toEqual([DEPTH.mouse[0], DEPTH.mouse[0]]);
    expect(Math.abs(far[0])).toBeLessThan(Math.abs(near[0]));
  });

  it('parts away from the words as the page scrolls, never toward them', () => {
    const up = shiftOf({ depth: 0, out: [-0.6, -0.8] }, [0, 0], 300);
    expect(up[0]).toBeLessThan(0);
    expect(up[1]).toBeLessThan(0);
    const down = shiftOf({ depth: 1, out: [0, 1] }, [0, 0], 300);
    expect(down[1]).toBeGreaterThan(0);
    expect(shiftOf({ depth: 2, out: [0, 1] }, [0, 0], -50)).toEqual([0, 0]);
  });

  it('stays clear of the words whatever the mouse and the drift do (the gap is wider than both)', () => {
    for (const d of [0, 1, 2] as const) expect(DEPTH.mouse[d] + DEPTH.drift[d]).toBeLessThan(GAP);
  });

  it('drifts each picture on its own time and from its own start', () => {
    const all = Array.from({ length: 8 }, (_, i) => driftOf(i, (i % 3) as 0 | 1 | 2));
    expect(new Set(all.map((d) => d.t)).size).toBeGreaterThan(3);
    for (const d of all) {
      expect(d.t).toBeGreaterThanOrEqual(7);
      expect(d.t).toBeLessThan(11);
      expect(d.delay).toBeLessThanOrEqual(0);
      expect(Math.abs(d.x)).toBeLessThanOrEqual(DEPTH.drift[0]);
    }
  });
});

describe('the floating hero\'s pictures', () => {
  it('are the hero\'s first, then the gallery\'s, then the services\', each once, eight at most, no video', () => {
    const thumbs = ['g1.jpg', 'hero.jpg', 'g2.jpg', 'clip.mp4', 'g3.jpg', 'g4.jpg', 'g5.jpg', 'g6.jpg', 'g7.jpg'];
    const pics = fanPictures('hero.jpg', thumbs, 'components.portfolio.items', ['s1.jpg', undefined], FLOATING_MAX);
    expect(pics).toHaveLength(8);
    expect(pics[0]).toEqual({ src: 'hero.jpg', path: 'components.hero.heroImageSrc', hero: true });
    expect(pics.map((p) => p.src)).not.toContain('clip.mp4');
    expect(new Set(pics.map((p) => p.src)).size).toBe(8);
    expect(pics[1]).toEqual({ src: 'g1.jpg', path: 'components.portfolio.items.0.url' });
    // The fan keeps its three.
    expect(fanPictures('hero.jpg', thumbs, undefined, [])).toHaveLength(3);
  });
});
