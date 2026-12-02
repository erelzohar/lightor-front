// LT-744 'pendulum' (Erel's PendulumWipeHero): the maths, pure and tested, apart
// from the hero's own file so a test reads them without drawing anything.
//
// A charm hangs on a cord from a pivot far above the hero, and the cord's line
// is a hard wipe edge between the hero's two faces. Everything here is in
// LOGICAL coordinates: x grows toward the page's end side (right on a
// left-to-right page, left on a right-to-left one), y downward; angles are
// radians from straight down, positive toward the end side. The hero mirrors x
// when it draws on a right-to-left page.

export type Swing = { a1: number; w1: number; a2: number; w2: number };
export type Pt = [number, number];

// #region physics (the reference's own)
// The rope (pivot to ring) and the charm (ring to its centre) form a damped
// double pendulum. Lengths are in rope units, so the feel does not change with
// the hero's size. The main swing takes about 3 s; the charm's own wobble 0.6 s.
export const SWING = {
  g: 4.6,
  l1: 1,
  l2: 0.08,
  m1: 1.5,
  m2: 1,
  /** Air drag on the rope: about 0.86 of the amplitude left per half swing. */
  c1: 0.2,
  /** Friction in the ring: the charm's wobble settles in under a second. */
  c2: 3,
  /** Stiffness of the hand while dragging (rad/s^2 per rad). */
  hand: 70,
  /** How far the charm may turn off the rope before the ring stops it. */
  lagMax: 1.05,
  stop: 900,
  dt: 1 / 240,
};

/** Accelerations of a free swing, plus an outside torque on the rope. */
export function swingAcc(s: Swing, torque: number): [number, number] {
  const { g, l1, l2, m1, m2, c1, c2 } = SWING;
  const d = s.a1 - s.a2;
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
  const acc1 =
    (-g * (2 * m1 + m2) * Math.sin(s.a1) -
      m2 * g * Math.sin(s.a1 - 2 * s.a2) -
      2 * Math.sin(d) * m2 * (s.w2 * s.w2 * l2 + s.w1 * s.w1 * l1 * Math.cos(d))) /
    (l1 * den);
  const acc2 =
    (2 * Math.sin(d) * (s.w1 * s.w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(s.a1) + s.w2 * s.w2 * l2 * m2 * Math.cos(d))) /
    (l2 * den);
  return [acc1 - c1 * s.w1 + torque, acc2 - c2 * (s.w2 - s.w1)];
}

/** The charm alone, hanging from a ring that is being moved (a drag). */
export function charmAcc(s: Swing, acc1: number): number {
  const { g, l1, l2, c2 } = SWING;
  // The ring's acceleration, y up.
  const ax = l1 * (acc1 * Math.cos(s.a1) - s.w1 * s.w1 * Math.sin(s.a1));
  const ay = l1 * (acc1 * Math.sin(s.a1) + s.w1 * s.w1 * Math.cos(s.a1));
  return -((g + ay) * Math.sin(s.a2) + ax * Math.cos(s.a2)) / l2 - c2 * (s.w2 - s.w1);
}

/** One fixed step (semi-implicit Euler). Free unless a drag target is given. */
export function stepSwing(s: Swing, torque: number, dragTo: number | null): void {
  const dt = SWING.dt;
  let acc1: number;
  let acc2: number;
  if (dragTo === null) {
    [acc1, acc2] = swingAcc(s, torque);
  } else {
    // The hand holds the rope on a stiff, critically damped spring.
    acc1 = SWING.hand * (dragTo - s.a1) - 2 * Math.sqrt(SWING.hand) * s.w1;
    acc2 = charmAcc(s, acc1);
  }
  // The ring's eye stops the charm turning much more than 60 degrees off the
  // rope: past that it meets a soft, lossy stop instead of spinning.
  const lag = s.a2 - s.a1;
  const over = Math.abs(lag) - SWING.lagMax;
  if (over > 0) acc2 -= Math.sign(lag) * (SWING.stop * over + 14 * Math.abs(s.w2 - s.w1));
  s.w1 += acc1 * dt;
  s.w2 += acc2 * dt;
  // Soft stops far past anything the hero needs, so a wild fling stays sane.
  const lim = 1.25;
  if (s.a1 > lim && s.w1 > 0) s.w1 *= 0.9;
  if (s.a1 < -lim && s.w1 < 0) s.w1 *= 0.9;
  s.a1 += s.w1 * dt;
  s.a2 += s.w2 * dt;
}

/** The swing's energy as the amplitude (radians) it would reach. */
export function amplitudeOf(s: Swing): number {
  const w0sq = SWING.g / (SWING.l1 + SWING.l2);
  const e = (s.w1 * s.w1) / (2 * w0sq) + (1 - Math.cos(s.a1));
  return Math.acos(Math.max(-1, 1 - e));
}

/** A pumping torque that steers the swing toward a target amplitude. */
export function pumpTorque(s: Swing, target: number): number {
  const err = target - amplitudeOf(s);
  const k = Math.max(-0.7, Math.min(0.9, 9 * err));
  return (k * s.w1) / (Math.abs(s.w1) + 0.25);
}
// #endregion physics

// #region wipe (the reference's own)
/** The angle of `x` seen from the pivot `p`, from straight down. */
export function angleFrom(p: Pt, x: Pt): number {
  return Math.atan2(x[0] - p[0], x[1] - p[1]);
}

/** The part of a w x h box on the end side of the line through `p` at angle `a`, as a polygon. */
export function endOfLine(p: Pt, a: number, w: number, h: number): Pt[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const f = (q: Pt) => (q[0] - p[0]) * c - (q[1] - p[1]) * s;
  const box: Pt[] = [[0, 0], [w, 0], [w, h], [0, h]];
  const out: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const A = box[i];
    const B = box[(i + 1) % 4];
    const fa = f(A);
    const fb = f(B);
    if (fa >= 0) out.push(A);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
    }
  }
  return out;
}

/** The angular span [min, max] of a rectangle seen from the pivot. */
export function spanOf(p: Pt, x0: number, y0: number, x1: number, y1: number): [number, number] {
  const as = [angleFrom(p, [x0, y0]), angleFrom(p, [x1, y0]), angleFrom(p, [x1, y1]), angleFrom(p, [x0, y1])];
  return [Math.min(...as), Math.max(...as)];
}

/** A polygon as CSS, mirrored for a right-to-left page; an empty one hides all. */
export function polygonCss(poly: Pt[], w: number, rtl: boolean): string {
  if (!poly.length) return 'polygon(0 0,0 0,0 0)';
  return `polygon(${poly.map(([x, y]) => `${(rtl ? w - x : x).toFixed(2)}px ${y.toFixed(2)}px`).join(',')})`;
}
// #endregion wipe

// #region the hero's own
/** The hero's side margin, as the reference's. */
export const gutterOf = (w: number): number => Math.max(16, Math.min(48, w * 0.034));

/** The charm's width; its height is CHARM_TALL of it (the ring on top of the medallion). */
export const charmSizeOf = (w: number, h: number): number => Math.max(52, Math.min(104, h * 0.1, w * 0.17));
export const CHARM_TALL = 1.24;

export interface Geometry {
  /** The cord's length, pivot to ring. */
  L: number;
  /** The pivot while it swings: above the middle, far over the top. */
  centre: Pt;
  /** The pivot at rest: over the start-side gutter, so the end face shows whole. */
  park: Pt;
  charm: number;
}

/**
 * Where the pivot hangs and how long the cord is, for a hero of w x h whose
 * charm rests (its ring) at `restY`. A cord long enough to feel heavy, and a
 * pivot high enough that the whole frame clears at about 41 degrees even on a
 * narrow phone (the reference's).
 */
export function geometry(w: number, h: number, restY = 0.66 * h): Geometry {
  const base = Math.max(0.72 * h, Math.min(1.9 * h, 1.25 * w));
  const py = Math.min(restY - base, -(w / 2) / Math.tan(0.72));
  return { L: restY - py, centre: [w / 2, py], park: [gutterOf(w) * 0.5, py], charm: charmSizeOf(w, h) };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The pivot `park` of the way (0 swinging, 1 at rest) from the centre to the gutter. */
export const pivotAt = (g: Geometry, park: number): Pt => {
  const k = smooth(Math.max(0, Math.min(1, park)));
  return [g.centre[0] + (g.park[0] - g.centre[0]) * k, g.centre[1]];
};

/** How wide the autoplay swings: just past the words, both ways (a span seen from the centre pivot). */
export const pumpTarget = (zone: [number, number]): number => Math.min(1.05, Math.max(-zone[0], zone[1]) + 0.09);

/** The cord pays out from 55% to its full length with a springy landing (the reference's drop-in). */
export function dropIn(t: number): number {
  const u = Math.max(0, t - 0.15);
  if (u <= 0) return 0.55;
  const k = 1 - Math.exp(-5.2 * u) * Math.cos(7.5 * u);
  return 0.55 + 0.45 * Math.min(1.04, k);
}

/** Autoplay waits this long before it pumps (the drop-in lands first). */
export const PUMP_AFTER = 1.6;
/** Once nobody touches it and the swing is this small, the cord glides to the gutter. */
export const PARK_BELOW = 0.05;
const PARK_S = 1.1;
const UNPARK_S = 0.45;
/** Extra air on the rope once autoplay is over: the swing then dies down in about seven seconds. */
export const LET_GO_DRAG = 0.45;
/** Where the swing starts: leaning toward the start side, the end face (the title) in front. */
export const START_ANGLE = -0.5;

export interface Motion {
  s: Swing;
  /** Seconds since it started. */
  t: number;
  /** Time not yet stepped. */
  acc: number;
  /** Swinging by itself: until the first touch, then never again. */
  auto: boolean;
  /** 0 swinging round the centre, 1 at rest in the gutter. */
  park: number;
  /** Which way `park` is moving: 1 to the gutter, -1 back to the centre. */
  parking: -1 | 0 | 1;
}

export const startMotion = (still: boolean): Motion => (still
  ? { s: { a1: 0, w1: 0, a2: 0, w2: 0 }, t: 99, acc: 0, auto: false, park: 1, parking: 0 }
  : { s: { a1: START_ANGLE, w1: 0, a2: START_ANGLE, w2: 0 }, t: 0, acc: 0, auto: true, park: 0, parking: 0 });

/** A touch (drag, tap, key): autoplay is over for good; at rest, the cord comes back to the middle. */
export function touch(m: Motion): void {
  m.auto = false;
  if (m.park > 0) m.parking = -1;
}

/**
 * A hand takes the charm while the cord rests in the gutter (or glides there):
 * the pivot is back over the middle at once, the cord pointing at where the
 * ring is, so what the hand does next swings round the middle. (Gliding the
 * pivot back under a dragging hand left the swing no angle to keep.)
 */
export function grab(m: Motion, g: Geometry): void {
  m.auto = false;
  if (m.park <= 0) return;
  const p = pivotAt(g, m.park);
  const ring: Pt = [p[0] + g.L * Math.sin(m.s.a1), p[1] + g.L * Math.cos(m.s.a1)];
  const a = Math.max(-1.2, Math.min(1.2, angleFrom(g.centre, ring)));
  m.s = { a1: a, w1: 0, a2: a, w2: 0 };
  m.park = 0;
  m.parking = 0;
}

/** Advances by `dt` seconds of the page's clock: the pump, the fixed steps, the glide to and from the gutter. */
export function advance(m: Motion, dt: number, o: { drag: number | null; target: number }): void {
  const d = Math.min(0.05, Math.max(0, dt));
  m.t += d;
  const torque = m.auto && o.drag === null && m.t > PUMP_AFTER ? pumpTorque(m.s, o.target) : 0;
  m.acc += d;
  let steps = 0;
  const held = m.park > 0 && m.parking !== -1;
  // Let go of for good, the swing dies down in a few seconds (the air alone would take half a minute).
  const drag = held ? 6 : m.auto ? 0 : LET_GO_DRAG;
  while (m.acc >= SWING.dt && steps < 40) {
    stepSwing(m.s, torque, o.drag);
    // Gliding to its rest the cord is steadied, so it arrives hanging straight.
    if (o.drag === null && drag) m.s.w1 *= 1 - drag * SWING.dt;
    m.acc -= SWING.dt;
    steps++;
  }
  if (steps >= 40) m.acc = 0;
  if (!m.auto && o.drag === null && m.parking === 0 && m.park < 1 && amplitudeOf(m.s) < PARK_BELOW) m.parking = 1;
  if (m.parking !== 0) {
    m.park = Math.max(0, Math.min(1, m.park + (m.parking > 0 ? d / PARK_S : -d / UNPARK_S)));
    if ((m.parking > 0 && m.park >= 1) || (m.parking < 0 && m.park <= 0)) m.parking = 0;
  }
}

/** Nothing moves any more: the frame loop may stop until the next touch. */
export const settled = (m: Motion): boolean =>
  !m.auto && m.parking === 0 && m.park >= 1 && Math.abs(m.s.a1) < 0.002 && Math.abs(m.s.w1) < 0.004 && Math.abs(m.s.a2 - m.s.a1) < 0.004 && Math.abs(m.s.w2) < 0.01;

/** A tap's tug goes the way it already swings (or away from where it leans). */
export const tugDir = (s: Swing): number => (s.w1 !== 0 ? Math.sign(s.w1) : -Math.sign(s.a1 || 1));

/** Up to two initials of a name, for the charm of a site with no logo. */
export function initialsOf(name: string | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const first = (w: string) => Array.from(w.replace(/^[^\p{L}\p{N}]+/u, ''))[0] ?? '';
  return words.slice(0, 2).map(first).join('').toLocaleUpperCase();
}

/** Fits a headline: the biggest size on one line, else the biggest that wraps within `maxH`; never cut. */
export function fitHeadline(
  measure: (px: number, wrap: boolean) => { w: number; h: number },
  avail: number,
  maxH: number,
  o: { max: number; min: number; oneLine: number },
): { px: number; wrap: boolean } {
  const one = measure(100, false);
  if (!(one.w > 0) || !(avail > 0)) return { px: o.min, wrap: true };
  const single = Math.min(o.max, (100 * avail) / one.w, maxH / Math.max(0.5, one.h / 100));
  if (single >= o.oneLine) return { px: Math.floor(single * 10) / 10, wrap: false };
  const fits = (px: number) => {
    const m = measure(px, true);
    return m.w <= avail + 0.5 && m.h <= maxH;
  };
  if (!fits(o.min)) return { px: o.min, wrap: true };
  let lo = o.min;
  let hi = o.max;
  for (let i = 0; i < 12 && hi - lo > 0.5; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return { px: Math.floor(lo * 10) / 10, wrap: true };
}
// #endregion
