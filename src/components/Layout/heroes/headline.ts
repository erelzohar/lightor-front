// LT-758 (round 2, Erel's picks): how the hero's main title moves (`design.headlineMotion`).
// The rules and the maths, pure and tested, apart from the part that draws them
// (HeadlineMotion.tsx), so the hero and the parts list can ask without loading it (LT-603).
import type { HeadlineMotion } from '../../../models/DesignConfig';
import type { WebsiteConfig } from '../../../models/WebsiteConfig';
import { marqueeOf } from '../curtain';

export const HEADLINE_MOTIONS: readonly HeadlineMotion[] = ['none', 'rotate', 'highlight', 'wordfade'];

/** A stored value as one the site draws: anything else (an older payload, a model's invention) is the plain title. */
export const headlineMotionOf = (value: unknown): HeadlineMotion =>
  typeof value === 'string' && (HEADLINE_MOTIONS as readonly string[]).includes(value) ? (value as HeadlineMotion) : 'none';

/**
 * The heroes whose own title treatment an effect would spoil, and the effects
 * each still draws. The pendulum fits each face's headline to one line by
 * measuring it, and wipes between two faces: none of them. The fan already
 * colours its subtitle's second half and raises its words out of a blur on
 * arrival: only the rotating line under them.
 */
const OWN_TITLES: Record<string, readonly HeadlineMotion[]> = {
  pendulum: [],
  fan: ['rotate'],
};

/** The motion a hero draws: its own rules, and a rotating line needs two items or more. */
export const headlineFor = (heroLayout: string, motion: HeadlineMotion, items: number): HeadlineMotion => {
  if (motion === 'none') return 'none';
  const own = OWN_TITLES[heroLayout];
  if (own && !own.includes(motion)) return 'none';
  if (motion === 'rotate' && items < 2) return 'none';
  return motion;
};

/** A line's words, split at its spaces: never inside a word (Arabic letters join). */
export const splitWords = (text: string | null | undefined): string[] =>
  (text ?? '').trim().split(/\s+/).filter(Boolean);

/** A word's letters, its punctuation and symbols aside. */
const lettersOf = (word: string): number => [...word.replace(/[\p{P}\p{S}]/gu, '')].length;

/** A last word this short takes the word before it under the marker too. */
export const SHORT_WORD = 3;

/**
 * The title as [the words before, the words the marker goes under]: its last
 * word, or its last two when the last is short ("בעבודת יד", "Studio Ora").
 */
export const markedTail = (text: string | null | undefined): [head: string, tail: string] => {
  const words = splitWords(text);
  if (!words.length) return ['', ''];
  const take = words.length > 1 && lettersOf(words[words.length - 1]) <= SHORT_WORD ? 2 : 1;
  return [words.slice(0, -take).join(' '), words.slice(-take).join(' ')];
};

/** A number in [0, 1) from a text: each title's marker wobbles its own way, the same title always the same. */
export const seedOf = (text: string): number => {
  let h = 7;
  for (const ch of text) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  return h / 9973;
};

/** The marker's box (an SVG viewBox), stretched under the words. */
export const MARKER_BOX = { w: 100, h: 20 } as const;

export interface Marker {
  /** The stroke, from the reading start to its end. */
  d: string;
  /** Its length in the box's units (for drawing it once with a dash). */
  length: number;
}

type Pt = [number, number];
const r2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * A hand-drawn marker stroke (Magic UI's "Highlighter" draws one with
 * rough-notation; here our own path): across the box from the reading start,
 * rising a little along the way, with a slow wave and a faint tremble. A
 * right-to-left page gets it mirrored, so it starts on the right.
 */
export const markerPath = (rtl: boolean, seed = 0): Marker => {
  const phase = seed * Math.PI * 2;
  const n = 10;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = 3 + 94 * t;
    const y = 12 - 2.2 * t + 1.3 * Math.sin(phase + t * 5.2) + 0.5 * Math.sin(phase * 1.7 + t * 13.7);
    pts.push([rtl ? MARKER_BOX.w - x : x, y]);
  }
  // Catmull-Rom through the points, as cubic curves; the length by sampling each curve.
  let d = `M${r2(pts[0][0])} ${r2(pts[0][1])}`;
  let length = 0;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? pts[i + 1];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${r2(c1[0])} ${r2(c1[1])} ${r2(c2[0])} ${r2(c2[1])} ${r2(p2[0])} ${r2(p2[1])}`;
    let prev = p1;
    for (let s = 1; s <= 8; s++) {
      const t = s / 8;
      const u = 1 - t;
      const at: Pt = [
        u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0],
        u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1],
      ];
      length += Math.hypot(at[0] - prev[0], at[1] - prev[1]);
      prev = at;
    }
  }
  return { d, length: r2(length) };
};

/**
 * When each word of the headline starts to enter (seconds), in reading order:
 * a short pause for the hero itself, then a step per word, quicker for a long
 * headline, so the last word starts within about a second and a half.
 */
export const fadeDelay = (index: number, total: number): number => {
  const step = Math.min(0.12, Math.max(0.06, 1.1 / Math.max(1, total)));
  return Math.round((0.2 + Math.max(0, index) * step) * 1000) / 1000;
};

/** How long the rotating line holds each item (ms), its entrance included. */
export const ROTATE_HOLD_MS = 2600;

/**
 * The rotating line's items: the services' names, else the products', else the
 * highlights' titles, each once (the curtain marquee's order and cleaning,
 * LT-744), the first of them with two or more: a business with one service
 * turns through its highlights. None with two leaves nothing to rotate: the
 * hero then draws the plain title.
 */
export const headlineItemsOf = (config: Pick<WebsiteConfig, 'appointmentTypes' | 'products' | 'components'> | null | undefined): string[] => {
  const lists = [
    (config?.appointmentTypes ?? []).map((a) => a?.name),
    (config?.products?.items ?? []).map((p) => p?.name),
    (config?.components?.about?.features ?? []).map((f) => f?.title),
  ];
  for (const list of lists) {
    const items = marqueeOf(list, [], []);
    if (items.length >= 2) return items;
  }
  return [];
};
