import { blendOver, contrastRatio, ensureReadable } from '../../services/contrast';

// LT-765: the colours of the colour cards ('cards', the stats' second look), after shadcnui-blocks'
// stats-06 (blue-50, green-50, red-50, amber-50, purple-50 cards; -500/15 with -400/30 borders in dark
// mode), worked out from the site's own colour so they belong to it: the first card in the site's hue,
// then its neighbours 60 degrees either side and a fourth a third of the way round. Light: a pale tint
// with a deeper line, the icon in the hue's middle shade and the figure in its deep one. Dark: the hue
// at 15% over the section with a 30% line, a light icon and a near-white figure. The maths is OKLCH (the
// shades of every hue look equally light) written out to plain hex and rgba: no color-mix() nor relative
// colours, which older phones (a Chrome 90 WebView) do not know. Every figure and label is checked
// against its card for WCAG AA (4.5:1) and darkened or lightened until it passes.

/** The palette fields the cards read (WebsiteConfig `pallete`). */
export interface TintPalette {
  colorPrimary: string;
  colorPrimaryDark: string;
  colorLightBg: string;
  colorLightSurface: string;
  colorLightText: string;
  colorDarkBg: string;
  colorDarkSurface: string;
  colorDarkText: string;
}

/** One card's colours in one mode: its fill and line (dark: translucent), icon, figure, label. */
export interface TintSide { bg: string; line: string; icon: string; ink: string; label: string }
export interface StatTint {
  hue: number;
  light: TintSide;
  dark: TintSide;
  /** The fills as the eye gets them (dark: over the section), what the text was checked against. */
  seen: { light: string; dark: string };
}

// ── OKLCH (Björn Ottosson's OKLab, in polar form) ───────────────────────

type Rgb = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const parse = (hex: string): Rgb | null => {
  const h = (hex || '').replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
};
const hexOf = (rgb: Rgb): string => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

export interface Oklch { L: number; C: number; h: number }

export const oklchOf = (hex: string): Oklch | null => {
  const rgb = parse(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
};

const linearOf = (L: number, C: number, h: number): Rgb => {
  const A = C * Math.cos((h * Math.PI) / 180);
  const B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

/** An OKLCH colour as hex; out of the screen's range, its chroma is cut until it fits (hue and lightness kept). */
export const hexOfOklch = (L: number, C: number, h: number): string => {
  const fits = (c: number) => linearOf(L, c, h).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  let c = C;
  if (!fits(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid; else hi = mid;
    }
    c = lo;
  }
  return hexOf(linearOf(L, c, h).map(toGamma) as Rgb);
};

const rgba = (hex: string, alpha: number): string => {
  const rgb = parse(hex) ?? [0.5, 0.5, 0.5];
  return `rgba(${rgb.map((v) => Math.round(v * 255)).join(', ')}, ${alpha})`;
};

// ── The cards' hues ─────────────────────────────────────────────────────

/** From the site's hue, in card order: itself, its neighbours either side, a third of the way round. */
export const HUE_STEPS = [0, 60, -60, 120];
/** Below this chroma a colour has no hue to speak of (black, white, greys). */
const GREY = 0.035;

/** Yellows between amber and lime turn olive in a deep shade: a neighbour's hue there moves to the nearer edge. */
const awayFromOlive = (h: number): number => (h > 85 && h < 125 ? (h < 105 ? 80 : 130) : h);

/** The hue to start from, and how colourful the cards may be (0 to 1, the site's own colourfulness). */
const startOf = (main: string, others: string[]): { h: number; k: number; grey: boolean } => {
  const own = oklchOf(main);
  if (own && own.C >= GREY) return { h: own.h, k: Math.min(1, own.C / 0.2), grey: false };
  // A black or grey site: its warmest hint of colour (its background, its text), the cards nearly grey too.
  const hint = others.map(oklchOf).filter((c): c is Oklch => !!c).sort((a, b) => b.C - a.C)[0];
  return { h: hint && hint.C > 0.005 ? hint.h : 60, k: 0, grey: true };
};

const readable = (fg: string, bg: string) => (contrastRatio(fg, bg) >= 4.5 ? fg : ensureReadable(fg, bg, 4.5));

/**
 * The colours of `count` cards on a section of `tone` (what the dark cards are seen over). Pure and
 * deterministic: the same palette always gives the same cards.
 */
export const statTints = (palette: TintPalette, count: number, tone: 'bg' | 'surface' = 'surface'): StatTint[] => {
  const light = startOf(palette.colorPrimary, [palette.colorPrimaryDark, palette.colorLightBg, palette.colorLightText]);
  const darkOwn = oklchOf(palette.colorPrimaryDark);
  // Dark mode follows the site's dark colour when it has a hue of its own.
  const dark = darkOwn && darkOwn.C >= GREY ? { h: darkOwn.h, k: Math.min(1, darkOwn.C / 0.2), grey: false } : light;
  const behind = tone === 'bg' ? palette.colorDarkBg : palette.colorDarkSurface;
  return Array.from({ length: count }, (_, i) => {
    const step = HUE_STEPS[i % HUE_STEPS.length];
    // The site's own hue stays as it is; the others keep out of the olive yellows.
    const turn = (h: number) => (step === 0 ? h : awayFromOlive((h + step + 360) % 360));
    const hl = turn(light.h);
    const hd = turn(dark.h);
    const kl = light.k;
    const kd = dark.k;
    // Light: opaque pale fill, a deeper line, the middle shade for the icon, the deep one for the figure.
    const bgL = hexOfOklch(0.968, light.grey ? 0.012 : 0.014 + 0.03 * kl, hl);
    const lightSide: TintSide = {
      bg: bgL,
      line: hexOfOklch(0.9, light.grey ? 0.02 : 0.032 + 0.05 * kl, hl),
      icon: hexOfOklch(0.6, light.grey ? 0.06 : 0.1 + 0.08 * kl, hl),
      ink: readable(hexOfOklch(0.38, light.grey ? 0.04 : 0.06 + 0.07 * kl, hl), bgL),
      label: readable(blendOver(palette.colorLightText, bgL, 0.8), bgL),
    };
    // Dark: the hue at 15% over the section, its line at 30%, a light icon, a near-white figure.
    const fillD = hexOfOklch(0.62, dark.grey ? 0.05 : 0.08 + 0.05 * kd, hd);
    const seenD = blendOver(fillD, behind, 0.15);
    const darkSide: TintSide = {
      bg: rgba(fillD, 0.15),
      line: rgba(hexOfOklch(0.72, dark.grey ? 0.05 : 0.08 + 0.05 * kd, hd), 0.3),
      icon: hexOfOklch(0.8, dark.grey ? 0.05 : 0.07 + 0.05 * kd, hd),
      ink: readable(hexOfOklch(0.94, dark.grey ? 0.01 : 0.035, hd), seenD),
      label: readable(blendOver(palette.colorDarkText, seenD, 0.78), seenD),
    };
    return { hue: hl, light: lightSide, dark: darkSide, seen: { light: bgL, dark: seenD } };
  });
};
