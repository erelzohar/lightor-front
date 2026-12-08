import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';
import { COUNT_MS, countAt, easeCount, isYear, parseFigure, writeFigure } from '../../components/blocks/count';

/**
 * LT-758 (round 4, Erel's pick; free: it moves once, as it comes into view):
 * the stats' second look, the figures counting up ('count', Magic UI's number
 * ticker), also in the hero's row of figures - reading and writing a figure as
 * the owner wrote it, and the section.
 */

/** An IntersectionObserver the test drives: `seen(true)` brings everything observed into view. */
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
const seen = (on: boolean) => act(() => {
  for (const o of [...observers]) {
    for (const el of [...o.els]) o.cb([{ isIntersecting: on, target: el, intersectionRatio: on ? 1 : 0 } as unknown as IntersectionObserverEntry], o as unknown as IntersectionObserver);
  }
});

/** Frames the test runs by hand, at the times it says. */
let frames: FrameRequestCallback[] = [];
let asked = 0;
let clock = 1000;
const runFrames = (at: number) => act(() => {
  clock = at;
  const now = frames;
  frames = [];
  now.forEach((cb) => cb(at));
});

let still = false;
let language = 'he';
let fine = true;
vi.mock('../../hooks/useA11yPrefs', async (importOriginal) => ({ ...(await importOriginal<object>()), useStill: () => still }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

const FEATURES = [
  { icon: 'Star', title: 'Fresh', description: 'Every morning' },
  { icon: 'Heart', title: 'Local', description: 'From the area', image: 'local.webp' },
  { icon: 'Users', title: 'Small groups', description: 'Six at most' },
  { icon: 'MapPin', title: 'Central', description: 'Five minutes away' },
];
const GALLERY = ['g0.jpg', 'g1.jpg', 'g2.jpg'].map((url, i) => ({ url: `https://x/${url}`, title: `g${i}` }));

const configOf = (blocks: unknown[], { features = FEATURES, gallery = GALLERY, hero = true, design = {} as Record<string, unknown> } = {}) => WebsiteConfig.fromJSON({
  ...RAW_AI_RESPONSE_SHAPE,
  design: { ...RAW_AI_RESPONSE_SHAPE.design, ...design },
  components: {
    ...RAW_AI_RESPONSE_SHAPE.components,
    hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, heroImageSrc: hero ? 'https://x/hero.jpg' : '' },
    about: { ...RAW_AI_RESPONSE_SHAPE.components.about, features },
    portfolio: { ...RAW_AI_RESPONSE_SHAPE.components.portfolio, items: gallery },
  },
  blocks,
});

const page = (config: WebsiteConfig, editing = false) => render(
  <EditContext.Provider value={{ editing }}>
    <ComposedPage config={config} jitter={getSiteJitter('lt758r4')} isPreview={false} />
  </EditContext.Provider>,
);

beforeEach(() => {
  still = false;
  language = 'he';
  fine = true;
  frames = [];
  asked = 0;
  clock = 1000;
  observers.clear();
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { asked += 1; frames.push(cb); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  // FanHero reads the device's cores (heroes/common.ts lowEnd); a CI runner has 4 or fewer.
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('pointer: fine') ? fine : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    // framer-motion's reduced-motion check listens the older way.
    addListener() {},
    removeListener() {},
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What a stylesheet may not do on older phones, and what moves must be transforms or opacity. */
const oldPhoneSafe = (css: string) => {
  expect(css).not.toMatch(/color-mix|@property|\bcq[whib]|\bsvh\b|\bdvh\b|backdrop-filter/);
  for (const [, props] of css.matchAll(/transition:\s*([^;]+);/g)) {
    // The transitions, split at the commas outside a timing function's brackets.
    for (const part of props.split(/,(?![^(]*\))/)) expect(part.trim().split(/\s+/)[0]).toMatch(/^(transform|opacity|visibility)$/);
  }
};

describe('a figure, read as the owner wrote it', () => {
  it('reads "1,200" as twelve hundred, its thousands grouped with a comma', () => {
    expect(parseFigure('1,200')).toMatchObject({ prefix: '', suffix: '', token: '1,200', value: 1200, decimals: 0, intDigits: 4, group: ',', point: '', rtl: false });
  });

  it('reads "4.9" with one decimal, "15+" with its plus, "100%", "₪99" and "10K+"', () => {
    expect(parseFigure('4.9')).toMatchObject({ value: 4.9, decimals: 1, point: '.', group: '', intDigits: 1 });
    expect(parseFigure('15+')).toMatchObject({ prefix: '', suffix: '+', value: 15, token: '15' });
    expect(parseFigure('100%')).toMatchObject({ suffix: '%', value: 100 });
    expect(parseFigure('₪99')).toMatchObject({ prefix: '₪', value: 99 });
    expect(parseFigure('10K+')).toMatchObject({ value: 10, suffix: 'K+' });
    expect(parseFigure('$1.5M')).toMatchObject({ prefix: '$', value: 1.5, decimals: 1, suffix: 'M' });
  });

  it('keeps Hebrew (and Arabic) words around the number, and knows they read right to left', () => {
    expect(parseFigure('מעל 200')).toMatchObject({ prefix: 'מעל ', suffix: '', value: 200, rtl: true });
    expect(parseFigure('15 שנים')).toMatchObject({ prefix: '', suffix: ' שנים', value: 15, rtl: true });
    expect(parseFigure('+500 לקוחות')).toMatchObject({ prefix: '+', suffix: ' לקוחות', value: 500, rtl: true });
    expect(parseFigure('أكثر من 300')).toMatchObject({ prefix: 'أكثر من ', value: 300, rtl: true });
    expect(parseFigure('15+')?.rtl).toBe(false);
  });

  it('leaves a year as written: a bare four-digit 1900 to 2100 ending its figure, words before it or not', () => {
    for (const raw of ['1998', 'מאז 1998', '2024', 'since 2024', 'Est. 1900', '2100', '١٩٩٨', 'מאז 1998 ']) {
      expect({ raw, figure: parseFigure(raw) }).toEqual({ raw, figure: null });
    }
    expect(isYear(4, 1998, '', '', '')).toBe(true);
    expect(isYear(4, 1998, ',', '', '')).toBe(false);
  });

  it('counts a quantity that only looks like a year: a sign or a word after it, a thousands mark, or out of range', () => {
    // "2000+": the plus makes it a quantity (two thousand and more), not the year 2000.
    expect(parseFigure('2000+')).toMatchObject({ value: 2000, suffix: '+', intDigits: 4, group: '' });
    expect(parseFigure('2000 לקוחות')).toMatchObject({ value: 2000, suffix: ' לקוחות' });
    expect(parseFigure('1,998')).toMatchObject({ value: 1998, group: ',' });
    expect(parseFigure('1899')).toMatchObject({ value: 1899 });
    expect(parseFigure('2101')).toMatchObject({ value: 2101 });
    expect(parseFigure('1,200')).toMatchObject({ value: 1200 });
    expect(parseFigure('15+')).toMatchObject({ value: 15 });
  });

  it('leaves anything that is not one plain number alone', () => {
    for (const raw of ['24/7', '1-2', '3.5/5', '9 עד 5', '1,2,3', '007', '05', '0', '0.0', '', 'הרבה', '12:30', '1,00,000']) {
      expect({ raw, figure: parseFigure(raw) }).toEqual({ raw, figure: null });
    }
  });

  it('tells thousands from decimals as the owner meant them', () => {
    expect(parseFigure('2.500')).toMatchObject({ value: 2500, group: '.', point: '' });
    expect(parseFigure('0.500')).toMatchObject({ value: 0.5, decimals: 3, point: '.' });
    expect(parseFigure('4,5')).toMatchObject({ value: 4.5, decimals: 1, point: ',' });
    expect(parseFigure('1,234.5')).toMatchObject({ value: 1234.5, group: ',', point: '.', intDigits: 4, decimals: 1 });
    expect(parseFigure('1.234,5')).toMatchObject({ value: 1234.5, group: '.', point: ',' });
    expect(parseFigure('1,200,000')).toMatchObject({ value: 1200000, group: ',', intDigits: 7 });
    expect(parseFigure('1 200')).toMatchObject({ value: 1200, group: ' ' });
    expect(parseFigure('12.75')).toMatchObject({ value: 12.75, decimals: 2 });
  });

  it('keeps Arabic-Indic digits and the Arabic marks', () => {
    expect(parseFigure('١٢٠٠')).toMatchObject({ value: 1200, zero: 0x660, intDigits: 4, group: '' });
    expect(parseFigure('١٬٢٠٠')).toMatchObject({ value: 1200, group: '٬' });
    expect(parseFigure('٤٫٩')).toMatchObject({ value: 4.9, point: '٫', decimals: 1 });
    expect(parseFigure('۱۵+')).toMatchObject({ value: 15, zero: 0x6f0, suffix: '+' });
    // Two sets of digits are not one number.
    expect(parseFigure('1٢')).toBeNull();
  });
});

describe('a figure, written as it counts', () => {
  const at = (raw: string, v: number) => {
    const fig = parseFigure(raw)!;
    const w = writeFigure(fig, v);
    return `${w.lead}|${w.shown}`;
  };

  it('keeps the whole number\'s room: the leading zeros and marks unseen, the digits that count shown', () => {
    expect(at('1,200', 0)).toBe('0,00|0');
    expect(at('1,200', 153)).toBe('0,|153');
    expect(at('1,200', 1153.4)).toBe('|1,153');
    expect(at('1,200', 1200)).toBe('|1,200');
    expect(at('4.9', 0)).toBe('|0.0');
    expect(at('4.9', 2.37)).toBe('|2.4');
    expect(at('1.234,5', 9.04)).toBe('0.00|9,0');
  });

  it('is always as long as the figure\'s own number, so nothing around it moves', () => {
    for (const raw of ['1,200', '4.9', '15+', '1,234.5', '١٬٢٠٠', '12.75', '1 200']) {
      const fig = parseFigure(raw)!;
      for (let k = 0; k <= 20; k++) {
        const w = writeFigure(fig, (fig.value * k) / 20);
        expect({ raw, k, len: [...(w.lead + w.shown)].length }).toEqual({ raw, k, len: [...fig.token].length });
      }
    }
  });

  it('ends on the number as written, in its own digits', () => {
    for (const raw of ['1,200', '4.9', '15+', '١٬٢٠٠', '٤٫٩', '1,234.5', '2.500', '0.500']) {
      const fig = parseFigure(raw)!;
      const w = writeFigure(fig, fig.value);
      expect({ raw, end: w.lead + w.shown }).toEqual({ raw, end: fig.token });
    }
    expect(at('١٬٢٠٠', 153)).toBe('٠٬|١٥٣');
  });

  it('never goes past the figure, nor under zero', () => {
    expect(at('15+', 99)).toBe('|15');
    expect(at('15+', -3)).toBe('0|0');
  });
});

describe('the count\'s pace', () => {
  it('starts at zero, rises quickly, settles and ends at one', () => {
    expect(easeCount(0)).toBe(0);
    expect(easeCount(1)).toBe(1);
    expect(easeCount(-1)).toBe(0);
    expect(easeCount(2)).toBe(1);
    expect(easeCount(0.25)).toBeGreaterThan(0.6);
    let last = -1;
    for (let u = 0; u <= 1; u += 0.05) {
      expect(easeCount(u)).toBeGreaterThanOrEqual(last);
      last = easeCount(u);
    }
  });

  it('waits for its delay, and takes about two seconds', () => {
    expect(countAt(100, 120)).toBe(0);
    expect(countAt(120 + COUNT_MS, 120)).toBe(1);
    expect(countAt(COUNT_MS / 2)).toBeGreaterThan(0.9);
    expect(COUNT_MS).toBe(2000);
  });
});

describe("'count': the stats counting up", () => {
  const ITEMS = [{ value: '1,200', label: 'pieces a year' }, { value: '4.9', label: 'rating' }, { value: '24/7', label: 'online' }];
  const stats = (variant?: string, items = ITEMS) => configOf([{ id: 's', type: 'stats', ...(variant ? { variant } : {}), props: { items } }]);
  const live = (root: Element, i: number) => root.querySelectorAll('li')[i].querySelector('[data-count-live]') as HTMLElement;
  const seenText = (el: HTMLElement) => [...el.childNodes].map((n) => ((n as HTMLElement).classList?.contains('invisible') ? '_'.repeat(n.textContent?.length ?? 0) : n.textContent)).join('');

  it('stands at zero, the figure unseen in the same cell holding its size, and read once as written', () => {
    page(stats('count'));
    const root = screen.getByTestId('stats-count');
    const first = root.querySelectorAll('li')[0].querySelector('[data-count]') as HTMLElement;
    expect(first.querySelector('.sr-only')?.textContent).toBe('1,200');
    const sizer = first.querySelector('.invisible[aria-hidden="true"]') as HTMLElement;
    expect(sizer.textContent).toBe('1,200');
    expect(sizer.className).toContain('[grid-area:1/1]');
    expect(first.className).toContain('tabular-nums');
    expect(seenText(live(root, 0))).toBe('____0');
    expect(seenText(live(root, 1))).toBe('0.0');
    // Not one plain number: it stands as written.
    expect(root.querySelectorAll('li')[2].querySelector('[data-count]')).toBeNull();
    expect(within(root.querySelectorAll('li')[2] as HTMLElement).getByText('24/7')).toBeTruthy();
  });

  it('counts up from zero once in view, settling on the figure as written', () => {
    page(stats('count'));
    const root = screen.getByTestId('stats-count');
    expect(asked).toBe(0);
    seen(true);
    runFrames(1000);
    runFrames(1500);
    const mid = seenText(live(root, 0));
    expect(mid).toMatch(/^_*[\d,]+$/);
    expect(mid).toHaveLength(5);
    expect(mid).not.toBe('1,200');
    runFrames(4000);
    expect(seenText(live(root, 0))).toBe('1,200');
    expect(seenText(live(root, 1))).toBe('4.9');
    // Done: nothing more is asked.
    const after = asked;
    runFrames(4100);
    expect(asked).toBe(after);
  });

  it('leaving the screen mid-count ends it on the figure', () => {
    page(stats('count'));
    const root = screen.getByTestId('stats-count');
    seen(true);
    runFrames(1100);
    seen(false);
    expect(seenText(live(root, 0))).toBe('1,200');
  });

  it('held still and in the editor, the figures stand as written (the editor can pick each)', () => {
    still = true;
    const { unmount } = page(stats('count'));
    expect(screen.getByTestId('stats-count').querySelector('[data-count]')).toBeNull();
    expect(screen.getByText('1,200')).toBeTruthy();
    unmount();
    still = false;
    page(stats('count'), true);
    const root = screen.getByTestId('stats-count');
    expect(root.querySelector('[data-count]')).toBeNull();
    expect(root.querySelector('[data-lt-edit="blocks.s.props.items.0.value"]')?.textContent).toBe('1,200');
    expect(root.querySelector('[data-lt-edit="blocks.s.props.items.1.label"]')?.textContent).toBe('rating');
  });

  it('a year among the figures stands as written in the section and in the hero\'s row; "2000+" counts', () => {
    const items = [{ value: 'מאז 1998', label: 'founded' }, { value: '2000+', label: 'pieces' }];
    page(configOf([
      { id: 'h', type: 'hero', variant: 'fan', props: { items } },
      { id: 's', type: 'stats', variant: 'count', props: { items } },
    ]));
    const section = screen.getByTestId('stats-count');
    expect(section.querySelectorAll('li')[0].querySelector('[data-count]')).toBeNull();
    expect(within(section.querySelectorAll('li')[0] as HTMLElement).getByText('מאז 1998')).toBeTruthy();
    expect(section.querySelectorAll('li')[1].querySelector('[data-count] .sr-only')?.textContent).toBe('2000+');
    const proof = screen.getByTestId('fan-proof');
    expect(proof.querySelectorAll('[data-count]')).toHaveLength(1);
    expect(within(proof).getByText('מאז 1998')).toBeTruthy();
  });

  it('the ruled band stays the stats\' first look (since LT-759 its numbers count the same way)', () => {
    page(stats());
    expect(screen.queryByTestId('stats-count')).toBeNull();
    expect([...document.querySelectorAll('[data-count] .sr-only')].map((n) => n.textContent)).toEqual(['1,200', '4.9']);
    expect(screen.getByText('24/7')).toBeTruthy();
    expect(screen.getByText('pieces a year')).toBeTruthy();
  });

  it("the hero's row of figures counts too, only with the stats' 'count' look", () => {
    const withHero = (variant?: string) => configOf([
      { id: 'h', type: 'hero', variant: 'fan', props: { items: [{ value: '15+', label: 'years' }, { value: '24/7', label: 'online' }] } },
      { id: 's', type: 'stats', ...(variant ? { variant } : {}), props: { items: ITEMS } },
    ]);
    const { unmount } = page(withHero('count'));
    const proof = screen.getByTestId('fan-proof');
    expect(proof.querySelectorAll('[data-count]')).toHaveLength(1);
    expect(proof.querySelector('[data-count] .sr-only')?.textContent).toBe('15+');
    unmount();
    page(withHero());
    expect(screen.getByTestId('fan-proof').querySelector('[data-count]')).toBeNull();
    expect(within(screen.getByTestId('fan-proof')).getByText('15+')).toBeTruthy();
  });

  it("sizes a figure from its length and the columns, in vw, and moves nothing on older phones' list", async () => {
    page(stats('count'));
    const list = screen.getByTestId('stats-count').querySelector('ul') as HTMLElement;
    // Three figures, the longest "1,200" (five): one column on a phone, three from 640 px.
    expect(list.style.getPropertyValue('--lt-count-base')).toBe('24.00vw');
    expect(list.style.getPropertyValue('--lt-count-sm')).toBe('8.00vw');
    const css = await sourceText('src/components/blocks/StatsCount.css');
    expect(css).toContain('clamp(2.25rem, var(--lt-count-lg');
    oldPhoneSafe(css);
  });

  it('in the editor the unwritten figure stays, to be written', () => {
    page(configOf([{ id: 's', type: 'stats', variant: 'count', props: { items: [{ value: '', label: '' }] } }]), true);
    const root = screen.getByTestId('stats-count');
    expect(root.querySelector('[data-lt-edit="blocks.s.props.items.0.value"]')?.textContent).toBe('00');
    expect(root.querySelector('[data-lt-edit="blocks.s.props.items.0.label"]')?.textContent).toBe('editor.statLabel');
  });
});

describe('a free design', () => {
  it('the free plan keeps it', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, blocks: [{ type: 'stats', variant: 'count', props: { items: [] } }] });
    expect(free.blocks[0].variant).toBe('count');
  });
});
