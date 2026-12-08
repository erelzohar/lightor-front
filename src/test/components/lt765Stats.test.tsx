import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Stats from '../../components/blocks/Stats';
import StatsCards from '../../components/blocks/StatsCards';
import CountNumber from '../../components/ui/CountNumber';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { contrastRatio } from '../../services/contrast';
import { resetA11yPrefs, setA11yPrefs } from '../../services/a11yPrefs';
import { partLoaded, partsFor, partWaits, preloadAllParts, preloadParts, resetPartsForTest } from '../../designs/parts';
import {
  BAND_MAX, CARD_AREAS, CARDS_MAX, CARDS_WIDTHS, MIN_FIGURE_PX, WIDTHS, bandCell, bandFit, bandRows, cardsFigurePx, cardsShapeOf, cardsStack,
  figureEm, fitPx, widestFigure, type CardsShape, type CardsWidth, type Width,
} from '../../components/blocks/statsFit';
import { HUE_STEPS, oklchOf, statTints, type TintPalette } from '../../components/blocks/statTints';
import { STAT_ICONS, statIconKey, statIconKeys } from '../../components/blocks/statIcons';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';

/**
 * LT-765 (Erel 2026-12-08: "a completely new design", after shadcnui-blocks' stats-06 and a stats strip in
 * one card): the stats' first look ('band', every site without a look) is now one card, its figures side by
 * side split by thin dividers, and a new look, 'cards', draws them as colour cards worked out from the
 * site's own colour, each with an icon its words call for, one with the site's own picture at its foot.
 * Both count once as they come into view, each figure where its label is.
 */

/** An IntersectionObserver the test drives. */
const observers = new Set<{ cb: IntersectionObserverCallback; els: Set<Element> }>();
class FakeObserver {
  cb: IntersectionObserverCallback;
  els = new Set<Element>();
  constructor(cb: IntersectionObserverCallback) {
    this.cb = cb;
    observers.add(this);
  }
  observe(el: Element) { this.els.add(el); }
  unobserve(el: Element) { this.els.delete(el); }
  disconnect() { this.els.clear(); observers.delete(this); }
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
const seen = () => act(() => {
  for (const o of [...observers]) {
    for (const el of [...o.els]) o.cb([{ isIntersecting: true, target: el, intersectionRatio: 1 } as unknown as IntersectionObserverEntry], o as unknown as IntersectionObserver);
  }
});
let frames: FrameRequestCallback[] = [];
let clock = 1000;
const runFrames = (at: number) => act(() => {
  clock = at;
  const now = frames;
  frames = [];
  now.forEach((cb) => cb(at));
});

let language = 'he';
let reduce = false;
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

beforeEach(() => {
  language = 'he';
  reduce = false;
  frames = [];
  clock = 1000;
  observers.clear();
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('prefers-reduced-motion') ? reduce : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
});
afterEach(() => {
  resetA11yPrefs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const HE = [
  { value: '1,200', label: 'לקוחות מרוצים' },
  { value: '4.9', label: 'דירוג ממוצע' },
  { value: '+500', label: 'עוגות בשנה' },
  { value: 'מאז 1998', label: 'ותק' },
];
const take = (n: number) => HE.slice(0, n);
const editing = (node: React.ReactNode) => render(<EditContext.Provider value={{ editing: true }}>{node}</EditContext.Provider>);

/** The sites' real palettes (their public configs, 2026-12-08), and a black-and-cream one. */
const PALETTES: Record<string, TintPalette> = {
  zoharsweets: { colorPrimary: '#9b6626', colorPrimaryDark: '#DDA866', colorLightBg: '#FAF6F0', colorLightSurface: '#FFFFFF', colorLightText: '#543920', colorDarkBg: '#17120E', colorDarkSurface: '#231C16', colorDarkText: '#F8F4EE' },
  'noga-nails': { colorPrimary: '#8c5a6b', colorPrimaryDark: '#c08aa0', colorLightBg: '#f7f2ea', colorLightSurface: '#fffdf8', colorLightText: '#2a2015', colorDarkBg: '#120B0D', colorDarkSurface: '#1A1013', colorDarkText: '#F7F1F2' },
  'tin-lantern-barber': { colorPrimary: '#2f2f2f', colorPrimaryDark: '#c8c2b4', colorLightBg: '#f6f3ec', colorLightSurface: '#fdfbf5', colorLightText: '#232a38', colorDarkBg: '#11100f', colorDarkSurface: '#1c1a17', colorDarkText: '#f5f3ef' },
  'layan-beauty-salon': { colorPrimary: '#67735b', colorPrimaryDark: '#a3b394', colorLightBg: '#f7f2ea', colorLightSurface: '#fffdf8', colorLightText: '#2a2015', colorDarkBg: '#120D10', colorDarkSurface: '#1D161A', colorDarkText: '#F9F5F7' },
  'petite-boulangerie': { colorPrimary: '#9E5A22', colorPrimaryDark: '#E3A368', colorLightBg: '#FCFAF7', colorLightSurface: '#F4EDE2', colorLightText: '#1C140E', colorDarkBg: '#120D0A', colorDarkSurface: '#1F1712', colorDarkText: '#F9F6F0' },
  'jellybean-parties': { colorPrimary: '#6D28D9', colorPrimaryDark: '#A78BFA', colorLightBg: '#FAFAF9', colorLightSurface: '#FFFFFF', colorLightText: '#1C1917', colorDarkBg: '#0C0A09', colorDarkSurface: '#1C1917', colorDarkText: '#FAFAF9' },
  'hiuch-dental': { colorPrimary: '#1f5fbf', colorPrimaryDark: '#4d8bf0', colorLightBg: '#F7F9FC', colorLightSurface: '#FFFFFF', colorLightText: '#1F2937', colorDarkBg: '#0B1220', colorDarkSurface: '#111B2E', colorDarkText: '#F3F6FB' },
  'default (index.css)': { colorPrimary: '#8b5cf6', colorPrimaryDark: '#06b6d4', colorLightBg: '#f9fafb', colorLightSurface: '#ffffff', colorLightText: '#374151', colorDarkBg: '#111827', colorDarkSurface: '#1f2937', colorDarkText: '#f9fafb' },
};

// ── The band ──────────────────────────────────────────────────────────────

describe("LT-765: the band, the stats' first look, in one card", () => {
  const card = (root: ParentNode) => root.querySelector('[data-band]') as HTMLElement;
  const cells = (root: ParentNode) => [...root.querySelectorAll('[data-stat]')] as HTMLElement[];

  it("one card with the site's card corners (never the pill), a border, a soft shadow, on the surface the section is not", () => {
    const onBg = render(<Stats items={take(3)} tone="bg" />);
    const c = card(onBg.container);
    expect(c.className).toContain('rounded-design-card');
    expect(c.className).not.toMatch(/\brounded-design(?!-)/);
    expect(c.className).toMatch(/\bborder\b/);
    expect(c.className).toContain('shadow-[');
    expect(c.className).toContain('bg-light-surface');
    expect(onBg.container.querySelector('section')?.className).toContain('bg-light-bg');
    onBg.unmount();
    const onSurface = render(<Stats items={take(3)} tone="surface" />);
    expect(card(onSurface.container).className).toContain('bg-light-bg');
  });

  it('two and three in one row everywhere; four in a row from 640 px and two by two on a phone, unless every figure is short', () => {
    const cls = (items: typeof HE) => {
      const { container, unmount } = render(<Stats items={items} />);
      const out = card(container).className;
      unmount();
      return out;
    };
    expect(cls(take(2))).toContain('grid-cols-2 sm:grid-cols-2 md:grid-cols-2');
    expect(cls(take(3))).toContain('grid-cols-3 sm:grid-cols-3 md:grid-cols-3');
    expect(cls(take(4))).toContain('grid-cols-2 sm:grid-cols-4 md:grid-cols-4');
    const short = [{ value: '12', label: 'שנים' }, { value: '4.9', label: 'דירוג' }, { value: '80', label: 'סדנאות' }, { value: '3', label: 'סניפים' }];
    expect(cls(short)).toContain('grid-cols-4 sm:grid-cols-4 md:grid-cols-4');
  });

  it('long figures take fewer columns before they get small: three as two over one on a phone, then one under another', () => {
    const three = bandRows(3, widestFigure(['מאז 1998', '15 שנים', 'מעל 2,500']));
    expect(three.base).toEqual({ cols: 2, last: true });
    expect(three.md).toEqual({ cols: 3, last: false });
    const huge = bandRows(2, widestFigure(['מעל 1,000,000 צפיות', '24/7']));
    expect(huge.base.cols).toBe(1);
    // The spanning third has no divider at its start, a line above it, and both columns.
    expect(bandCell(2, 3, three.base)).toEqual({ start: false, top: true, span: true });
  });

  it('dividers between the figures at their logical start and above, so a Hebrew page draws them mirrored', async () => {
    const { container } = render(<Stats items={take(4)} />);
    const [a, b, c, d] = cells(container).map((el) => el.className);
    // Two by two on a phone, one row from 640 px.
    expect(a).toMatch(/(^| )border-s-0 /);
    expect(b).toMatch(/(^| )border-s /);
    expect(c).toMatch(/(^| )border-s-0 border-t /);
    expect(c).toContain('sm:border-s sm:border-t-0');
    expect(d).toMatch(/(^| )border-s border-t /);
    const src = await sourceText('src/components/blocks/Stats.tsx');
    expect(src).not.toMatch(/divide-x|border-l\b|border-r\b|\bml-|\bmr-|\bpl-|\bpr-|text-left|text-right/);
  });

  it('each figure never wraps nor is cut: one line, sized from the widest so it fits its cell at every width', async () => {
    const { container } = render(<Stats items={take(4)} />);
    const fig = cells(container)[3].querySelector('[data-figure]')?.parentElement as HTMLElement;
    expect(fig.className).toContain('whitespace-nowrap');
    expect(fig.className).not.toMatch(/truncate|line-clamp|text-ellipsis|overflow-hidden/);
    // The face's own bold: one with a single weight (Anton) is not thickened by the browser.
    expect(fig.className).toContain('[font-synthesis:none]');
    expect(fig.className).toContain('text-[length:var(--lt-band-base)]');
    const grid = card(container);
    expect(grid.style.getPropertyValue('--lt-band-md')).toMatch(/^min\(3rem, calc\(\(min\(100vw, 1024px\) - [\d.]+px\) \/ [\d.]+\)\)$/);
    // The maths: at every screen, the widest figure of each set is no wider than its cell's room.
    const sets = [['1,200', '4.9', '+500'], ['1,200', '4.9', '+500', 'מאז 1998'], ['מאז 1998', '24/7', '15 שנים', 'מעל 2,500'], ['100%', '98%', '₪99', '10K+'], ['١٬٢٠٠', '4.9', 'أكثر من 500'], ['1,000,000+', 'since 1998']];
    for (const values of sets) {
      const em = widestFigure(values);
      const rows = bandRows(values.length, em);
      for (const screenW of [320, 360, 390, 414, 640, 700, 768, 1024, 1280, 1600]) {
        const w: Width = screenW >= 768 ? 'md' : screenW >= 640 ? 'sm' : 'base';
        const fit = bandFit(values.length, rows[w].cols, w);
        const px = fitPx(screenW, em, fit, BAND_MAX[w]);
        const room = (Math.min(screenW, fit.cap) - fit.fixed) / fit.cols;
        expect(px * em, `${values} at ${screenW}`).toBeLessThanOrEqual(room + 0.01);
        if (screenW >= 375) expect(px, `${values} at ${screenW}`).toBeGreaterThanOrEqual(Math.min(MIN_FIGURE_PX, BAND_MAX[w] * 16) - 0.01);
      }
    }
  });

  it('counts once in view, centred under its label: the zeros still to come take no room', () => {
    const { container } = render(<Stats items={take(3)} />);
    const roots = [...container.querySelectorAll('[data-count]')] as HTMLElement[];
    expect(roots).toHaveLength(3);
    for (const root of roots) {
      expect(root.getAttribute('data-count-align')).toBe('center');
      // The box takes the page's direction; its layers the figure's own.
      expect(root.hasAttribute('dir')).toBe(false);
      const live = root.querySelector('[data-count-live]') as HTMLElement;
      expect(live.className).toContain('justify-self-center');
      expect(live.getAttribute('dir')).toBe('ltr');
      expect(live.querySelector('.hidden')).not.toBeNull();
      expect(live.querySelector('.invisible')).toBeNull();
    }
    seen();
    runFrames(1000);
    runFrames(1400);
    const lead = roots[0].querySelector('[data-count-live] .hidden') as HTMLElement;
    const shown = lead.nextElementSibling as HTMLElement;
    expect(Number(shown.textContent?.replace(/,/g, ''))).toBeGreaterThan(0);
    runFrames(4000);
    expect(roots.map((r) => r.querySelector('[data-count-live]')?.textContent)).toEqual(['1,200', '4.9', '+500']);
  });

  it('held still or in the editor the figures stand as written; the editor keeps the unwritten ones with their paths', () => {
    setA11yPrefs({ still: true });
    const still = render(<Stats items={take(3)} />);
    expect(still.container.querySelector('[data-count]')).toBeNull();
    expect(screen.getByText('1,200')).toBeTruthy();
    still.unmount();
    resetA11yPrefs();
    const { container } = editing(<Stats items={[{ value: '1,500+', label: 'pieces' }, { value: '', label: '' }]} basePath="blocks.s.props" />);
    expect(container.querySelector('[data-count]')).toBeNull();
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.0.value"]')?.textContent).toBe('1,500+');
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.1.value"]')?.textContent).toBe('00');
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.1.label"]')?.textContent).toBe('editor.statLabel');
    // Words written in Hebrew read right to left even in the editor.
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.0.value"] [dir="auto"]')).not.toBeNull();
  });

  it('names every figure for a screen reader on the section, as before', () => {
    const { container } = render(<Stats items={take(2)} />);
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('1,200 לקוחות מרוצים, 4.9 דירוג ממוצע');
  });
});

// ── The colour cards ──────────────────────────────────────────────────────

describe("LT-765: 'cards', the stats as colour cards", () => {
  const cards = (root: ParentNode) => [...root.querySelectorAll('li.lt-stat-card')] as HTMLElement[];
  const shapeOf = (root: ParentNode) => (root.querySelector('.lt-cards') as HTMLElement).getAttribute('data-shape');

  it('two, three and four, with no tall card when the site has no picture of its own', () => {
    for (const n of [2, 3, 4]) {
      const { container, unmount } = render(<StatsCards items={take(n)} palette={PALETTES.zoharsweets} />);
      expect(shapeOf(container)).toBe(String(n));
      expect(cards(container).map((c) => c.getAttribute('data-area'))).toEqual(['a', 'b', 'c', 'd'].slice(0, n));
      expect(container.querySelector('img')).toBeNull();
      unmount();
    }
  });

  it("with the site's own picture, one card carries it at its foot: the second of two, the third of three or four", () => {
    const at = { 2: 1, 3: 2, 4: 2 } as const;
    for (const n of [2, 3, 4] as const) {
      const { container, unmount } = render(<StatsCards items={take(n)} palette={PALETTES.zoharsweets} picture="https://x/g0.jpg" />);
      expect(shapeOf(container)).toBe(`${n}p`);
      const tall = cards(container).findIndex((c) => c.getAttribute('data-area') === 't');
      expect(tall).toBe(at[n]);
      const img = cards(container)[tall].querySelector('.lt-stat-picture img') as HTMLImageElement;
      expect(img.getAttribute('src')).toBe('https://x/g0.jpg');
      expect(img.getAttribute('alt')).toBe('');
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.className).toContain('pointer-events-none');
      expect(img.parentElement?.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelectorAll('img')).toHaveLength(1);
      unmount();
    }
  });

  it('a picture that does not arrive leaves the cards as if there were none', () => {
    const { container } = render(<StatsCards items={take(3)} palette={PALETTES.zoharsweets} picture="https://x/broken.jpg" />);
    expect(shapeOf(container)).toBe('3p');
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(shapeOf(container)).toBe('3');
    expect(container.querySelector('img')).toBeNull();
  });

  it('every shape fills its grid: each area a card, each card an area, rows of equal length (no holes)', async () => {
    const css = await sourceText('src/components/blocks/StatsCards.css');
    const shapes = Object.keys(CARD_AREAS) as CardsShape[];
    for (const shape of shapes) {
      const templates = [...css.matchAll(new RegExp(`data-shape="${shape}"\\] \\{[^}]*grid-template-areas:\\s*([^;]+);`, 'g'))].map((m) => m[1]);
      expect(templates.length, shape).toBeGreaterThan(0);
      for (const t of templates) {
        const rows = [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/));
        expect(new Set(rows.map((r) => r.length)).size, `${shape}: ${t}`).toBe(1);
        expect(new Set(rows.flat()), `${shape}: ${t}`).toEqual(new Set(CARD_AREAS[shape]));
      }
    }
  });

  it('each card has an icon its words call for, never the same twice', () => {
    const { container } = render(<StatsCards items={take(4)} palette={PALETTES.zoharsweets} />);
    expect((container.querySelector('.lt-stat-ink') as HTMLElement).className).toMatch(/whitespace-nowrap.*\[font-synthesis:none\]/);
    expect(cards(container).map((c) => c.getAttribute('data-icon'))).toEqual(['people', 'rating', 'made', 'years']);
    expect(cards(container).every((c) => c.querySelector('svg.lt-stat-icon[aria-hidden="true"]'))).toBe(true);
  });

  it("each card's colours as plain values for light and dark (no color-mix, no relative colours)", () => {
    const { container } = render(<StatsCards items={take(4)} palette={PALETTES['jellybean-parties']} />);
    for (const c of cards(container)) {
      for (const v of ['--lt-c-bg', '--lt-c-line', '--lt-c-icon', '--lt-c-ink', '--lt-c-label', '--lt-d-icon', '--lt-d-ink', '--lt-d-label']) {
        expect(c.style.getPropertyValue(v), v).toMatch(/^#[0-9a-f]{6}$/);
      }
      for (const v of ['--lt-d-bg', '--lt-d-line']) expect(c.style.getPropertyValue(v), v).toMatch(/^rgba\(\d+, \d+, \d+, 0\.(15|3)\)$/);
    }
    // Four different hues.
    expect(new Set(cards(container).map((c) => c.style.getPropertyValue('--lt-c-bg'))).size).toBe(4);
  });

  it('counts once in view from the start of its card, where its words start', () => {
    const { container } = render(<StatsCards items={take(3)} palette={PALETTES.zoharsweets} />);
    const roots = [...container.querySelectorAll('[data-count]')] as HTMLElement[];
    expect(roots).toHaveLength(3);
    for (const root of roots) {
      expect(root.getAttribute('data-count-align')).toBe('start');
      expect(root.hasAttribute('dir')).toBe(false);
      expect(root.querySelector('[data-count-live]')?.className).toContain('justify-self-start');
    }
    seen();
    runFrames(1000);
    runFrames(4000);
    expect(roots.map((r) => r.querySelector('.sr-only')?.textContent)).toEqual(['1,200', '4.9', '+500']);
  });

  it('held still the figures stand as written; in the editor the unwritten ones stay with their paths', () => {
    reduce = true;
    const still = render(<StatsCards items={take(3)} palette={PALETTES.zoharsweets} />);
    expect(still.container.querySelector('[data-count]')).toBeNull();
    still.unmount();
    reduce = false;
    const { container } = editing(<StatsCards items={[{ value: '', label: '' }]} palette={PALETTES.zoharsweets} basePath="blocks.s.props" />);
    expect(shapeOf(container)).toBe('1');
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.0.value"]')?.textContent).toBe('00');
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.0.label"]')?.textContent).toBe('editor.statLabel');
    expect(container.querySelector('[data-count]')).toBeNull();
  });

  it('draws nothing on the site with fewer than two written figures', () => {
    const { container } = render(<StatsCards items={[{ value: '12', label: 'years' }, { value: '', label: '' }]} palette={PALETTES.zoharsweets} />);
    expect(container.firstChild).toBeNull();
  });

  it('each figure fits its own card at every width, and a phone stacks the cards when two side by side would make it small', () => {
    const sets = [['1,200', '4.9', '+500'], ['1,200', '4.9', '+500', 'מאז 1998'], ['מאז 1998', '24/7', '15 שנים', 'מעל 2,500'], ['100%', '98%', '₪99', '10K+'], ['1,000,000+', 'since 1998']];
    for (const values of sets) {
      const ems = values.map(figureEm);
      for (const picture of [false, true]) {
        const shape = cardsShapeOf(values.length, picture);
        const stack = cardsStack(shape, ems);
        for (const w of Object.keys(CARDS_WIDTHS) as CardsWidth[]) {
          const px = cardsFigurePx(shape, w, ems, stack);
          expect(px, `${shape} ${values} ${w}`).toBeLessThanOrEqual(CARDS_MAX[w] * 16);
          expect(px, `${shape} ${values} ${w}`).toBeGreaterThanOrEqual(MIN_FIGURE_PX - 0.01);
        }
      }
    }
    // A million and more beside another figure: one card under another on a phone.
    expect(cardsStack('2', ['1,000,000+', '1,000,000+'].map(figureEm))).toBe(true);
    expect(cardsStack('3', ['1,200', '4.9', '+500'].map(figureEm))).toBe(false);
  });

  it('its stylesheet keeps to what older phones can draw, holds still, and follows the page direction', async () => {
    const css = (await sourceText('src/components/blocks/StatsCards.css')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/color-mix|@property|\bcq[whib]|\bsvh\b|\bdvh\b|backdrop-filter|\banimation\b|@keyframes|\btransition\b|rgb\(from/);
    expect(css).not.toMatch(/margin-(left|right)|padding-(left|right)|border-(left|right)|text-align:\s*(left|right)/);
    const src = await sourceText('src/components/blocks/StatsCards.tsx');
    expect(src).not.toMatch(/framer-motion|setInterval|requestAnimationFrame/);
  });
});

// ── The colours ───────────────────────────────────────────────────────────

describe('LT-765: the cards\' colours come from the site\'s own and read well', () => {
  it.each(Object.entries(PALETTES))('%s: every figure and label clears 4.5:1 on its card, light and dark, on either tone', (_, palette) => {
    for (const tone of ['bg', 'surface'] as const) {
      const tints = statTints(palette, 4, tone);
      for (const t of tints) {
        expect(contrastRatio(t.light.ink, t.seen.light)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.light.label, t.seen.light)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.dark.ink, t.seen.dark)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.dark.label, t.seen.dark)).toBeGreaterThanOrEqual(4.5);
        // The light fill is pale, the dark one translucent.
        expect(oklchOf(t.light.bg)!.L).toBeGreaterThan(0.94);
        expect(t.dark.bg).toMatch(/, 0\.15\)$/);
      }
    }
  });

  it("the first card is the site's own hue, the others its neighbours either side and a third of the way round", () => {
    const tints = statTints(PALETTES['jellybean-parties'], 4);
    const own = oklchOf(PALETTES['jellybean-parties'].colorPrimary)!.h;
    const turn = (h: number) => ((h - own + 540) % 360) - 180;
    expect(HUE_STEPS).toEqual([0, 60, -60, 120]);
    expect(tints.map((t) => Math.round(turn(t.hue)))).toEqual([0, 60, -60, 120]);
    expect(Math.abs(turn(oklchOf(tints[0].light.icon)!.h))).toBeLessThan(4);
  });

  it('a black-and-white site gets nearly grey cards, never a rainbow', () => {
    for (const t of statTints(PALETTES['tin-lantern-barber'], 4)) {
      expect(oklchOf(t.light.bg)!.C).toBeLessThan(0.02);
      expect(oklchOf(t.light.icon)!.C).toBeLessThan(0.08);
    }
  });

  it("no neighbour's hue lands in the olive yellows (a deep shade there turns muddy); the site's own stays", () => {
    for (const palette of Object.values(PALETTES)) {
      for (const t of statTints(palette, 4).slice(1)) expect(t.hue > 85 && t.hue < 125).toBe(false);
    }
    const olive = { ...PALETTES.zoharsweets, colorPrimary: '#8e731e' };
    expect(Math.round(statTints(olive, 1)[0].hue)).toBe(Math.round(oklchOf('#8e731e')!.h));
  });
});

// ── The icons ─────────────────────────────────────────────────────────────

describe("LT-765: a card's icon from its words, in five languages", () => {
  it.each([
    ['he', 'לקוחות מרוצים', '1,200', 'people'], ['he', 'דירוג ממוצע', '4.9', 'rating'], ['he', 'שנות ניסיון', '15', 'years'],
    ['he', 'ותק', 'מאז 1998', 'years'], ['he', 'עוגות בשנה', '+500', 'made'], ['he', 'זמינות בוואטסאפ', '24/7', 'time'],
    ['he', 'שביעות רצון', '98%', 'love'], ['he', 'תורים בחודש', '300', 'booked'], ['he', 'הזמנות שנשלחו', '2,000', 'orders'], ['he', 'סניפים', '3', 'place'], ['he', 'פרסים', '5', 'prize'],
    ['en', 'happy customers', '1,200', 'people'], ['en', 'customer rating', '4.9', 'rating'], ['en', 'years of experience', '15', 'years'],
    ['en', 'cakes a year', '500+', 'made'], ['en', 'growth in sales', '30%', 'growth'], ['en', 'satisfaction', '98%', 'love'], ['en', 'workshops a month', '12', 'booked'],
    ['ar', 'عميل سعيد', '١٬٢٠٠', 'people'], ['ar', 'متوسط التقييم', '4.9', 'rating'], ['ar', 'سنة من الخبرة', '١٥', 'years'], ['ar', 'كعكة في السنة', 'أكثر من 500', 'made'], ['ar', 'متاحون للرد', '24/7', 'time'],
    ['es', 'clientes felices', '1.200', 'people'], ['es', 'valoración media', '4,9', 'rating'], ['es', 'años de experiencia', '15', 'years'], ['es', 'pasteles al año', '+500', 'made'],
    ['fr', 'clients satisfaits', '1 200', 'people'], ['fr', 'note moyenne', '4,9', 'rating'], ['fr', "ans d'expérience", '15', 'years'], ['fr', 'gâteaux par an', '+500', 'made'],
  ])('%s: "%s" (%s) is %s', (_, label, value, key) => {
    expect(statIconKey(label, value)).toBe(key);
    expect(STAT_ICONS[key as keyof typeof STAT_ICONS]).toBeTruthy();
  });

  it('a whole word where a stem would mislead: a prize is not an advert, food is not a year', () => {
    expect(statIconKey('פרסום ממומן', '12')).not.toBe('prize');
    expect(statIconKey('طعام صحي', '30')).not.toBe('years');
    expect(statIconKey('started baking', '2010')).toBe('years');
  });

  it('words that say none of these take one by their place, and no icon comes twice', () => {
    expect(statIconKey('בלה בלה', '7')).toBeNull();
    expect(statIconKeys([{ label: 'אחד', value: '1' }, { label: 'שתיים', value: '2' }, { label: 'שלוש', value: '3' }, { label: 'ארבע', value: '4' }])).toEqual(['made', 'growth', 'years', 'love']);
    const twice = statIconKeys([{ label: 'לקוחות', value: '1' }, { label: 'לקוחות חוזרים', value: '2' }]);
    expect(new Set(twice).size).toBe(2);
  });
});

// ── CountNumber's alignment ───────────────────────────────────────────────

describe("LT-765: CountNumber's place while it counts", () => {
  it("'end' (the default) draws exactly as before: the count's own direction, its last digit where the figure's will be", () => {
    const { container } = render(<CountNumber value="1,200" />);
    expect(container.innerHTML).toBe(
      '<span class="inline-grid tabular-nums " dir="ltr" data-count=""><span class="sr-only">1,200</span><span aria-hidden="true" class="invisible [grid-area:1/1]">1,200</span>'
      + '<span aria-hidden="true" class="[grid-area:1/1] justify-self-end" data-count-live=""><span class="invisible">0,00</span><span>0</span></span></span>',
    );
  });

  it("'center' and 'start' take the page's direction for the box and keep no room for the zeros still to come", () => {
    for (const align of ['center', 'start'] as const) {
      const { container, unmount } = render(<CountNumber value="מעל 200" align={align} />);
      const root = container.querySelector('[data-count]') as HTMLElement;
      expect(root.hasAttribute('dir')).toBe(false);
      const live = root.querySelector('[data-count-live]') as HTMLElement;
      expect(live.getAttribute('dir')).toBe('rtl');
      expect(live.className).toContain(align === 'center' ? 'justify-self-center' : 'justify-self-start');
      expect(live.querySelector('.hidden')?.textContent).toBe('00');
      unmount();
    }
  });

  it("the 'count' look and the heroes' rows keep the default", async () => {
    for (const file of ['src/components/blocks/StatsCount.tsx', 'src/components/Layout/heroes/FanHero.tsx', 'src/components/Layout/heroes/CollageHero.tsx', 'src/components/Layout/heroes/AeroHero.tsx']) {
      expect(await sourceText(file), file).not.toMatch(/<CountNumber[^>]*\balign=/);
    }
  });
});

// ── On a page ─────────────────────────────────────────────────────────────

describe('LT-765: the looks on a page', () => {
  const GALLERY = [{ url: 'https://x/g0.jpg', title: 'g0' }, { url: 'https://x/g1.jpg', title: 'g1' }];
  const configOf = (variant: string | undefined, { gallery = GALLERY, hero = 'https://x/hero.jpg' } = {}) => WebsiteConfig.fromJSON({
    ...RAW_AI_RESPONSE_SHAPE,
    components: {
      ...RAW_AI_RESPONSE_SHAPE.components,
      hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, heroImageSrc: hero },
      portfolio: { ...RAW_AI_RESPONSE_SHAPE.components.portfolio, items: gallery },
    },
    blocks: [{ id: 's', type: 'stats', ...(variant ? { variant } : {}), props: { items: take(3) } }],
  });
  const page = (config: WebsiteConfig) => render(<ComposedPage config={config} jitter={getSiteJitter('lt765')} isPreview={false} />);

  it("'cards' carries the site's own picture: the gallery's first, else the hero's, else none", () => {
    const first = page(configOf('cards'));
    expect(first.container.querySelector('.lt-stat-picture img')?.getAttribute('src')).toBe('https://x/g0.jpg');
    first.unmount();
    const hero = page(configOf('cards', { gallery: [] }));
    expect(hero.container.querySelector('.lt-stat-picture img')?.getAttribute('src')).toBe('https://x/hero.jpg');
    hero.unmount();
    const none = page(configOf('cards', { gallery: [], hero: '' }));
    expect(none.container.querySelector('.lt-cards')?.getAttribute('data-shape')).toBe('3');
    expect(none.container.querySelector('img')).toBeNull();
  });

  it("takes the site's palette: the first card in its own hue, as statTints works it out", () => {
    const { container } = page(configOf('cards'));
    const first = container.querySelector('li.lt-stat-card') as HTMLElement;
    const own = oklchOf(RAW_AI_RESPONSE_SHAPE.pallete.colorPrimary)!.h;
    expect(Math.abs(oklchOf(first.style.getPropertyValue('--lt-c-icon'))!.h - own)).toBeLessThan(4);
    expect(first.style.getPropertyValue('--lt-c-bg')).toBe(statTints(RAW_AI_RESPONSE_SHAPE.pallete, 3)[0].light.bg);
  });

  it('each look is its own part, named for the page so nothing waits; the band and the count never load the cards', async () => {
    const cards = configOf('cards');
    expect(partsFor(cards, '/').now).toContain('statsCards');
    expect(partsFor(cards, '/').now).not.toContain('stats');
    expect(partsFor(cards, '/').now).not.toContain('statsCount');
    for (const other of [undefined, 'count']) expect(partsFor(configOf(other), '/').now).not.toContain('statsCards');
    resetPartsForTest();
    try {
      await preloadParts(partsFor(cards, '/').now);
      page(cards);
      expect(partWaits()).toBe(0);
      expect(document.querySelectorAll('li.lt-stat-card')).toHaveLength(3);
      expect(partLoaded('stats')).toBe(false);
    } finally {
      await preloadAllParts();
    }
  });

  it('a site without a look draws the band, as every site did', () => {
    const { container } = page(configOf(undefined));
    expect(container.querySelector('[data-testid="stats-band"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stats-cards"]')).toBeNull();
  });

  it('a free design: the free plan keeps it', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, blocks: [{ type: 'stats', variant: 'cards', props: { items: [] } }] });
    expect(free.blocks[0].variant).toBe('cards');
  });
});

// Keep the widths' names in step with statsFit (Tailwind's sm and md).
describe('LT-765: the widths', () => {
  it('match Tailwind', () => {
    expect(WIDTHS).toEqual({ base: 375, sm: 640, md: 768 });
    expect(CARDS_WIDTHS.lg).toBe(1024);
  });
});
