// LT-758 (round 5) 'beforeAfter', after Motion Primitives' "Image Comparison"
// (MIT, (c) ibelick, ibelick/motion-primitives): the maths and the pairs, pure and tested.

/** At most this many pairs (the server holds the same). */
export const PAIRS_MAX = 3;
/** Where the line rests: the middle. */
export const REST = 50;
/** A key moves the line this many percent. */
export const STEP = 5;
/** A finger moves this many pixels sideways before it takes the line (less is a tap). */
export const SLOP = 4;
/** Within this many percent of its own edge, a side's chip fades: the line has reached it. */
export const CHIP_EDGE = 18;

/** 0 to 100, one decimal; anything that is not a number is the middle. */
export const clampPercent = (value: number): number =>
  Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value)) * 10) / 10 : REST;

/**
 * How much of the frame the "before" picture shows with the line at `clientX`:
 * from the frame's left on a left-to-right page, from its right in Hebrew and
 * Arabic, where "before" sits on the right (the side a reader starts from, so
 * the two read in their order). A point past an edge counts as on it; null
 * while the frame has no width.
 */
export const percentAt = (clientX: number, box: { left: number; width: number }, rtl: boolean): number | null => {
  if (!(box.width > 0) || !Number.isFinite(clientX)) return null;
  const fromLeft = ((clientX - box.left) / box.width) * 100;
  return clampPercent(rtl ? 100 - fromLeft : fromLeft);
};

/**
 * The value a key moves the line to, or null for a key it does not answer.
 * The arrows move the line the way they point (so in Hebrew and Arabic "←"
 * gives "before" more room); up and down are more and less; Home and End its
 * two ends.
 */
export const keyStep = (key: string, value: number, rtl: boolean): number | null => {
  switch (key) {
    case 'ArrowRight': return clampPercent(value + (rtl ? -STEP : STEP));
    case 'ArrowLeft': return clampPercent(value + (rtl ? STEP : -STEP));
    case 'ArrowUp': return clampPercent(value + STEP);
    case 'ArrowDown': return clampPercent(value - STEP);
    case 'Home': return 0;
    case 'End': return 100;
    default: return null;
  }
};

/** The side whose chip the line has reached ('' while both are clear of it). */
export const chipNear = (value: number): '' | 'before' | 'after' =>
  value < CHIP_EDGE ? 'before' : value > 100 - CHIP_EDGE ? 'after' : '';

/** Where the line stands across the frame, from its left, in percent (the "before" side mirrored in RTL). */
export const lineFromLeft = (value: number, rtl: boolean): number => (rtl ? 100 - clampPercent(value) : clampPercent(value));

export interface DrawnPair {
  before: string;
  after: string;
  caption: string;
  /** Its place in the block's own pairs (the editor's paths), null for the gallery's two. */
  at: number | null;
  /** The gallery pictures' titles, for their names. */
  titles?: [string, string];
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * The pairs a block draws: its own, at most three, each with both pictures (in
 * the editor a pair still waiting for one too, so it can be picked there);
 * one made before them (`legacy`: the gallery's) draws the gallery's first two
 * pictures as its one pair, the pictures it always showed.
 */
export const pairsToDraw = (
  props: Record<string, unknown> | undefined,
  gallery: { url?: string; title?: string }[] | undefined,
  legacy: boolean,
  editing: boolean,
): DrawnPair[] => {
  const own = props?.pairs;
  if (Array.isArray(own)) {
    return own.slice(0, PAIRS_MAX).flatMap((raw, at) => {
      const p = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const pair = { before: text(p.before), after: text(p.after), caption: text(p.caption), at };
      return editing || (pair.before && pair.after) ? [pair] : [];
    });
  }
  if (!legacy) return [];
  const two = (gallery ?? []).filter((i) => text(i?.url)).slice(0, 2);
  return two.length === 2
    ? [{ before: text(two[0].url), after: text(two[1].url), caption: '', at: null, titles: [text(two[0].title), text(two[1].title)] }]
    : [];
};
