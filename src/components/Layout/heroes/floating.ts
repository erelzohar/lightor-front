/**
 * LT-758 'floating' (Erel's pick from the design candidates: Fancy Components'
 * "Parallax Floating", MIT, (c) 2024 Daniel Petho, danielpetho/fancy
 * src/fancy/components/image/parallax-floating.tsx). The reference eases each
 * element toward the mouse by its depth (strength = depth * sensitivity / 20,
 * easing factor 0.05 a frame) in a loop that never stops; here the same easing
 * runs only while something moves, and the rest is ours: where the pictures go
 * (never over the words), how they part as the page scrolls, and their drift.
 *
 * Pure functions only, so they can be tested without a page.
 */

/** 0 near, 1 middle, 2 far. */
export type Depth = 0 | 1 | 2;

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** A picture's place in the hero, in px from its top-left, and how it moves. */
export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: Depth;
  /** Unit vector from the words' centre to the slot's: the way it parts as the page scrolls. */
  out: [number, number];
}

/** Each depth: its share of its cell, how far it follows the mouse (px), how fast it parts on scroll (px a px), its drift (px). */
export const DEPTH = {
  size: [0.92, 0.76, 0.6] as const,
  mouse: [22, 13, 7] as const,
  scatter: [0.34, 0.22, 0.12] as const,
  drift: [10, 8, 6] as const,
};

/** Between a picture's slot and the words: more than its mouse shift and its drift together, so nothing reaches them. */
export const GAP = 44;
/** From the hero's edges. */
export const PAD = 16;
/** A side column narrower than this holds no pictures (the bands above and below the words do). */
export const MIN_SIDE = 140;
/** A band shorter than this holds none. */
export const MIN_BAND = 96;
/** A picture smaller than this on either side is left out. */
export const MIN_SLOT = 64;
export const MAX_SLOT = 340;

// The order cells fill in, and each one's depth, so three pictures already show the three depths
// and stand on both sides of the words.
// (Wide: each column has a near, a middle and a far one, the near ones at opposite ends.)
const DEPTH_ORDER: Depth[] = [0, 1, 2, 2, 1, 0, 2, 1];
// Where in its cell each picture sits (0 the cell's start, 1 its end): a scatter, not a grid.
const JX = [0.12, 0.82, 0.3, 0.7, 0.55, 0.2, 0.5, 0.45];
const JY = [0.2, 0.62, 0.85, 0.15, 0.5, 0.35, 0.6, 0.4];

const clampN = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** How many pictures a screen shows: a wide one up to eight (six on an older device), a phone four (three). */
export const maxPictures = (wide: boolean, low: boolean): number => (wide ? (low ? 6 : 8) : (low ? 3 : 4));

/** A rectangle by its corners as x/y/w/h, or null when it has no room. */
const cellOf = (x0: number, y0: number, x1: number, y1: number): Rect | null => (x1 - x0 >= MIN_SLOT && y1 - y0 >= MIN_SLOT ? { x0, y0, x1, y1 } : null);

/**
 * Where up to `n` pictures float in a hero of `box` (w x h) whose words stand
 * in `words`, below a bar that ends at `top`. A wide screen puts them in
 * columns beside the words (three rows each), then above and below them; a
 * narrow one in bands above and below the words. No slot comes within GAP of
 * the words, nor of `top`. Mirrored on a right-to-left page.
 */
export const placeFloating = (n: number, box: { w: number; h: number }, wordsIn: Rect, top: number, rtl = false): Slot[] => {
  const { w, h } = box;
  if (n <= 0 || w <= 0 || h <= 0) return [];
  // Worked out left to right; a right-to-left page is the mirror image.
  const words: Rect = rtl ? { x0: w - wordsIn.x1, y0: wordsIn.y0, x1: w - wordsIn.x0, y1: wordsIn.y1 } : wordsIn;
  // Below the bar by a gap too: a picture following the mouse or drifting never slips under it (its blur would redraw).
  const free: Rect = { x0: PAD, y0: Math.max(PAD, top + GAP), x1: w - PAD, y1: h - PAD };
  const startW = words.x0 - GAP - free.x0;
  const endW = free.x1 - (words.x1 + GAP);
  const wide = Math.min(startW, endW) >= MIN_SIDE;
  const above = cellOf(free.x0, free.y0, free.x1, words.y0 - GAP);
  const below = cellOf(free.x0, words.y1 + GAP, free.x1, free.y1);
  const cells: (Rect | null)[] = [];

  if (wide) {
    const rows = 3;
    const rowH = (free.y1 - free.y0) / rows;
    const col = (x0: number, x1: number, r: number) => cellOf(x0, free.y0 + r * rowH, x1, free.y0 + (r + 1) * rowH);
    const s = (r: number) => col(free.x0, words.x0 - GAP, r);
    const e = (r: number) => col(words.x1 + GAP, free.x1, r);
    // Above and below the words, only over their own width (the columns hold the sides).
    const mid = (band: Rect | null) => (band && band.y1 - band.y0 >= MIN_BAND ? cellOf(words.x0, band.y0, words.x1, band.y1) : null);
    cells.push(s(0), e(1), s(2), e(0), s(1), e(2), mid(above), mid(below));
  } else {
    // Bands across the whole width: two cells each on a phone, three on a wider screen.
    const k = free.x1 - free.x0 >= 620 ? 3 : 2;
    const split = (band: Rect | null): (Rect | null)[] => {
      if (!band || band.y1 - band.y0 < MIN_BAND) return Array.from({ length: k }, () => null);
      const cw = (band.x1 - band.x0) / k;
      return Array.from({ length: k }, (_, i) => cellOf(band.x0 + i * cw, band.y0, band.x0 + (i + 1) * cw, band.y1));
    };
    const t = split(above);
    const b = split(below);
    // Top start, bottom end, top end, bottom start, then the middles.
    cells.push(t[0], b[k - 1], t[k - 1], b[0]);
    if (k === 3) cells.push(t[1], b[1]);
  }

  const cx = (words.x0 + words.x1) / 2;
  const cy = (words.y0 + words.y1) / 2;
  const slots: Slot[] = [];
  cells.forEach((cell, i) => {
    if (!cell || slots.length >= n) return;
    const depth = DEPTH_ORDER[i % DEPTH_ORDER.length];
    const f = DEPTH.size[depth];
    const cw = cell.x1 - cell.x0;
    const ch = cell.y1 - cell.y0;
    const sw = Math.min(cw * f, MAX_SLOT);
    const sh = Math.min(ch * f, MAX_SLOT * 1.2);
    if (sw < MIN_SLOT || sh < MIN_SLOT) return;
    const x = cell.x0 + (cw - sw) * JX[i % JX.length];
    const y = cell.y0 + (ch - sh) * JY[i % JY.length];
    const sx = rtl ? w - x - sw : x;
    const centreX = rtl ? w - cx : cx;
    const dx = sx + sw / 2 - centreX;
    const dy = y + sh / 2 - cy;
    const len = Math.hypot(dx, dy) || 1;
    slots.push({ x: sx, y, w: sw, h: sh, depth, out: [dx / len, dy / len] });
  });
  return slots;
};

/** Is this a screen whose pictures stand beside the words (rather than above and below them)? */
export const isWide = (box: { w: number }, words: Rect): boolean =>
  Math.min(words.x0 - GAP - PAD, box.w - PAD - (words.x1 + GAP)) >= MIN_SIDE;

/** The mouse over the hero as -1..1 on each axis, 0 at the hero's centre. */
export const pointerOffset = (clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): [number, number] => {
  if (rect.width <= 0 || rect.height <= 0) return [0, 0];
  return [
    clampN(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
    clampN(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1),
  ];
};

/** The reference's easing (0.05 of the way a frame at 60 fps), the same at any frame rate. */
export const EASE = 0.075;
export const easeToward = (current: number, target: number, dtMs: number): number => {
  const k = 1 - Math.pow(1 - EASE, Math.max(0, Math.min(dtMs, 100)) / (1000 / 60));
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 0.0005 ? target : next;
};

/** How far a picture stands from its place: toward the mouse by its depth, and away from the words as the page scrolls. */
export const shiftOf = (slot: Pick<Slot, 'depth' | 'out'>, mouse: [number, number], scrolled: number): [number, number] => {
  const m = DEPTH.mouse[slot.depth];
  const s = Math.max(0, scrolled) * DEPTH.scatter[slot.depth];
  return [mouse[0] * m + slot.out[0] * s, mouse[1] * m + slot.out[1] * s];
};

/** A picture's idle drift on the compositor: its reach (px), its time (s) and its start (a negative delay, which iOS honours). */
export const driftOf = (index: number, depth: Depth): { x: number; y: number; t: number; delay: number } => {
  const reach = DEPTH.drift[depth];
  const t = 7 + ((index * 1.7) % 4);
  return {
    x: Math.round(reach * (index % 2 ? 0.8 : -0.8) * 10) / 10,
    y: reach,
    t: Math.round(t * 10) / 10,
    delay: -Math.round(((index * 1.3) % t) * 10) / 10,
  };
};

/** Before the hero is measured (a first paint, a test page): a desktop's box with the words in the middle. */
export const GUESS = { box: { w: 1280, h: 800 }, words: { x0: 352, y0: 230, x1: 928, y1: 610 }, top: 88 };
