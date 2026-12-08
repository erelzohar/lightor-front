// LT-758 (round 4) 'tilt', after Motion Primitives' "Tilt" (MIT, (c) ibelick,
// ibelick/motion-primitives): the maths, pure and tested.

/** At most this many degrees each way (the reference goes to 15; a few degrees here). */
export const TILT_MAX = 8;

const clampHalf = (v: number): number => (Number.isFinite(v) ? Math.min(0.5, Math.max(-0.5, v)) : 0);

/**
 * The turn of a tile for a pointer at (x, y), each from -0.5 to 0.5 across the
 * tile (0, 0 its middle), as the reference turns it: the edge nearest the
 * pointer comes toward the viewer. A pointer past the edge counts as on it.
 */
export function tiltOf(x: number, y: number, max = TILT_MAX): { rx: number; ry: number } {
  const rx = 2 * max * clampHalf(y);
  const ry = -2 * max * clampHalf(x);
  // Two decimals, and never a negative zero in the style.
  return { rx: Number(rx.toFixed(2)) + 0, ry: Number(ry.toFixed(2)) + 0 };
}

/** The style for that turn: a perspective of its own, so each tile turns about its middle. */
export const tiltTransform = ({ rx, ry }: { rx: number; ry: number }): string =>
  `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg)`;
