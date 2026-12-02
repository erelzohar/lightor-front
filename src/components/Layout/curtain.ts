// LT-744 'curtain' (Erel's CinematicFooter, "סוג חדש של footer"): the footer's
// maths, pure and tested, apart from its own file.

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Whether the footer may stay fixed under the page and be uncovered as the page
 * scrolls off it (the curtain): only when it fits the screen whole and the page
 * is long enough to scroll it into place. Otherwise it is an ordinary footer in
 * the page's flow, and nothing of it is ever cut.
 */
export function curtainFits(o: { footer: number; screen: number; page: number }): boolean {
  return o.footer > 0 && o.screen > 0 && o.footer <= o.screen - 8 && o.page >= o.screen + 1;
}

/** How much of the footer is in view: 0 as it enters, 1 once all of it (or a screenful) is. */
export function revealOf(top: number, height: number, screen: number): number {
  if (!(screen > 0) || !(height > 0)) return 1;
  return clamp((screen - top) / Math.min(height, screen));
}

export interface Rise {
  /** The giant word: from 80% and a tenth of a screen low, to its place. */
  word: { y: number; scale: number; opacity: number };
  /** The big line, then the buttons: from 50px low and clear, to their place. */
  line: { y: number; opacity: number };
  pills: { y: number; opacity: number };
}

/** Where the footer's parts are at reveal `f` (0 to 1), on a screen `screen` tall. */
export function riseAt(f: number, screen: number): Rise {
  const w = smooth(clamp((f - 0.15) / 0.75));
  const l = smooth(clamp((f - 0.35) / 0.55));
  const p = smooth(clamp((f - 0.45) / 0.5));
  return {
    word: { y: (1 - w) * 0.1 * screen, scale: 0.8 + 0.2 * w, opacity: w },
    line: { y: (1 - l) * 50, opacity: l },
    pills: { y: (1 - p) * 50, opacity: p },
  };
}

/** The giant word's size: as wide as the footer allows on one line, within [min, max]. */
export function wordSize(widthAt100: number, avail: number, o: { min: number; max: number }): number {
  if (!(widthAt100 > 0) || !(avail > 0)) return o.min;
  return Math.max(o.min, Math.min(o.max, Math.floor((100 * avail) / widthAt100)));
}

/** The marquee's words: the services, else the products, else the highlights; none, no marquee. */
export function marqueeOf(services: (string | undefined)[], products: (string | undefined)[], highlights: (string | undefined)[]): string[] {
  const clean = (list: (string | undefined)[]) => [...new Set(list.map((s) => (s ?? '').trim()).filter(Boolean))];
  for (const list of [services, products, highlights]) {
    const words = clean(list);
    if (words.length) return words.slice(0, 12);
  }
  return [];
}

/** A pill drawn toward the pointer, a little (the reference's magnetic buttons, without the tilt). */
export function pullOf(dx: number, dy: number, w: number, h: number): { x: number; y: number } {
  const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
  return { x: lim(dx * 0.3, w * 0.25), y: lim(dy * 0.3, h * 0.35) };
}
