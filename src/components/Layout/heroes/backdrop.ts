import type { CSSProperties } from 'react';

/**
 * LT-758: the hero's backdrops behind the words: Kokonut UI's flowing lines
 * ('paths') and Pattern Craft's still patterns ('dots', 'grid', 'glow',
 * 'diagonal'). Both give way where the words stand, so the words keep the
 * contrast they have on the plain background (AA), and at the hero's top and
 * foot (the bar over it, the next section under it). Pure functions only.
 */

export type PatternKind = 'dots' | 'grid' | 'glow' | 'diagonal';

export interface Zone { x0: number; y0: number; x1: number; y1: number }
interface Box { left: number; top: number; width: number; height: number }

/** Clear of the words by this much, so no glyph's edge or descender meets a line. */
export const ZONE_PAD = 20;
/** From clear to full over this many px. */
export const ZONE_FADE = 72;

/**
 * Where the words stand inside the hero's box: the union of the boxes given
 * (each skipped when it has no size: a copy hidden at this width), padded and
 * kept inside the hero. Null when there are none (nothing laid out yet).
 */
export const wordsZone = (rects: Box[], box: Box, pad = ZONE_PAD): Zone | null => {
  const shown = rects.filter((r) => r.width > 0 && r.height > 0);
  if (!shown.length || box.width <= 0 || box.height <= 0) return null;
  const x0 = Math.min(...shown.map((r) => r.left)) - box.left - pad;
  const y0 = Math.min(...shown.map((r) => r.top)) - box.top - pad;
  const x1 = Math.max(...shown.map((r) => r.left + r.width)) - box.left + pad;
  const y1 = Math.max(...shown.map((r) => r.top + r.height)) - box.top + pad;
  return {
    x0: Math.max(0, Math.round(x0)),
    y0: Math.max(0, Math.round(y0)),
    x1: Math.min(Math.round(box.width), Math.round(x1)),
    y1: Math.min(Math.round(box.height), Math.round(y1)),
  };
};

export const sameZone = (a: Zone | null, b: Zone | null): boolean =>
  a === b || (!!a && !!b && a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1);

/**
 * A still pattern's mask: clear over the zone, full beyond `fade` px of it. Two
 * gradients, one across and one down, each clear over the zone's span; a mask's
 * layers are added by default, so only where both are clear (the zone) is clear.
 */
export const clearMask = (z: Zone, fade = ZONE_FADE): string =>
  `linear-gradient(to right, #000 ${z.x0 - fade}px, transparent ${z.x0}px, transparent ${z.x1}px, #000 ${z.x1 + fade}px), `
  + `linear-gradient(to bottom, #000 ${z.y0 - fade}px, transparent ${z.y0}px, transparent ${z.y1}px, #000 ${z.y1 + fade}px)`;

/** A mask as inline style, the -webkit- copy first (Chrome before 120 and Safari read only that one). */
export const maskStyle = (image: string): CSSProperties => ({
  WebkitMaskImage: image,
  maskImage: image,
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
});

/**
 * The glow's mask: an oval clear over the zone (it reaches the zone's corners)
 * fading out to twice as far, so the soft light parts round the words rather
 * than show a box cut out of it.
 */
export const ovalMask = (z: Zone): string => {
  const rx = Math.max(1, Math.ceil(((z.x1 - z.x0) / 2) * Math.SQRT2));
  const ry = Math.max(1, Math.ceil(((z.y1 - z.y0) / 2) * Math.SQRT2));
  return `radial-gradient(ellipse ${rx}px ${ry}px at ${Math.round((z.x0 + z.x1) / 2)}px ${Math.round((z.y0 + z.y1) / 2)}px, transparent 0, transparent 100%, #000 170%)`;
};

/** Where the glow shines from, across the hero: over centred words the middle, else the side away from them. */
export const glowAt = (z: Zone, width: number): string => {
  if (width <= 0) return '50%';
  const c = (z.x0 + z.x1) / 2 / width;
  return c < 0.4 ? '78%' : c > 0.6 ? '22%' : '50%';
};

/**
 * The flowing lines' veil over the words (they move, so no mask over them: a
 * mask over motion is drawn again every frame): a still box over the zone,
 * `fade` px wider on each side, painted in the hero's own background
 * (`--lt-veil`, HeroPaths.css) and soft on all four edges (its paint fades
 * across, its mask fades down: the two multiply).
 */
export const zoneVeil = (z: Zone, fade = ZONE_FADE): CSSProperties => ({
  left: z.x0 - fade,
  top: z.y0 - fade,
  width: z.x1 - z.x0 + 2 * fade,
  height: z.y1 - z.y0 + 2 * fade,
  backgroundImage: `linear-gradient(to right, transparent 0, var(--lt-veil) ${fade}px, var(--lt-veil) calc(100% - ${fade}px), transparent 100%)`,
  ...maskStyle(`linear-gradient(to bottom, transparent 0, #000 ${fade}px, #000 calc(100% - ${fade}px), transparent 100%)`),
});

/**
 * Pattern Craft's four (MIT, megh-bari/pattern-craft), by the class that paints
 * each in HeroPattern.css: CSS gradients in the site's own tokens (the text
 * colour for the lines and dots, the site's colour for the glow), light and dark.
 */
export const PATTERN_CLASS: Record<PatternKind, string> = {
  dots: 'lt-pat-dots',
  grid: 'lt-pat-grid',
  glow: 'lt-pat-glow',
  diagonal: 'lt-pat-diagonal',
};

// ── Kokonut UI's flowing lines ("Background Paths" v2, MIT, (c) 2025 kokonutUI,
// kokonut-labs/kokonutui components/kokonutui/background-paths.tsx) ──────────────
// The reference redraws a canvas every frame; here the lines are drawn once (its
// ribbon at one moment: its lineY maths and midpoint curves) and each depth's
// layer drifts on the compositor instead.

export interface RibbonLayer {
  /** Stroke width, px. */
  width: number;
  opacity: number;
  /** Phase offset, so the layers don't sit on top of each other. */
  phase: number;
  /** Flow speed relative to the others (the reference's; here it sets each layer's moment). */
  pace: number;
}

/** The reference's three depths, far to near. */
export const RIBBON_LAYERS: readonly RibbonLayer[] = [
  { width: 1, opacity: 0.16, phase: 0.6, pace: 0.7 },
  { width: 1.25, opacity: 0.26, phase: 0.3, pace: 0.85 },
  { width: 1.5, opacity: 0.4, phase: 0, pace: 1 },
];

/** How far past the hero each layer reaches, so its drift never shows an end. */
export const OVERSCAN = { x: 0.12, y: 0.16 };

/**
 * The reference's line height: line `s` (-0.5 to 0.5 across the ribbon) at `u`
 * (0 to 1 along it). The ribbon turns over where `twist` crosses zero.
 */
export const ribbonY = (s: number, u: number, layer: RibbonLayer, time: number, w: number, h: number, slope: number, spread: number): number => {
  // On tall, narrow screens a full-height ribbon turns too steeply to read (the reference's cap).
  const band = Math.min(h, w * 1.1);
  const t = time * layer.pace;
  const x = u * w;
  const center = h * 0.5 + slope * (x - w / 2) + band * 0.1 * Math.sin(Math.PI * 2 * (0.75 * u + 0.1) + layer.phase + t * 0.35);
  const turn = 0.22 + 0.09 * Math.sin(t * 0.21 + layer.phase);
  const breathe = 0.3 * Math.sin(t * 0.5 + s * 4 + layer.phase);
  const twist = Math.cos(Math.PI * (u - turn) + s * (0.6 + breathe) + layer.phase);
  return center + s * spread * band * twist;
};

export interface RibbonLine { d: string; opacity: number }

const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Each layer's lines as SVG paths in the hero's px (a layer's box reaches
 * OVERSCAN past the hero on every side, the lines a little further): `perLayer`
 * lines a layer, the reference's midpoint curves through `samples` points, the
 * ribbon's edges fainter than its middle. Mirrored on a right-to-left page.
 */
export const ribbonPaths = (
  w: number,
  h: number,
  opts: { layers: number[]; perLayer: number; time?: number; angle?: number; spread?: number; samples?: number; rtl?: boolean },
): RibbonLine[][] => {
  const { layers, perLayer, time = 40, angle = -8, spread = 1, samples = 48, rtl = false } = opts;
  if (w <= 0 || h <= 0) return layers.map(() => []);
  const slope = Math.tan((angle * Math.PI) / 180);
  const reach = OVERSCAN.x + 0.04;
  return layers.map((li) => {
    const layer = RIBBON_LAYERS[li];
    const lines: RibbonLine[] = [];
    for (let i = 0; i < perLayer; i++) {
      const s = perLayer === 1 ? 0 : i / (perLayer - 1) - 0.5;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let k = 0; k <= samples; k++) {
        const u = -reach + (k / samples) * (1 + reach * 2);
        const x = u * w;
        xs.push(rtl ? w - x : x);
        ys.push(ribbonY(s, u, layer, time, w, h, slope, spread));
      }
      let d = `M${r1(xs[0])} ${r1(ys[0])}`;
      for (let k = 1; k < samples; k++) {
        d += `Q${r1(xs[k])} ${r1(ys[k])} ${r1((xs[k] + xs[k + 1]) / 2)} ${r1((ys[k] + ys[k + 1]) / 2)}`;
      }
      d += `L${r1(xs[samples])} ${r1(ys[samples])}`;
      lines.push({ d, opacity: Math.round(layer.opacity * (0.45 + 0.55 * (1 - Math.abs(s) * 2)) * 1000) / 1000 });
    }
    return lines;
  });
};

/** Each layer's slow drift on the compositor (CSS variables for HeroPaths.css), the near one the widest and quickest. */
export const RIBBON_DRIFT: readonly { x: string; y: string; k: string; t: string; d: string }[] = [
  { x: '1.6%', y: '1.4%', k: '0.8deg', t: '34s', d: '-11s' },
  { x: '-2.4%', y: '-1.8%', k: '-1.1deg', t: '27s', d: '-4s' },
  { x: '3.2%', y: '2.2%', k: '1.4deg', t: '21s', d: '-15s' },
];

/** How many lines a layer, and which layers: an older device draws two depths of fewer lines. */
export const ribbonPlan = (low: boolean): { layers: number[]; perLayer: number } =>
  (low ? { layers: [1, 2], perLayer: 9 } : { layers: [0, 1, 2], perLayer: 14 });
