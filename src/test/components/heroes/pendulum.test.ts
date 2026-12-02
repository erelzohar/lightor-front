import { describe, expect, it } from 'vitest';
import {
  LET_GO_DRAG, PARK_BELOW, PUMP_AFTER, SWING, advance, amplitudeOf, angleFrom, charmSizeOf, dropIn, endOfLine,
  fitHeadline, geometry, grab, initialsOf, pivotAt, polygonCss, pumpTarget, pumpTorque, settled, spanOf, startMotion,
  stepSwing, touch, tugDir, type Motion, type Swing,
} from '../../../components/Layout/heroes/pendulum';

/** LT-744 'pendulum' (Erel's PendulumWipeHero): the reference's physics and wipe, and what this hero adds. */

const run = (m: Motion, seconds: number, target: number, drag: number | null = null) => {
  for (let i = 0; i < seconds * 60; i++) advance(m, 1 / 60, { drag, target });
};
const zoneOf = (w: number, h: number) => {
  const g = geometry(w, h);
  return spanOf(g.centre, w * 0.1, h * 0.28, w * 0.9, h * 0.52);
};

describe('the swing (the reference\'s double pendulum)', () => {
  it('hangs still at rest and swings back toward the middle from a side', () => {
    const rest: Swing = { a1: 0, w1: 0, a2: 0, w2: 0 };
    for (let i = 0; i < 240; i++) stepSwing(rest, 0, null);
    expect(Math.abs(rest.a1)).toBeLessThan(1e-9);
    const s: Swing = { a1: 0.4, w1: 0, a2: 0.4, w2: 0 };
    for (let i = 0; i < 60; i++) stepSwing(s, 0, null);
    expect(s.w1).toBeLessThan(0);
    expect(s.a1).toBeLessThan(0.4);
  });

  it('loses energy to the air, about 0.86 of the amplitude a half swing', () => {
    const s: Swing = { a1: 0.5, w1: 0, a2: 0.5, w2: 0 };
    const before = amplitudeOf(s);
    // A half swing is about a second and a half.
    for (let i = 0; i < 1.5 / SWING.dt; i++) stepSwing(s, 0, null);
    const ratio = amplitudeOf(s) / before;
    expect(ratio).toBeGreaterThan(0.78);
    expect(ratio).toBeLessThan(0.92);
  });

  it('follows the hand on a stiff spring while dragged, and the charm keeps within its ring', () => {
    const s: Swing = { a1: 0, w1: 0, a2: 0, w2: 0 };
    for (let i = 0; i < 240; i++) stepSwing(s, 0, 0.6);
    expect(s.a1).toBeCloseTo(0.6, 2);
    expect(Math.abs(s.a2 - s.a1)).toBeLessThan(SWING.lagMax + 0.1);
  });

  it('pumps toward a target amplitude in the direction it already moves', () => {
    const s: Swing = { a1: 0, w1: 0.5, a2: 0, w2: 0.5 };
    expect(pumpTorque(s, 1)).toBeGreaterThan(0);
    expect(pumpTorque({ ...s, w1: -0.5 }, 1)).toBeLessThan(0);
    expect(pumpTorque({ a1: 0, w1: 3, a2: 0, w2: 3 }, 0.2)).toBeLessThan(0);
  });
});

describe('the wipe (the reference\'s)', () => {
  it('measures angles from straight down, positive toward the end side', () => {
    expect(angleFrom([0, 0], [0, 10])).toBe(0);
    expect(angleFrom([0, 0], [10, 10])).toBeCloseTo(Math.PI / 4);
    expect(angleFrom([0, 0], [-10, 10])).toBeCloseTo(-Math.PI / 4);
  });

  it('keeps the end side of a vertical line, all of the box or none of it', () => {
    const half = endOfLine([50, -100], 0, 100, 80);
    expect(half.map(([x]) => x).every((x) => x >= 50 - 1e-9)).toBe(true);
    expect(Math.min(...half.map(([x]) => x))).toBeCloseTo(50);
    expect(endOfLine([-10, -100], 0, 100, 80)).toHaveLength(4);
    expect(endOfLine([110, -100], 0, 100, 80)).toHaveLength(0);
  });

  it('writes the polygon in pixels, mirrored for a right-to-left page; none hides all', () => {
    const poly = endOfLine([50, -100], 0, 100, 80);
    expect(polygonCss(poly, 100, false)).toContain('100.00px 0.00px');
    expect(polygonCss(poly, 100, true)).toContain('0.00px 0.00px');
    expect(polygonCss([], 100, false)).toBe('polygon(0 0,0 0,0 0)');
  });

  it('spans a box as the angles seen from the pivot', () => {
    const [lo, hi] = spanOf([50, -100], 0, 0, 100, 50);
    expect(lo).toBeLessThan(0);
    expect(hi).toBeGreaterThan(0);
    expect(hi).toBeCloseTo(-lo);
  });
});

describe('the hero\'s geometry', () => {
  it.each([[1280, 800], [390, 844], [768, 1024]])('%ix%i: the pivot over the top, far enough for the whole frame to clear', (w, h) => {
    const g = geometry(w, h);
    expect(g.centre[0]).toBe(w / 2);
    expect(g.centre[1]).toBeLessThan(0);
    expect(g.L).toBeGreaterThan(h * 0.66);
    // The pivot is high enough that the line clears the frame's side at about 41 degrees.
    expect(Math.abs(spanOf(g.centre, 0, 0, w, 0)[0])).toBeLessThan(0.75);
    // At rest the pivot is over the start-side gutter.
    expect(g.park[0]).toBeLessThan(25);
    expect(pivotAt(g, 0)).toEqual(g.centre);
    expect(pivotAt(g, 1)[0]).toBeCloseTo(g.park[0]);
    expect(charmSizeOf(w, h)).toBeGreaterThanOrEqual(52);
    expect(charmSizeOf(w, h)).toBeLessThanOrEqual(104);
  });

  it('swings just past the words, never wider than about 60 degrees', () => {
    expect(pumpTarget([-0.3, 0.4])).toBeCloseTo(0.49);
    expect(pumpTarget([-2, 2])).toBe(1.05);
  });

  it('pays the cord out with a springy landing', () => {
    expect(dropIn(0)).toBeCloseTo(0.55);
    expect(dropIn(3)).toBeCloseTo(1, 2);
    expect(Math.max(...Array.from({ length: 30 }, (_, i) => dropIn(i / 10)))).toBeLessThanOrEqual(0.55 + 0.45 * 1.04 + 1e-9);
  });
});

describe('autoplay, the visitor\'s touch and the rest in the gutter', () => {
  it.each([[1280, 800], [390, 844]])('%ix%i: swings by itself wide enough to clear the words both ways', (w, h) => {
    const zone = zoneOf(w, h);
    const m = startMotion(false);
    expect(m.auto).toBe(true);
    run(m, PUMP_AFTER + 10, pumpTarget(zone));
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < 5 * 60; i++) {
      advance(m, 1 / 60, { drag: null, target: pumpTarget(zone) });
      lo = Math.min(lo, m.s.a1);
      hi = Math.max(hi, m.s.a1);
    }
    expect(lo).toBeLessThan(zone[0]);
    expect(hi).toBeGreaterThan(zone[1]);
    expect(settled(m)).toBe(false);
    expect(m.park).toBe(0);
  });

  it('starts leaning to the start side, the title\'s face in front', () => {
    const m = startMotion(false);
    expect(m.s.a1).toBeLessThan(0);
  });

  it('stops autoplay for good on a touch, dies down, glides to the gutter and settles', () => {
    const target = pumpTarget(zoneOf(1280, 800));
    const m = startMotion(false);
    run(m, 6, target);
    touch(m);
    expect(m.auto).toBe(false);
    let parkedAt = -1;
    for (let i = 0; i < 30 * 60 && !settled(m); i++) {
      advance(m, 1 / 60, { drag: null, target });
      if (parkedAt < 0 && m.parking === 1) parkedAt = i / 60;
    }
    expect(settled(m)).toBe(true);
    expect(m.park).toBe(1);
    // About seven seconds of dying swing, then the glide.
    expect(parkedAt).toBeGreaterThan(2);
    expect(parkedAt).toBeLessThan(14);
    expect(amplitudeOf(m.s)).toBeLessThan(PARK_BELOW);
    // Never again by itself.
    run(m, 10, target);
    expect(settled(m)).toBe(true);
    expect(LET_GO_DRAG).toBeGreaterThan(0);
  });

  it('a touch at rest brings the cord back to the middle, and it rests again after', () => {
    const target = pumpTarget(zoneOf(1280, 800));
    const m = startMotion(true);
    expect(settled(m)).toBe(true);
    touch(m);
    m.s.w1 += 0.75;
    expect(m.parking).toBe(-1);
    run(m, 1, target);
    expect(m.park).toBe(0);
    for (let i = 0; i < 30 * 60 && !settled(m); i++) advance(m, 1 / 60, { drag: null, target });
    expect(settled(m)).toBe(true);
  });

  it('held still, it starts at rest in the gutter, settled, with nothing to run', () => {
    const m = startMotion(true);
    expect(m).toMatchObject({ auto: false, park: 1, parking: 0 });
    expect(m.s.a1).toBe(0);
    expect(settled(m)).toBe(true);
  });

  it('a hand that takes the charm at rest swings it round the middle, from where it hangs', () => {
    const g = geometry(390, 844);
    const m = startMotion(true);
    const before = pivotAt(g, m.park);
    grab(m, g);
    expect(m).toMatchObject({ auto: false, park: 0, parking: 0 });
    // The ring stays about where it hung (the cord keeps its length, so it rises a little), seen now
    // from the middle pivot: the cord leans to the start side.
    const ring = [g.centre[0] + g.L * Math.sin(m.s.a1), g.centre[1] + g.L * Math.cos(m.s.a1)];
    expect(Math.abs(ring[0] - before[0])).toBeLessThan(12);
    expect(g.centre[1] + g.L - ring[1]).toBeLessThan(40);
    expect(m.s.a1).toBeLessThan(-0.15);
    // Dragged to the far side and let go, it swings wide and comes to rest only after a while.
    run(m, 0.6, 0.5, 0.4);
    m.s.w1 = 1.2;
    run(m, 2, 0.5);
    expect(amplitudeOf(m.s)).toBeGreaterThan(PARK_BELOW * 3);
    expect(m.parking).toBe(0);
  });

  it('a dragged charm follows the hand and keeps the glide away', () => {
    const m = startMotion(false);
    touch(m);
    run(m, 1, 0.5, 0.7);
    expect(m.s.a1).toBeCloseTo(0.7, 1);
    expect(m.parking).toBe(0);
  });

  it('a tap tugs the way it already swings, or away from where it leans', () => {
    expect(tugDir({ a1: 0.2, w1: 0.3, a2: 0, w2: 0 })).toBe(1);
    expect(tugDir({ a1: 0.2, w1: 0, a2: 0, w2: 0 })).toBe(-1);
    expect(tugDir({ a1: 0, w1: 0, a2: 0, w2: 0 })).toBe(-1);
  });

  it('never steps further than a twentieth of a second at once (a tab that was away)', () => {
    const m = startMotion(false);
    advance(m, 5, { drag: null, target: 0.5 });
    expect(m.t).toBeCloseTo(0.05);
  });
});

describe('the charm\'s initials and the headline\'s size', () => {
  it.each([
    ['חומר וזמן', 'חו'],
    ['Clay & Time', 'CT'],
    ['studio', 'S'],
    ['  ', ''],
    ['"נועה" קרמיקה', 'נק'],
  ])('%s -> %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  // A fake ruler: a line at `px` is 6 * px wide (the words), a word 2.5 * px; wrapped lines are 0.95 * px tall each.
  const ruler = (words: number) => (px: number, wrap: boolean) => {
    if (!wrap) return { w: words * 2.5 * px, h: 0.95 * px };
    const perLine = Math.max(1, Math.floor(400 / (2.6 * px)));
    return { w: 2.5 * px, h: Math.ceil(words / perLine) * 0.95 * px };
  };

  it('keeps one line when it can be large, wraps a long one into a bigger size, never cut', () => {
    const one = fitHeadline(ruler(2), 1000, 300, { max: 160, min: 30, oneLine: 72 });
    expect(one.wrap).toBe(false);
    expect(one.px).toBeGreaterThanOrEqual(72);
    expect(one.px * 5).toBeLessThanOrEqual(1000.5);
    const long = fitHeadline(ruler(8), 400, 300, { max: 160, min: 30, oneLine: 72 });
    expect(long.wrap).toBe(true);
    expect(long.px).toBeGreaterThan((100 * 400) / (8 * 2.5 * 100) * 1.2);
    expect(2.5 * long.px).toBeLessThanOrEqual(400.5);
  });

  it('falls back to the smallest size, wrapped, when nothing fits; and with nothing measured', () => {
    expect(fitHeadline(() => ({ w: 5000, h: 5000 }), 300, 100, { max: 160, min: 30, oneLine: 72 })).toEqual({ px: 30, wrap: true });
    expect(fitHeadline(() => ({ w: 0, h: 0 }), 300, 100, { max: 160, min: 30, oneLine: 72 })).toEqual({ px: 30, wrap: true });
  });
});
