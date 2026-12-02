// LT-744 'deal' (Erel's CardDeal, his "about"): the maths of the highlights dealt
// into a grid on scroll, pure and tested, apart from the section's own file.
//
// Coordinates are the pinned screen's, from its centre, x toward the page's END
// side (the section mirrors x on a right-to-left page), y downward.

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const smooth = (t: number): number => t * t * (3 - 2 * t);

/** At most this many cards are dealt; fewer than MIN_CARDS draw the plain tiles. */
export const MAX_CARDS = 6;
export const MIN_CARDS = 3;
/** Card height as a share of its width, at least (it grows to its words, never cuts them). */
export const ASPECT = 0.6;
/** Screen shares kept free above and below the grid. */
const HEADROOM = 0.16;
const FOOTROOM = 0.12;
/** Below this width the cards stand in one column and the stack scrolls up as they land. */
export const PHONE_W = 640;

export interface DealLayout {
  phone: boolean;
  cols: number;
  rows: number;
  gap: number;
  /** One card's size. */
  w: number;
  h: number;
  /** Each card's cell centre. */
  grid: { x: number; y: number }[];
  /** Which lower corner each card rises from: -1 the start side, 1 the end side. */
  side: number[];
  /** How far a phone's stack is taller than the room it has. */
  overflow: number;
}

/** Columns for n cards on a wide screen: three in a row, four as two pairs, five and six in threes. */
export const columnsFor = (n: number): number => (n === 4 ? 2 : Math.min(3, n));

/**
 * Where each card lands in a W x H pinned screen. `need` is the height a card
 * must have for its words at the width this picks (measured by the section;
 * absent, the card keeps its shape).
 */
export function dealLayout(n: number, W: number, H: number, need?: (w: number) => number): DealLayout {
  const phone = W < PHONE_W;
  const cols = phone ? 1 : columnsFor(n);
  const rows = Math.ceil(n / cols);
  const gap = phone ? 14 : Math.min(22, Math.max(12, W * 0.014));
  const availW = Math.min(W * 0.9, 1100);
  const availH = H * (1 - HEADROOM - FOOTROOM);
  let w = phone ? Math.min(availW, 520) : Math.min((availW - gap * (cols - 1)) / cols, (availH - gap * (rows - 1)) / rows / ASPECT);
  w = Math.max(1, w);
  const h = Math.max(w * ASPECT, need ? need(w) : 0);
  const totalH = rows * h + (rows - 1) * gap;
  const overflow = Math.max(0, totalH - availH);
  const top = H * HEADROOM + Math.max(0, (availH - totalH) / 2) - H / 2;
  // Cards in the start half rise from the lower start corner, the rest from the end one; in one column they take turns.
  const side = Array.from({ length: n }, (_, i) => (cols === 1 ? (i % 2 ? 1 : -1) : i % cols < cols / 2 ? -1 : 1));
  const grid = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    // A last row with fewer cards stands in the middle.
    const inRow = Math.min(cols, n - r * cols);
    const rowW = inRow * w + (inRow - 1) * gap;
    return { x: -rowW / 2 + c * (w + gap) + w / 2, y: top + r * (h + gap) + h / 2 };
  });
  return { phone, cols, rows, gap, w, h, grid, side, overflow };
}

/** The section's height, in screens (plus the phone stack's overflow): longer for more cards. */
export const lengthFor = (n: number): number => 1.5 + 0.3 * n;

/** When card i starts (as a share of the scroll) and how long its flight takes. */
export function timing(n: number): { start: number; flight: number; step: number } {
  const start = 0.04;
  const flight = n > 1 ? (0.8 - start) / (1 + (n - 1) * 0.32) : 0.76;
  return { start, flight, step: flight * 0.32 };
}

/** How far a phone's stack has scrolled up, once most cards are down. */
export function panAt(P: number, n: number, overflow: number): number {
  const { start, flight } = timing(n);
  const from = start + flight * 0.8;
  return overflow * smooth(clamp((P - from) / (0.95 - from)));
}

export interface Pose {
  /** Not yet risen: hidden. */
  hidden: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  /** The curl on its inner edge, in degrees across the card; 0 lands flat. */
  bend: number;
  /** How much of the site's colour fills it (in flight, and a beat after landing). */
  fill: number;
  /** How much it has landed, 0 to 1. */
  landed: number;
}

/**
 * Card i of n at scroll progress P (0 to 1): rising from below its own corner,
 * almost straight up into its cell, fast then settling; nearly edge on and
 * steeply turned at first, untwisting a little more slowly than it rises.
 */
export function poseAt(i: number, n: number, P: number, L: DealLayout, W: number, H: number, curl = 100): Pose {
  const { start, flight, step } = timing(n);
  const pan = panAt(P, n, L.overflow);
  const g = { x: L.grid[i].x, y: L.grid[i].y - pan };
  const s = L.side[i];
  const run = (P - start - i * step) / flight;
  const t = clamp(run);
  const e = 1 - (1 - t) ** 1.45;
  const u = 1 - e;
  const from = { x: g.x + s * W * 0.2, y: H / 2 + L.h * 0.75 + H * 0.08 };
  const via = { x: g.x + s * W * 0.03, y: g.y + H * 0.3 };
  const x = u * u * from.x + 2 * u * e * via.x + e * e * g.x;
  const y = u * u * from.y + 2 * u * e * via.y + e * e * g.y;
  const v = (1 - t) ** 1.5;
  return {
    hidden: t <= 0,
    x,
    y,
    z: Math.sin(Math.PI * t) * 140,
    rx: 28 * v,
    ry: -s * 62 * v ** 1.3,
    rz: -s * 58 * v ** 1.2,
    bend: curl * (1 - t) ** 1.2,
    fill: smooth(clamp(t / 0.55)) * (1 - smooth(clamp((run - 0.95) / 0.4))),
    landed: smooth(clamp((t - 0.6) / 0.4)),
  };
}

/** Fewer strips on an older device: the curl is a little coarser, the page as smooth. */
export const stripsFor = (low: boolean): number => (low ? 6 : 8);
