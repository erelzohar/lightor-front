import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../components/Layout/Hero';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { ROTATE_HOLD_MS, fadeDelay } from '../../components/Layout/heroes/headline';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-758 (round 2, Erel's picks): how the hero's main title moves. 'rotate' (paid)
 * a line under the title turning through the site's own items; 'highlight' a
 * marker drawn once under the title's last word(s); 'wordfade' the headline
 * entering word by word. Screen readers get plain text; held still and in the
 * editor each shows its final state.
 */

let still = false;
let language = 'he';
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => still }));
vi.mock('../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => new Promise(() => {})) }));

/** Every IntersectionObserver made, so a test can say a line left the screen. */
let observers: FakeIO[] = [];
class FakeIO {
  cb: IntersectionObserverCallback;
  els: Element[] = [];
  constructor(cb: IntersectionObserverCallback) { this.cb = cb; observers.push(this); }
  observe(el: Element) { this.els.push(el); }
  unobserve() {}
  disconnect() { this.els = []; }
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const seen = (el: Element, on: boolean) => act(() => {
  for (const io of observers.filter((o) => o.els.includes(el))) io.cb([{ isIntersecting: on, target: el } as unknown as IntersectionObserverEntry], io as unknown as IntersectionObserver);
});

const TITLE_HE = 'קרמיקה בעבודת יד';
const SUB_HE = 'סטודיו ירושלמי לכלים';
const TITLE_EN = 'Handmade ceramics';
const SUB_EN = 'A Jerusalem pottery studio';
const ITEMS = ['סדנת אובניים למתחילים', 'שיעור פרטי', 'ערב גלזורות'];

const heroConfig = () => language === 'en'
  ? new HeroConfig(true, TITLE_EN, SUB_EN, 'Everyday pieces', 'hero.jpg', 'gradient', 'round', undefined, 'Book')
  : new HeroConfig(true, TITLE_HE, SUB_HE, 'כלים שימושיים', 'hero.jpg', 'gradient', 'round', undefined, 'קביעת תור');

const hero = (headlineMotion: string, heroLayout = 'centered', { editing = false, items = ITEMS }: { editing?: boolean; items?: string[] } = {}) => (
  <EditContext.Provider value={{ editing }}>
    <MemoryRouter>
      <Hero
        config={heroConfig()}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'סדנה', durationMS: 3600000 }] as never[]}
        thumbs={['a.jpg', 'b.jpg', 'c.jpg']}
        design={DesignConfig.fromJSON({ heroLayout, headlineMotion })}
        headlineItems={items}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

const h1Of = (container: HTMLElement) => container.querySelector('#home h1') as HTMLElement;
const itemsOf = () => [...screen.getByTestId('headline-rotate').querySelectorAll<HTMLElement>('.lt-hm-item')];
const states = () => itemsOf().map((el) => el.getAttribute('data-state'));

/** jsdom reports the machine's own cores (a CI runner 4 or fewer): every test says which device it is. */
const cores = (n: number) => vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(n);

beforeEach(() => {
  still = false;
  language = 'he';
  observers = [];
  cores(8);
  vi.stubGlobal('IntersectionObserver', FakeIO);
  vi.stubGlobal('ResizeObserver', NoopObserver);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the title as it always was ('none')", () => {
  it('draws the plain title: no marker, no words of its own, no line', () => {
    const { container } = render(hero('none'));
    expect(h1Of(container).textContent).toBe(TITLE_HE + SUB_HE);
    expect(container.querySelector('[data-testid^="headline-"]')).toBeNull();
    expect(container.querySelector('.sr-only')).toBeNull();
  });

  it('is what every preset and the default draw', () => {
    expect(DesignConfig.fromJSON({}).headlineMotion).toBe('none');
    expect(DesignConfig.fromJSON({ stylePreset: 'festive' }).headlineMotion).toBe('none');
    expect(DesignConfig.fromJSON({ stylePreset: 'festive', headlineMotion: 'highlight' }).headlineMotion).toBe('highlight');
  });
});

describe("the marker under the last words ('highlight')", () => {
  it('goes under the last two words when the last is short, drawn from the right on a Hebrew page', () => {
    const { container } = render(hero('highlight'));
    const mark = screen.getByTestId('headline-mark');
    expect(mark.textContent).toBe('בעבודת יד');
    const svg = mark.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const path = svg.querySelector('path') as SVGPathElement;
    expect(path.getAttribute('d')?.startsWith('M97 ')).toBe(true);
    // Drawn once by its dash: as long as the stroke, its start just before it.
    expect(path.style.strokeDasharray).toMatch(/^\d+(\.\d+)?px \d+(\.\d+)?px$/);
    expect(path.style.getPropertyValue('--hm-len')).toMatch(/px$/);
    expect(mark.getAttribute('data-hm-still')).toBeNull();
    // The title is still plain text, in its place, for a screen reader and a search engine.
    expect(h1Of(container).textContent).toBe(TITLE_HE + SUB_HE);
    expect(h1Of(container).contains(mark)).toBe(true);
  });

  it('under the last word on an English page, drawn from the left', () => {
    language = 'en';
    render(hero('highlight'));
    const mark = screen.getByTestId('headline-mark');
    expect(mark.textContent).toBe('ceramics');
    expect(mark.querySelector('path')?.getAttribute('d')?.startsWith('M3 ')).toBe(true);
  });

  it('is free: the free plan keeps it', () => {
    expect(withoutPaidDesigns({ design: { headlineMotion: 'highlight' } }).design).toEqual({ headlineMotion: 'highlight' });
    expect(WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { headlineMotion: 'highlight' } }).design.headlineMotion).toBe('highlight');
  });
});

describe("the words one by one ('wordfade')", () => {
  it('enter in reading order through the title, then the subtitle; a screen reader reads plain lines', () => {
    const { container } = render(hero('wordfade'));
    const h1 = h1Of(container);
    const [title, subtitle] = screen.getAllByTestId('headline-words');
    expect(title.getAttribute('aria-hidden')).toBe('true');
    expect([...h1.querySelectorAll('.sr-only')].map((el) => el.textContent)).toEqual([TITLE_HE, SUB_HE]);
    const words = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.lt-hm-w')];
    expect(words(title).map((w) => w.textContent)).toEqual(['קרמיקה', 'בעבודת', 'יד']);
    expect(words(subtitle).map((w) => w.textContent)).toEqual(['סטודיו', 'ירושלמי', 'לכלים']);
    const delays = [...words(title), ...words(subtitle)].map((w) => parseFloat(w.style.animationDelay));
    expect(delays).toEqual([0, 1, 2, 3, 4, 5].map((i) => fadeDelay(i, 6)));
    // A light blur on a device that can spare it.
    expect(title.className).toContain('lt-hm-soft');
  });

  it('on a device of 4 cores or fewer: the rise and the fade, no blur', () => {
    cores(4);
    render(hero('wordfade'));
    expect(screen.getAllByTestId('headline-words')[0].className).not.toContain('lt-hm-soft');
  });

  it('keeps the layout: the words wrap as the text did, nothing cut', () => {
    render(hero('wordfade'));
    const w = screen.getAllByTestId('headline-words')[0].querySelector('.lt-hm-w') as HTMLElement;
    expect(w.className).toBe('lt-hm-w');
    // Spaces between the words, so the lines break where the text's did.
    expect(screen.getAllByTestId('headline-words')[0].textContent).toBe(TITLE_HE);
  });

  it('is free: the free plan keeps it', () => {
    expect(withoutPaidDesigns({ design: { headlineMotion: 'wordfade' } }).design).toEqual({ headlineMotion: 'wordfade' });
  });
});

describe("the rotating line ('rotate')", () => {
  it("stands under the title, outside it, showing the first item; a screen reader reads the list once and never a turn", () => {
    const { container } = render(hero('rotate'));
    const line = screen.getByTestId('headline-rotate');
    const h1 = h1Of(container);
    expect(h1.contains(line)).toBe(false);
    expect(h1.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(h1.textContent).toBe(TITLE_HE + SUB_HE);
    expect(line.getAttribute('aria-live')).toBe('off');
    expect(line.querySelector('.sr-only')?.textContent).toBe(ITEMS.join(', '));
    expect(line.querySelector('.lt-hm-pill')?.getAttribute('aria-hidden')).toBe('true');
    // Every item in the one cell (the widest holds the box), the first one shown.
    expect(itemsOf().map((el) => el.textContent)).toEqual(ITEMS);
    expect(states()).toEqual(['on', null, null]);
  });

  it('turns every few seconds, the next sliding in as the last leaves, word by word', () => {
    vi.useFakeTimers();
    render(hero('rotate'));
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS - 10); });
    expect(states()).toEqual(['on', null, null]);
    act(() => { vi.advanceTimersByTime(20); });
    expect(states()).toEqual(['out', 'in', null]);
    const words = [...itemsOf()[1].querySelectorAll<HTMLElement>('.lt-hm-iw')];
    expect(words.map((w) => w.textContent)).toEqual(['שיעור', 'פרטי']);
    expect(parseFloat(words[1].style.animationDelay)).toBeGreaterThan(parseFloat(words[0].style.animationDelay));
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS); });
    expect(states()).toEqual([null, 'out', 'in']);
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS); });
    expect(states()).toEqual(['in', null, 'out']);
  });

  it('waits off screen and in a hidden tab', () => {
    vi.useFakeTimers();
    render(hero('rotate'));
    const line = screen.getByTestId('headline-rotate');
    seen(line, false);
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS * 3); });
    expect(states()).toEqual(['on', null, null]);
    seen(line, true);
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS); });
    expect(states()).toEqual(['out', 'in', null]);
    // A hidden tab: no turn until it shows again.
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS * 3); });
    expect(states()).toEqual(['out', 'in', null]);
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS); });
    expect(states()).toEqual([null, 'out', 'in']);
  });

  it('with fewer than two items there is nothing to turn: the plain title', () => {
    const { container } = render(hero('rotate', 'centered', { items: ['שיעור פרטי'] }));
    expect(screen.queryByTestId('headline-rotate')).toBeNull();
    expect(container.querySelector('[data-testid^="headline-"]')).toBeNull();
    expect(h1Of(container).textContent).toBe(TITLE_HE + SUB_HE);
  });

  it('is a paid design: the free plan draws the plain title', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { headlineMotion: 'rotate' } });
    expect(free.design.headlineMotion).toBe('none');
    expect(withoutPaidDesigns({ design: { headlineMotion: 'rotate' } }).design).toEqual({ headlineMotion: 'none' });
    const paid = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: true, design: { headlineMotion: 'rotate' } });
    expect(paid.design.headlineMotion).toBe('rotate');
  });
});

describe('held still, and in the editor: the final state, nothing moving', () => {
  it('less motion asked: the marker drawn, the plain title, the first item for good', () => {
    vi.useFakeTimers();
    still = true;
    const a = render(hero('highlight'));
    expect(screen.getByTestId('headline-mark').getAttribute('data-hm-still')).toBe('true');
    a.unmount();
    const b = render(hero('wordfade'));
    expect(screen.queryByTestId('headline-words')).toBeNull();
    expect(h1Of(b.container).textContent).toBe(TITLE_HE + SUB_HE);
    b.unmount();
    render(hero('rotate'));
    expect(screen.getByTestId('headline-rotate').getAttribute('data-hm-still')).toBe('true');
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS * 4); });
    expect(states()).toEqual(['on', null, null]);
  });

  it('in the editor the title stays one field to pick, with its final look', () => {
    vi.useFakeTimers();
    const a = render(hero('highlight', 'centered', { editing: true }));
    const field = a.container.querySelector('[data-lt-edit="components.hero.title"]') as HTMLElement;
    expect(field.textContent).toBe(TITLE_HE);
    expect(field.contains(screen.getByTestId('headline-mark'))).toBe(true);
    expect(screen.getByTestId('headline-mark').getAttribute('data-hm-still')).toBe('true');
    a.unmount();
    const b = render(hero('wordfade', 'centered', { editing: true }));
    expect(screen.queryByTestId('headline-words')).toBeNull();
    expect(b.container.querySelector('[data-lt-edit="components.hero.title"]')?.textContent).toBe(TITLE_HE);
    expect(b.container.querySelector('[data-lt-edit="components.hero.subtitle"]')?.textContent).toBe(SUB_HE);
    b.unmount();
    render(hero('rotate', 'centered', { editing: true }));
    act(() => { vi.advanceTimersByTime(ROTATE_HOLD_MS * 4); });
    expect(states()).toEqual(['on', null, null]);
  });
});

describe('which heroes draw which', () => {
  const HEROES = ['image-right', 'centered', 'split', 'text-first', 'poster-split', 'poster-statement', 'fullbleed', 'parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'floating'];

  it.each(HEROES)('%s draws the three', (layout) => {
    const a = render(hero('highlight', layout));
    const marks = screen.getAllByTestId('headline-mark');
    for (const m of marks) expect(m.textContent).toBe('בעבודת יד');
    a.unmount();
    const b = render(hero('wordfade', layout));
    expect(screen.getAllByTestId('headline-words').length).toBeGreaterThan(0);
    b.unmount();
    render(hero('rotate', layout));
    for (const line of screen.getAllByTestId('headline-rotate')) {
      expect(line.querySelector('.sr-only')?.textContent).toBe(ITEMS.join(', '));
      // Never inside the heading.
      expect(line.closest('h1')).toBeNull();
    }
  });

  it("the pendulum draws none of them: its two faces fit each headline to one line by measuring it", () => {
    for (const m of ['rotate', 'highlight', 'wordfade']) {
      const { container, unmount } = render(hero(m, 'pendulum'));
      expect([m, container.querySelector('[data-testid^="headline-"]')]).toEqual([m, null]);
      unmount();
    }
  });

  it('the fan keeps its own coloured subtitle and entrance: only the rotating line', () => {
    for (const m of ['highlight', 'wordfade']) {
      const { container, unmount } = render(hero(m, 'fan'));
      expect([m, container.querySelector('[data-testid^="headline-"]')]).toEqual([m, null]);
      unmount();
    }
    render(hero('rotate', 'fan'));
    expect(screen.getByTestId('headline-rotate')).toBeTruthy();
  });

  it("the mesh's subtitle keeps its gradient: the words' entrance runs through its title alone", () => {
    const { container } = render(hero('wordfade', 'mesh'));
    const lists = screen.getAllByTestId('headline-words');
    expect(lists).toHaveLength(1);
    expect(lists[0].textContent).toBe(TITLE_HE);
    expect(container.querySelector('.lt-mesh-line')?.textContent).toBe(SUB_HE);
  });

  it('the full picture shows its subtitle above its title: the subtitle\'s words enter first', () => {
    render(hero('wordfade', 'fullbleed'));
    const [sub, title] = screen.getAllByTestId('headline-words');
    expect(sub.textContent).toBe(SUB_HE);
    expect(title.textContent).toBe(TITLE_HE);
    const first = (el: HTMLElement) => parseFloat((el.querySelector('.lt-hm-w') as HTMLElement).style.animationDelay);
    expect(first(sub)).toBe(fadeDelay(0, 6));
    expect(first(title)).toBe(fadeDelay(3, 6));
  });

  it('the opening picture draws it on the words that part as the page scrolls, and on the words at its foot', () => {
    const a = render(hero('highlight', 'expand'));
    expect(screen.getAllByTestId('headline-mark')).toHaveLength(2);
    const foot = screen.getByTestId('expand-foot');
    expect(within(foot).getByTestId('headline-mark').textContent).toBe('בעבודת יד');
    a.unmount();
    // The rotating line stands with the words at its foot (under the parting subtitle the buttons leave no room).
    render(hero('rotate', 'expand'));
    const lines = screen.getAllByTestId('headline-rotate');
    expect(lines).toHaveLength(1);
    expect(within(screen.getByTestId('expand-foot')).getByTestId('headline-rotate')).toBe(lines[0]);
  });
});
