// LT-758 (round 4) 'fan', after Animata's "Images Reveal" (MIT, (c) codse,
// codse/animata): the highlights' pictures as a fanned stack. The maths, pure
// and tested, apart from the section's own file (and small: About reads the
// minimum from here to decide between the fan and the tiles).

/** The fan needs three highlights with a picture; it shows six at most. */
export const FAN_MIN = 3;
export const FAN_MAX = 6;

/** The reference's tilts, in degrees, card by card (a sixth added in its manner). */
export const FAN_TILTS = [8, -15, -5, 10, -5, 12];

/** Card centres apart, in card widths: a little more overlap on a phone. */
export const FAN_STEP = { wide: 0.52, narrow: 0.42 };

/** A card's pose in the fan: its centre's offset from the middle, in card widths, and its tilt. */
export interface FanPose { k: number; r: number }

export interface FanLayout {
  /** A card's width (and height: they are square), in % of the stack's width. */
  size: number;
  /** The stack's height as a share of its width (room for the tilted cards and the lifted one). */
  height: number;
  poses: FanPose[];
}

const round = (v: number, d = 3): number => Number(v.toFixed(d));

/** How much wider and taller than itself a square turned by `deg` stands. */
export const turnedReach = (deg: number): number => {
  const a = (Math.abs(deg) * Math.PI) / 180;
  return Math.cos(a) + Math.sin(a);
};

/**
 * The stack for n cards (FAN_MIN to FAN_MAX): squares side by side, overlapping,
 * each turned by its tilt; the first in reading order on the reading side (the
 * right on a right-to-left page, where the tilts mirror too). Sized so the
 * turned cards stay inside the stack's box.
 */
export function fanLayout(n: number, narrow: boolean, rtl: boolean): FanLayout {
  const count = Math.max(1, Math.min(FAN_MAX, Math.floor(n)));
  const step = narrow ? FAN_STEP.narrow : FAN_STEP.wide;
  const side = rtl ? -1 : 1;
  const tilts = Array.from({ length: count }, (_, i) => FAN_TILTS[i % FAN_TILTS.length]);
  // The widest reach of a turned card past its own half width, in card widths.
  const reach = Math.max(...tilts.map(turnedReach));
  const span = (count - 1) * step + reach;
  // Never larger than about half the box (three cards would fill it edge to edge otherwise).
  const size = Math.min(46, 100 / span);
  const poses = tilts.map((tilt, i) => ({ k: round(side * (i - (count - 1) / 2) * step), r: side * tilt }));
  // Tall enough for the most turned card, and the chosen one lifted and grown a little.
  const height = round((size / 100) * (reach + 0.22), 4);
  return { size: round(size, 2), height, poses };
}

/** A highlight's picture: its own, else the site's pictures in turn (as the stack of pictures, LT-588). */
export const fanPictureOf = (own: string | undefined, pictures: readonly string[], i: number): string | undefined =>
  own || (pictures.length ? pictures[i % pictures.length] : undefined);

/** Whether the fan has enough to show: three of the first six highlights with a picture. */
export const canFan = (features: readonly { image?: string }[], pictures: readonly string[]): boolean =>
  features.slice(0, FAN_MAX).filter((f, i) => !!fanPictureOf(f.image, pictures, i)).length >= FAN_MIN;
