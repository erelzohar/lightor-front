import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Stats, { type StatItem } from '../../components/blocks/Stats';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { resetA11yPrefs, setA11yPrefs } from '../../services/a11yPrefs';
import { partLoaded, partsFor, partWaits, preloadAllParts, preloadParts, resetPartsForTest } from '../../designs/parts';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';

/**
 * LT-759 (Erel: the old counting out, the new one in): the stats' first look,
 * the ruled band, counts its numbers with CountNumber, as the 'count' look does
 * (LT-758 round 4): thousands and decimals too, one a beat after another,
 * ending on the owner's text character for character. Held still (the device's
 * less motion, the accessibility menu's "stop animations") and in the editor a
 * figure stands as written. The band's cells, fonts and entrance are as before.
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

/** The device asks for less motion. */
let reduce = false;
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language: 'he' }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

beforeEach(() => {
  reduce = false;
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
    matches: q.includes('prefers-reduced-motion') ? reduce : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    // framer-motion's reduced-motion check listens the older way.
    addListener() {},
    removeListener() {},
  }));
});
afterEach(() => {
  resetA11yPrefs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const band = (items: StatItem[], editing = false) => render(
  <EditContext.Provider value={{ editing }}>
    <Stats items={items} basePath="blocks.s.props" />
  </EditContext.Provider>,
);
const itemsOf = (values: string[]): StatItem[] => values.map((value, i) => ({ value, label: `label ${i}` }));
const cells = (root: ParentNode) => [...root.querySelectorAll('section .grid > div')] as HTMLElement[];
/** The band's own box around a figure (its editor path, its "00" in the editor). */
const figureOf = (cell: HTMLElement) => cell.querySelector(':scope > div:first-child > span') as HTMLElement;
/**
 * What a visitor sees of a figure: not the copy read aloud, nor the unseen parts that hold its room, nor
 * (LT-765: the band counts centred) the zeros still to come, which take no room at all.
 */
const seenText = (el: Element): string => [...el.childNodes].map((n) => {
  if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
  const e = n as HTMLElement;
  return e.classList.contains('sr-only') || e.classList.contains('invisible') || e.classList.contains('hidden') ? '' : seenText(e);
}).join('');
const seenAll = (root: ParentNode) => cells(root).map((c) => seenText(figureOf(c)));

const NUMBERS = ['12', '1,500+', '4.9', '1,200'];

describe('LT-759: the ruled band counts with CountNumber', () => {
  it('counts a whole number, thousands with a sign, decimals and thousands, each read once as written', () => {
    const { container } = band(itemsOf(NUMBERS));
    cells(container).forEach((cell, i) => {
      const root = figureOf(cell).querySelector('[data-count]') as HTMLElement;
      expect(root, NUMBERS[i]).not.toBeNull();
      expect(root.querySelector('.sr-only')?.textContent).toBe(NUMBERS[i]);
      // The figure itself, unseen, in the count's own cell: the box's room from the start.
      const sizer = root.querySelector('.invisible[aria-hidden="true"]') as HTMLElement;
      expect(sizer.textContent).toBe(NUMBERS[i]);
      expect(sizer.className).toContain('[grid-area:1/1]');
      expect(root.className).toContain('tabular-nums');
    });
    // Until it comes into view each stands at zero, in its own form; nothing asks for a frame.
    expect(seenAll(container)).toEqual(['0', '0+', '0.0', '0']);
    expect(asked).toBe(0);
  });

  it('leaves a figure that is not one plain number, or a year, as written', () => {
    const { container } = band(itemsOf(['24/7', '1998', 'מאז 1998', '1-2']));
    expect(container.querySelector('[data-count]')).toBeNull();
    expect(cells(container).map((c) => figureOf(c).textContent)).toEqual(['24/7', '1998', 'מאז 1998', '1-2']);
    seen(true);
    expect(asked).toBe(0);
  });

  it("counts once in view, one a beat after another, always as long as the figure, and ends on the owner's text", () => {
    const { container } = band(itemsOf(NUMBERS));
    const live = () => cells(container).map((c) => figureOf(c).querySelector('[data-count-live]')?.textContent ?? '');
    seen(true);
    runFrames(1000);
    runFrames(1100);
    // A beat apart: the first is on its way, the last still waits at zero.
    const early = seenAll(container);
    expect(Number(early[0])).toBeGreaterThan(0);
    expect(Number(early[0])).toBeLessThan(12);
    expect(early[3]).toBe('0');
    runFrames(2000);
    const mid = seenAll(container);
    expect(mid[1]).toMatch(/^\d{1,3}(,\d{3})?\+$/);
    expect(mid[1]).not.toBe('1,500+');
    expect(mid[2]).toMatch(/^\d\.\d$/);
    // Every frame writes as many characters as the figure has (the zeros still to come taking no room since
    // LT-765, the count centred under its label); the box keeps the figure's size, so nothing round it moves.
    expect(live().map((t) => t.length)).toEqual(NUMBERS.map((v) => v.length));
    runFrames(4000);
    expect(seenAll(container)).toEqual(NUMBERS);
    expect(live()).toEqual(NUMBERS);
    // Done: nothing more is asked.
    const after = asked;
    runFrames(4100);
    expect(asked).toBe(after);
  });

  it('a figure with Hebrew words or Arabic-Indic digits counts in its own direction and ends as written', () => {
    const values = ['מעל 200', '١٬٢٠٠', '15 שנים'];
    const { container } = band(itemsOf(values));
    const roots = cells(container).map((c) => figureOf(c).querySelector('[data-count]') as HTMLElement);
    // LT-765: the count's layers carry the figure's own direction; its box and the band's take the page's.
    expect(roots.map((r) => r.querySelector('[data-count-live]')?.getAttribute('dir'))).toEqual(['rtl', 'ltr', 'rtl']);
    expect(roots.map((r) => r.hasAttribute('dir'))).toEqual([false, false, false]);
    expect(figureOf(cells(container)[0]).hasAttribute('dir')).toBe(false);
    seen(true);
    runFrames(1000);
    runFrames(1500);
    expect(seenAll(container)[1]).toMatch(/^[٠-٩٬]+$/);
    expect(seenAll(container)[0]).toMatch(/^מעל \d+$/);
    runFrames(4000);
    expect(seenAll(container)).toEqual(values);
  });

  it('leaving the screen mid-count ends it on the figure', () => {
    const { container } = band(itemsOf(NUMBERS));
    seen(true);
    runFrames(1000);
    runFrames(1200);
    seen(false);
    expect(seenAll(container)).toEqual(NUMBERS);
  });

  it('held still by the accessibility menu\'s "stop animations", the figures stand as written and nothing counts', () => {
    setA11yPrefs({ still: true });
    const { container } = band(itemsOf(NUMBERS));
    expect(container.querySelector('[data-count]')).toBeNull();
    expect(cells(container).map((c) => figureOf(c).textContent)).toEqual(NUMBERS);
    seen(true);
    runFrames(1000);
    expect(asked).toBe(0);
    // The menu's choice is live: turned off, the numbers count again (the old band only heard the device).
    act(() => resetA11yPrefs());
    expect(container.querySelectorAll('[data-count]')).toHaveLength(4);
  });

  it('held still by the device asking for less motion, the figures stand as written and nothing counts', () => {
    reduce = true;
    const still = band(itemsOf(NUMBERS));
    expect(still.container.querySelector('[data-count]')).toBeNull();
    expect(cells(still.container).map((c) => figureOf(c).textContent)).toEqual(NUMBERS);
    seen(true);
    expect(asked).toBe(0);
    still.unmount();
    reduce = false;
    expect(band(itemsOf(NUMBERS)).container.querySelectorAll('[data-count]')).toHaveLength(4);
  });

  it("in the editor each figure stands as written under its own path, an unwritten one as '00'", () => {
    const { container } = band([{ value: '1,500+', label: 'pieces' }, { value: '', label: '' }], true);
    expect(container.querySelector('[data-count]')).toBeNull();
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.0.value"]')?.textContent).toBe('1,500+');
    expect(container.querySelector('[data-lt-edit="blocks.s.props.items.1.value"]')?.textContent).toBe('00');
    seen(true);
    expect(asked).toBe(0);
  });

  it('the old counting is gone from the band (it counted whole numbers only, in en-US, and moved under the menu)', async () => {
    const src = await sourceText('src/components/blocks/Stats.tsx');
    expect(src).toContain("import CountNumber from '../ui/CountNumber'");
    expect(src).not.toMatch(/CountUp|toLocaleString|useReducedMotion|useInView|\banimate\b|StatsCount/);
  });
});

describe('LT-759: the band on a page', () => {
  const ITEMS = [{ value: '1,200', label: 'pieces a year' }, { value: '4.9', label: 'rating' }, { value: '24/7', label: 'online' }];
  const configOf = (blocks: unknown[]) => WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, blocks });
  const page = (config: WebsiteConfig) => render(<ComposedPage config={config} jitter={getSiteJitter('lt759')} isPreview={false} />);

  it("counts while the hero's row of figures stays as it was (it counts only with the 'count' look)", () => {
    page(configOf([
      { id: 'h', type: 'hero', variant: 'fan', props: { items: ITEMS } },
      { id: 's', type: 'stats', props: { items: ITEMS } },
    ]));
    expect(screen.getByTestId('fan-proof').querySelector('[data-count]')).toBeNull();
    const section = document.querySelector('section[aria-label="1,200 pieces a year, 4.9 rating, 24/7 online"]') as HTMLElement;
    expect([...section.querySelectorAll('[data-count] .sr-only')].map((n) => n.textContent)).toEqual(['1,200', '4.9']);
    expect(screen.queryByTestId('stats-count')).toBeNull();
  });

  it("loads only its own part, never the 'count' look's, and waits for nothing", async () => {
    const config = configOf([{ id: 's', type: 'stats', props: { items: ITEMS } }]);
    expect(partsFor(config, '/').now).toContain('stats');
    expect(partsFor(config, '/').now).not.toContain('statsCount');
    resetPartsForTest();
    try {
      await preloadParts(partsFor(config, '/').now);
      page(config);
      expect(partWaits()).toBe(0);
      expect(document.querySelectorAll('[data-count]')).toHaveLength(2);
      expect(partLoaded('statsCount')).toBe(false);
    } finally {
      await preloadAllParts();
    }
  });
});
