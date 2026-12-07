import { describe, expect, it } from 'vitest';
import {
  OVERSCAN, PATTERN_CLASS, RIBBON_DRIFT, RIBBON_LAYERS, ZONE_FADE, ZONE_PAD, clearMask, glowAt, maskStyle, ovalMask, ribbonPaths, ribbonPlan,
  ribbonY, sameZone, wordsZone, zoneVeil,
} from '../../../components/Layout/heroes/backdrop';
import { OWN_DECORS, PATTERN_DECORS } from '../../../components/Layout/heroes/decors';

/** LT-758: the flowing lines (Kokonut's background paths) and the still patterns (Pattern Craft's) behind the hero's words. */

const box = { left: 10, top: 20, width: 1000, height: 700 };
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

describe('where the words stand', () => {
  it('is the union of the words\' boxes in the hero, padded, kept inside it', () => {
    const z = wordsZone([rect(310, 220, 400, 80), rect(360, 320, 300, 40), rect(410, 400, 200, 50)], box);
    expect(z).toEqual({ x0: 300 - ZONE_PAD, y0: 200 - ZONE_PAD, x1: 700 + ZONE_PAD, y1: 430 + ZONE_PAD });
    // A box beyond the hero's edge is held inside it.
    expect(wordsZone([rect(0, 0, 2000, 30)], box)).toEqual({ x0: 0, y0: 0, x1: 1000, y1: 30 });
  });

  it('skips a copy hidden at this width, and is nothing before the hero is laid out', () => {
    expect(wordsZone([rect(310, 220, 0, 0), rect(410, 400, 200, 50)], box)).toEqual({ x0: 380, y0: 360, x1: 620, y1: 450 });
    expect(wordsZone([rect(0, 0, 0, 0)], box)).toBeNull();
    expect(wordsZone([], box)).toBeNull();
    expect(wordsZone([rect(1, 1, 5, 5)], { left: 0, top: 0, width: 0, height: 0 })).toBeNull();
    expect(sameZone({ x0: 1, y0: 2, x1: 3, y1: 4 }, { x0: 1, y0: 2, x1: 3, y1: 4 })).toBe(true);
    expect(sameZone(null, { x0: 1, y0: 2, x1: 3, y1: 4 })).toBe(false);
  });
});

describe('the patterns give way where the words stand', () => {
  it('a mask clear over the zone in both directions, full beyond the fade', () => {
    const m = clearMask({ x0: 300, y0: 200, x1: 700, y1: 450 });
    expect(m).toBe(
      `linear-gradient(to right, #000 ${300 - ZONE_FADE}px, transparent 300px, transparent 700px, #000 ${700 + ZONE_FADE}px), `
      + `linear-gradient(to bottom, #000 ${200 - ZONE_FADE}px, transparent 200px, transparent 450px, #000 ${450 + ZONE_FADE}px)`,
    );
    // The -webkit- copy first: Chrome before 120 (an old phone's WebView) and Safari read only that one.
    expect(Object.keys(maskStyle(m))).toEqual(['WebkitMaskImage', 'maskImage', 'WebkitMaskRepeat', 'maskRepeat']);
  });

  it('the moving lines get a still veil of the page\'s own colour instead: a box over the zone, soft on all four edges', () => {
    const v = zoneVeil({ x0: 300, y0: 200, x1: 700, y1: 400 });
    expect(v).toMatchObject({ left: 300 - ZONE_FADE, top: 200 - ZONE_FADE, width: 400 + 2 * ZONE_FADE, height: 200 + 2 * ZONE_FADE });
    expect(v.backgroundImage).toBe(`linear-gradient(to right, transparent 0, var(--lt-veil) ${ZONE_FADE}px, var(--lt-veil) calc(100% - ${ZONE_FADE}px), transparent 100%)`);
    expect(v.maskImage).toBe(`linear-gradient(to bottom, transparent 0, #000 ${ZONE_FADE}px, #000 calc(100% - ${ZONE_FADE}px), transparent 100%)`);
    expect(v.WebkitMaskImage).toBe(v.maskImage);
  });

  it('the glow parts round the words in an oval that reaches the zone\'s corners, and shines from the side away from them', () => {
    const m = ovalMask({ x0: 300, y0: 200, x1: 700, y1: 400 });
    const rx = Math.ceil(200 * Math.SQRT2);
    const ry = Math.ceil(100 * Math.SQRT2);
    expect(m).toBe(`radial-gradient(ellipse ${rx}px ${ry}px at 500px 300px, transparent 0, transparent 100%, #000 170%)`);
    expect((200 / rx) ** 2 + (100 / ry) ** 2).toBeLessThanOrEqual(1);
    expect(glowAt({ x0: 300, y0: 0, x1: 700, y1: 1 }, 1000)).toBe('50%');
    expect(glowAt({ x0: 0, y0: 0, x1: 500, y1: 1 }, 1280)).toBe('78%');
    expect(glowAt({ x0: 780, y0: 0, x1: 1280, y1: 1 }, 1280)).toBe('22%');
    expect(glowAt({ x0: 0, y0: 0, x1: 1, y1: 1 }, 0)).toBe('50%');
  });

  it('are four, each painted by a class of its own; with the lines, sonar and metal they draw the hero\'s whole backdrop', () => {
    expect([...PATTERN_DECORS].sort()).toEqual(['diagonal', 'dots', 'glow', 'grid']);
    expect(Object.keys(PATTERN_CLASS).sort()).toEqual([...PATTERN_DECORS].sort());
    expect(new Set(Object.values(PATTERN_CLASS)).size).toBe(4);
    expect([...OWN_DECORS].sort()).toEqual(['diagonal', 'dots', 'glow', 'grid', 'metal', 'paths', 'sonar']);
  });
});

describe('the flowing lines (the reference\'s ribbon, drawn once)', () => {
  it('draws each layer\'s lines across the hero and past both sides, as SVG curves', () => {
    const [far, mid, near] = ribbonPaths(1280, 800, { layers: [0, 1, 2], perLayer: 14, samples: 48 });
    for (const layer of [far, mid, near]) {
      expect(layer).toHaveLength(14);
      for (const line of layer) {
        expect(line.d.startsWith('M')).toBe(true);
        expect(line.d.match(/Q/g)).toHaveLength(47);
        expect(line.d).toMatch(/L[-\d.]+ [-\d.]+$/);
        const x0 = Number(line.d.slice(1).split(' ')[0]);
        expect(x0).toBeLessThan(-1280 * OVERSCAN.x);
      }
    }
  });

  it('keeps the ribbon in the hero\'s band, its middle line strongest and its edges fainter', () => {
    const [layer] = ribbonPaths(1280, 800, { layers: [2], perLayer: 9 });
    const ops = layer.map((l) => l.opacity);
    expect(Math.max(...ops)).toBe(ops[4]);
    expect(ops[0]).toBeLessThan(ops[4]);
    expect(ops[4]).toBeCloseTo(RIBBON_LAYERS[2].opacity, 3);
    // The ribbon's middle line crosses the hero well inside it (its edges may leave it, as the reference's).
    for (const li of [0, 1, 2]) {
      for (let u = 0; u <= 1.0001; u += 0.1) {
        const y = ribbonY(0, u, RIBBON_LAYERS[li], 40, 1280, 800, Math.tan((-8 * Math.PI) / 180), 1);
        expect(y).toBeGreaterThan(800 * 0.15);
        expect(y).toBeLessThan(800 * 0.85);
      }
    }
  });

  it('caps the ribbon\'s spread on a tall, narrow screen (the reference\'s rule)', () => {
    const layer = RIBBON_LAYERS[2];
    const slope = 0;
    const spreadAt = (w: number, h: number) => Math.abs(ribbonY(0.5, 0.5, layer, 40, w, h, slope, 1) - ribbonY(-0.5, 0.5, layer, 40, w, h, slope, 1));
    expect(spreadAt(390, 1600)).toBeCloseTo(spreadAt(390, 429), 5);
  });

  it('is the mirror image on a right-to-left page', () => {
    const [ltr] = ribbonPaths(1000, 600, { layers: [2], perLayer: 3, samples: 8 });
    const [rtl] = ribbonPaths(1000, 600, { layers: [2], perLayer: 3, samples: 8, rtl: true });
    const xs = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 0);
    const ys = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 1);
    expect(xs(rtl[1].d).map((x, i) => Math.round(x + xs(ltr[1].d)[i]))).toEqual(xs(ltr[1].d).map(() => 1000));
    expect(ys(rtl[1].d)).toEqual(ys(ltr[1].d));
  });

  it('draws nothing for a hero not laid out', () => {
    expect(ribbonPaths(0, 600, { layers: [0, 1], perLayer: 5 })).toEqual([[], []]);
  });

  it('an older device draws two depths of fewer lines; each depth drifts on its own time', () => {
    expect(ribbonPlan(false)).toEqual({ layers: [0, 1, 2], perLayer: 14 });
    expect(ribbonPlan(true).layers).toHaveLength(2);
    expect(ribbonPlan(true).perLayer).toBeLessThan(14);
    expect(new Set(RIBBON_DRIFT.map((d) => d.t)).size).toBe(3);
    for (const d of RIBBON_DRIFT) expect(Number(d.d.replace('s', ''))).toBeLessThanOrEqual(0);
    // The widest drift stays well inside the overscan, so no line's end ever shows.
    const most = Math.max(...RIBBON_DRIFT.map((d) => Math.abs(parseFloat(d.x))));
    expect((most / 100) * (1 + 2 * OVERSCAN.x)).toBeLessThan(OVERSCAN.x / 2);
  });
});
