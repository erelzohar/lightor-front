// LT-765: how large the stats block's figures can be and still fit their columns, and how its looks lay
// them out. A figure never wraps and is never cut (Erel, LT-510): it is set smaller when it is long, and a
// look takes fewer columns before its figures get too small. The size is CSS that follows the screen's
// width (vw, capped by the section's own width): no container units, which older phones lack.

/** One stats item as the owner wrote it (the stats block's `props.items`). */
export interface StatRow { value: string; label: string }

/**
 * How wide each kind of character is, in em, at the sites' display faces' widest (measured on all twelve
 * families and their Hebrew faces at weight 600 with even-width digits: Montserrat's digits, Anton's
 * percent, Miriam Libre's shekel; the words figures carry, "since", "desde", "מאז", "שנה", "أكثر من").
 * Summed, a figure's width is overestimated, so a figure sized by it fits its column; the cells' own
 * padding is room to spare for a rare wider word.
 */
const CHAR_EM: [RegExp, number][] = [
  [/[0-9]/, 0.7],
  [/[٠-٩۰-۹]/, 0.56],
  [/[%‰]/, 1.06],
  [/₪/, 1.12],
  [/[€£¥]/, 0.8],
  [/[$+\-−–=×]/, 0.68],
  [/[,.'’·:]/, 0.36],
  [/[٬٫]/, 0.53],
  [/[/\\|]/, 0.66],
  [/\s/, 0.3],
  [/[A-Z]/, 0.9],
  [/[a-z]/, 0.66],
  [/[֐-׿]/, 0.64],
  [/[؀-ۿ]/, 0.62],
];
const OTHER_EM = 0.8;

/** A figure's width in em ("1,200" is 3.16), at least that of the editor's '00'. */
export const figureEm = (value: string): number => {
  const chars = [...(value || '00')];
  const em = chars.reduce((sum, ch) => sum + (CHAR_EM.find(([re]) => re.test(ch))?.[1] ?? OTHER_EM), 0);
  return Math.max(1.4, Math.round(em * 1000) / 1000);
};

/** The widest of a section's figures, in em. */
export const widestFigure = (values: string[]): number => Math.max(...values.map(figureEm), 1.4);

/** A row's geometry at one width: its columns, the section's cap, and what paddings, borders and gaps take. */
export interface FitRow {
  cols: number;
  /** The section's width cap, px (min(100vw, cap)). */
  cap: number;
  /** What the row's paddings, borders and gaps take from that width, px, all columns together. */
  fixed: number;
}

/** The figure size in px at a screen `width` for a figure `em` wide (what the CSS below gives there). */
export const fitPx = (width: number, em: number, row: FitRow, maxRem: number): number =>
  Math.min(maxRem * 16, (Math.min(width, row.cap) - row.fixed) / (row.cols * em));

const round = (n: number) => Math.round(n * 100) / 100;
/** One column's fit as CSS. */
const fitTerm = (em: number, row: FitRow): string =>
  `calc((min(100vw, ${row.cap}px) - ${round(row.fixed)}px) / ${(row.cols * em).toFixed(3)})`;

/** The same as CSS: as large as `maxRem`, never wider than the figure's column. */
export const fitFont = (em: number, row: FitRow, maxRem: number): string => `min(${maxRem}rem, ${fitTerm(em, row)})`;

/** Below this a figure reads as small print: a look takes fewer columns first. */
export const MIN_FIGURE_PX = 20;

/**
 * The widths a look is laid out for: a phone (375 px, where the columns are decided: a 360 px phone draws
 * the same figures a little smaller, still whole), then Tailwind's sm and md.
 */
export type Width = 'base' | 'sm' | 'md';
export const WIDTHS: Record<Width, number> = { base: 375, sm: 640, md: 768 };

/** The page's side padding (px-4); a desktop scrollbar takes part of 100vw. */
const PAGE = 32;
const SCROLLBAR = 16;

// ── The band ('band', the stats' first look) ─────────────────────────────

/** The band's columns at one width; `last` spans the row (three as two over one). */
export interface BandRow { cols: number; last: boolean }

/** Paddings: the card's at each width, each cell's sides (px-3) with its divider. */
const BAND_PAD: Record<Width, number> = { base: 12, sm: 16, md: 24 };
const BAND_CELL = 24 + 1;
/** The band's width cap: two figures sit closer together (max-w-3xl), three and four in max-w-5xl. */
export const bandCap = (n: number): number => (n <= 2 ? 768 : 1024);
/** Its figures' largest size at each width, rem. */
export const BAND_MAX: Record<Width, number> = { base: 2.25, sm: 2.5, md: 3 };
/** Four in a row on a phone only for short figures (about three digits: "4.9", "12", "80"). */
export const BAND_FOUR_ON_PHONE_EM = 2.2;

export const bandFit = (n: number, cols: number, width: Width): FitRow => ({
  cols,
  cap: bandCap(n),
  fixed: PAGE + 2 + 2 * BAND_PAD[width] + cols * BAND_CELL + (width === 'md' ? SCROLLBAR : 0),
});

/**
 * The band's rows at each width. One row while the figures stay large enough: two figures side by side,
 * three in a row (two over one when long), four in a row (two by two on a phone unless every figure is
 * short). A figure too long for any of that stands one under another.
 */
export const bandRows = (n: number, em: number): Record<Width, BandRow> => {
  const options: BandRow[] = n <= 1 ? [{ cols: 1, last: false }]
    : n === 2 ? [{ cols: 2, last: false }, { cols: 1, last: false }]
      : n === 3 ? [{ cols: 3, last: false }, { cols: 2, last: true }, { cols: 1, last: false }]
        : [{ cols: 4, last: false }, { cols: 2, last: false }, { cols: 1, last: false }];
  const pick = (width: Width): BandRow => options.find((o) => {
    if (n === 4 && o.cols === 4 && width === 'base' && em > BAND_FOUR_ON_PHONE_EM) return false;
    return o.cols === 1 || fitPx(WIDTHS[width], em, bandFit(n, o.cols, width), BAND_MAX[width]) >= MIN_FIGURE_PX;
  }) ?? options[options.length - 1];
  return { base: pick('base'), sm: pick('sm'), md: pick('md') };
};

/** The band's figure size at a width as CSS (every figure the same size: the widest one fits). */
export const bandFigureCss = (n: number, em: number, row: BandRow, width: Width): string =>
  fitFont(em, bandFit(n, row.cols, width), BAND_MAX[width]);

/** Where one cell sits in a row of `cols` (its divider at its start, its line above it, the row it spans). */
export const bandCell = (i: number, n: number, row: BandRow): { start: boolean; top: boolean; span: boolean } => {
  const span = row.last && i === n - 1;
  return { start: !span && i % row.cols !== 0, top: i >= row.cols, span };
};

// ── The colour cards ('cards', the stats' second look) ───────────────────

/** A section's shape: its count, and 'p' when one card carries the site's picture. */
export type CardsShape = '1' | '2' | '2p' | '3' | '3p' | '4' | '4p';
export type CardsWidth = Width | 'lg';
/** Where each card goes in its shape (StatsCards.css names the areas); 't' is the picture's card. */
export const CARD_AREAS: Record<CardsShape, string[]> = {
  1: ['a'], 2: ['a', 'b'], '2p': ['a', 't'], 3: ['a', 'b', 'c'], '3p': ['a', 'b', 't'], 4: ['a', 'b', 'c', 'd'], '4p': ['a', 'b', 't', 'd'],
};
/** The section's width cap for each shape, px (max-w-3xl, 4xl, 5xl). */
export const CARDS_CAP: Record<CardsShape, number> = { 1: 768, 2: 768, '2p': 896, 3: 1024, '3p': 896, 4: 1024, '4p': 1024 };

/**
 * Each shape at each width, as StatsCards.css lays it out: the grid's columns, and per card the columns
 * it spans and whether its icon stands beside its words (a card alone across its row). The picture's
 * card beside its picture (two cards, from md) has about one column for its words.
 */
interface Grid { cols: number; span: number[]; beside: boolean[] }
const g = (cols: number, span: number[], beside: boolean[] = span.map(() => false)): Grid => ({ cols, span, beside });
const CARDS_GRID: Record<CardsShape, Record<CardsWidth, Grid>> = {
  1: { base: g(1, [1]), sm: g(1, [1]), md: g(1, [1]), lg: g(1, [1]) },
  2: { base: g(2, [1, 1]), sm: g(2, [1, 1]), md: g(2, [1, 1]), lg: g(2, [1, 1]) },
  '2p': { base: g(1, [1, 1], [true, false]), sm: g(1, [1, 1], [true, false]), md: g(3, [1, 1]), lg: g(3, [1, 1]) },
  3: { base: g(2, [1, 1, 2], [false, false, true]), sm: g(2, [1, 1, 2], [false, false, true]), md: g(3, [1, 1, 1]), lg: g(3, [1, 1, 1]) },
  '3p': { base: g(2, [1, 1, 2]), sm: g(2, [1, 1, 2]), md: g(2, [1, 1, 1]), lg: g(2, [1, 1, 1]) },
  4: { base: g(2, [1, 1, 1, 1]), sm: g(2, [1, 1, 1, 1]), md: g(2, [1, 1, 1, 1]), lg: g(4, [1, 1, 1, 1]) },
  '4p': { base: g(2, [1, 1, 2, 2], [false, false, false, true]), sm: g(2, [1, 1, 2, 2], [false, false, false, true]), md: g(3, [1, 1, 1, 2], [false, false, false, true]), lg: g(3, [1, 1, 1, 2], [false, false, false, true]) },
};
/** On a phone, figures too long for two cards side by side: one card under another, each icon beside its words. */
const stacked = (n: number): Grid => g(1, Array(n).fill(1), Array(n).fill(true));

/** A card's padding and the gap between cards, px, at each width (p-5 / sm:p-6, gap-3 / sm:gap-4). */
const CARD_PAD: Record<CardsWidth, number> = { base: 20, sm: 24, md: 24, lg: 24 };
const CARD_GAP: Record<CardsWidth, number> = { base: 12, sm: 16, md: 16, lg: 16 };
/** Their figures' largest size at each width, rem (the reference's text-5xl on a computer). */
export const CARDS_MAX: Record<CardsWidth, number> = { base: 2.25, sm: 2.5, md: 3, lg: 3 };
export const CARDS_WIDTHS: Record<CardsWidth, number> = { ...WIDTHS, lg: 1024 };
/** An icon beside the words: the icon (h-8) and its space (me-4). */
const ICON_BESIDE = 32 + 16;

/**
 * One card's room as a row: a card spanning `span` of `cols` columns has span/cols of the section's width,
 * less its share of the gaps, its padding, border and an icon beside its words.
 */
const cardRow = (shape: CardsShape, width: CardsWidth, grid: Grid, i: number): FitRow => {
  const { cols } = grid;
  const span = grid.span[i] ?? 1;
  const pad = CARD_PAD[width];
  const gap = CARD_GAP[width];
  const own = (span - 1) * gap - 2 * pad - 2 - (grid.beside[i] ? ICON_BESIDE : 0);
  // content = span/cols * (W - PAGE - (cols - 1) * gap) + own  =>  (W - fixed) / (cols / span)
  const fixed = PAGE + (cols - 1) * gap - (cols / span) * own + (width === 'md' || width === 'lg' ? SCROLLBAR : 0);
  return { cols: cols / span, cap: CARDS_CAP[shape], fixed };
};

/** The shape for `n` cards and whether a picture rides along. */
export const cardsShapeOf = (n: number, picture: boolean): CardsShape =>
  (Math.min(4, Math.max(1, n)) === 1 ? '1' : `${Math.min(4, n)}${picture ? 'p' : ''}`) as CardsShape;

const gridOf = (shape: CardsShape, width: CardsWidth, n: number, stack: boolean): Grid =>
  (stack && width === 'base' ? stacked(n) : CARDS_GRID[shape][width]);

/** The figures' size at a width, px: as large as allowed, each figure fitting its own card. */
export const cardsFigurePx = (shape: CardsShape, width: CardsWidth, ems: number[], stack = false, screen = CARDS_WIDTHS[width]): number => {
  const grid = gridOf(shape, width, ems.length, stack);
  return Math.min(...ems.map((em, i) => fitPx(screen, em, cardRow(shape, width, grid, i), CARDS_MAX[width])));
};

/** The same as CSS: `min(<max>rem, <each card's own fit>, ...)` (every figure the same size). */
export const cardsFigureCss = (shape: CardsShape, width: CardsWidth, ems: number[], stack = false): string => {
  const grid = gridOf(shape, width, ems.length, stack);
  const terms = [...new Set(ems.map((em, i) => fitTerm(em, cardRow(shape, width, grid, i))))];
  return `min(${CARDS_MAX[width]}rem, ${terms.join(', ')})`;
};

/** Whether a phone stacks the cards: two side by side would set a figure smaller than MIN_FIGURE_PX. */
export const cardsStack = (shape: CardsShape, ems: number[]): boolean =>
  CARDS_GRID[shape].base.cols > 1 && cardsFigurePx(shape, 'base', ems) < MIN_FIGURE_PX;
