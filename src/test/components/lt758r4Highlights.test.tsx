import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';
import { FAN_MAX, FAN_MIN, FAN_TILTS, canFan, fanLayout, fanPictureOf, turnedReach } from '../../components/Layout/fanned';
import { TILT_MAX, tiltOf, tiltTransform } from '../../components/Layout/tilt';

/**
 * LT-758 (round 4, Erel's picks; every one free: each moves only when touched
 * or pointed at, or once as it comes into view): the highlights as cards that
 * turn over ('flip', Animata's flip card), tiles that tilt toward a mouse
 * ('tilt', Motion Primitives' tilt) and their pictures fanned ('fan',
 * Animata's images reveal) - the maths and the sections.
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

describe('the fanned pictures', () => {
  it('shows three to six', () => {
    expect([FAN_MIN, FAN_MAX]).toEqual([3, 6]);
    expect(FAN_TILTS.slice(0, 5)).toEqual([8, -15, -5, 10, -5]);
  });

  it.each([3, 4, 5, 6])('lays out %i cards inside the box, wide and narrow, either direction', (n) => {
    for (const narrow of [false, true]) {
      for (const rtl of [false, true]) {
        const { size, height, poses } = fanLayout(n, narrow, rtl);
        expect(poses).toHaveLength(n);
        expect(size).toBeLessThanOrEqual(46);
        // Symmetric about the middle.
        expect(poses[0].k).toBeCloseTo(-poses[n - 1].k, 5);
        for (const p of poses) {
          // The turned card's reach stays inside the box, across and down.
          const across = Math.abs(p.k) * size + (size / 2) * turnedReach(p.r);
          expect({ n, narrow, rtl, across: across <= 50.01 }).toEqual({ n, narrow, rtl, across: true });
          expect((size / 100) * turnedReach(p.r)).toBeLessThanOrEqual(height);
        }
      }
    }
  });

  it('puts the first card on the reading side, and mirrors the tilts on a right-to-left page', () => {
    const ltr = fanLayout(5, false, false);
    const rtl = fanLayout(5, false, true);
    expect(ltr.poses[0].k).toBeLessThan(0);
    expect(rtl.poses[0].k).toBeGreaterThan(0);
    expect(rtl.poses.map((p) => p.r)).toEqual(ltr.poses.map((p) => -p.r));
    expect(ltr.poses.map((p) => p.r)).toEqual([8, -15, -5, 10, -5]);
  });

  it('overlaps the cards more on a phone, so they stay larger', () => {
    expect(fanLayout(6, true, false).size).toBeGreaterThan(fanLayout(6, false, false).size);
  });

  it('takes each highlight\'s own picture, else the site\'s in turn', () => {
    expect(fanPictureOf('own.webp', ['a', 'b'], 3)).toBe('own.webp');
    expect(fanPictureOf(undefined, ['a', 'b'], 3)).toBe('b');
    expect(fanPictureOf(undefined, [], 0)).toBeUndefined();
  });

  it('needs three highlights with a picture among its first six', () => {
    const three = [{}, {}, {}];
    expect(canFan(three, ['a'])).toBe(true);
    expect(canFan([{}, {}], ['a', 'b', 'c'])).toBe(false);
    expect(canFan([{ image: 'x' }, { image: 'y' }, {}], [])).toBe(false);
    expect(canFan([{ image: 'x' }, { image: 'y' }, { image: 'z' }, {}], [])).toBe(true);
    // A seventh highlight's picture is not shown, so it does not count.
    expect(canFan([{}, {}, {}, {}, {}, { image: 'x' }, { image: 'y' }, { image: 'z' }], [])).toBe(false);
  });
});

describe('the tilt toward a mouse', () => {
  it('is flat in the middle, and the edge nearest the pointer comes forward, a few degrees at most', () => {
    expect(tiltOf(0, 0)).toEqual({ rx: 0, ry: 0 });
    // Top left: the top edge (rotateX < 0) and the left edge (rotateY > 0) come toward the viewer.
    expect(tiltOf(-0.5, -0.5)).toEqual({ rx: -TILT_MAX, ry: TILT_MAX });
    expect(tiltOf(0.5, 0.5)).toEqual({ rx: TILT_MAX, ry: -TILT_MAX });
    expect(TILT_MAX).toBeLessThanOrEqual(10);
  });

  it('counts a pointer past the edge as on it, and writes no negative zero', () => {
    expect(tiltOf(-3, 9)).toEqual({ rx: TILT_MAX, ry: TILT_MAX });
    expect(tiltOf(Number.NaN, 0)).toEqual({ rx: 0, ry: 0 });
    expect(Object.is(tiltOf(0, -0).rx, -0)).toBe(false);
    expect(tiltTransform(tiltOf(0.25, 0))).toBe('perspective(1000px) rotateX(0deg) rotateY(-4deg)');
  });
});

describe("'flip': cards that turn over to their words", () => {
  const flip = (features = FEATURES, design = {}) => configOf([{ id: 'f', type: 'features', variant: 'flip' }], { features, design });

  it('is a real button per highlight, named by its title and described by its words, not turned at first', () => {
    page(flip());
    const root = screen.getByTestId('features-flip');
    const buttons = within(root).getAllByRole('button');
    expect(buttons).toHaveLength(4);
    const fresh = within(root).getByRole('button', { name: 'Fresh' });
    expect(fresh).toHaveAttribute('type', 'button');
    expect(fresh).toHaveAttribute('aria-pressed', 'false');
    expect(fresh).toHaveAccessibleDescription('Every morning');
    // The words are on the back face, and still read: the face hides only its back, never its words.
    expect(root.querySelector('.lt-flip-back')?.textContent).toContain('Every morning');
    expect(root.querySelector('.lt-flip-back .lt-flip-back-title')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('a tap or a click turns it over and back', () => {
    page(flip());
    const card = screen.getByRole('button', { name: 'Local' });
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'false');
    // The others stay as they were.
    expect(screen.getByRole('button', { name: 'Fresh' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('Enter and Space turn it too', async () => {
    const user = userEvent.setup();
    page(flip());
    const card = screen.getByRole('button', { name: 'Central' });
    card.focus();
    await user.keyboard('{Enter}');
    expect(card).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard(' ');
    expect(card).toHaveAttribute('aria-pressed', 'false');
  });

  it('turns the other way on a right-to-left page', () => {
    page(flip());
    expect(screen.getByRole('button', { name: 'Fresh' }).className).toContain('lt-flip-rtl');
    language = 'en';
    const { container } = page(flip());
    expect(container.querySelector('.lt-flip-card')?.className).not.toContain('lt-flip-rtl');
  });

  it("shows the site's numbered marks in place of the icons", () => {
    page(flip(FEATURES, { featureStyle: 'numbered' }));
    expect(screen.getByRole('button', { name: 'Small groups' }).querySelector('.lt-flip-badge')?.textContent).toBe('03');
  });

  it('held still, each card stands open: its title and words together, no button', () => {
    still = true;
    page(flip());
    const root = screen.getByTestId('features-flip');
    expect(root).toHaveAttribute('data-still', 'true');
    expect(within(root).queryAllByRole('button')).toHaveLength(0);
    expect(within(root).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Fresh', 'Local', 'Small groups', 'Central']);
    expect(within(root).getByText('Six at most')).toBeTruthy();
  });

  it('in the editor every word can be picked, the cards unturned', () => {
    page(flip(), true);
    const root = screen.getByTestId('features-flip');
    expect(within(root).queryAllByRole('button')).toHaveLength(0);
    expect(root.querySelector('[data-lt-edit="components.about.features.2.title"]')?.textContent).toBe('Small groups');
    expect(root.querySelector('[data-lt-edit="components.about.features.0.description"]')?.textContent).toBe('Every morning');
  });

  it('turns on a pointer only under (hover: hover), hides each back face, and moves nothing but its transform', async () => {
    const css = await sourceText('src/components/Layout/FeatureFlip.css');
    const hover = css.indexOf(':hover');
    expect(hover).toBeGreaterThan(css.indexOf('@media (hover: hover)'));
    expect(css.match(/:hover/g)).toHaveLength(2);
    expect(css).toContain('-webkit-backface-visibility: hidden');
    expect(css).toContain('backface-visibility: hidden');
    expect(css).toContain('perspective: 1000px');
    oldPhoneSafe(css);
  });
});

describe("'tilt': tiles that turn toward a mouse", () => {
  const tilt = (features = FEATURES) => configOf([{ id: 'f', type: 'features', variant: 'tilt' }], { features });
  const cellOf = (title: string) => {
    const cell = screen.getByText(title).closest('[data-tilt]') as HTMLElement;
    cell.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 300, right: 200, bottom: 300, x: 0, y: 0, toJSON() {} });
    return cell;
  };
  const move = (el: Element, x: number, y: number, pointerType = 'mouse') =>
    act(() => { el.dispatchEvent(Object.assign(new Event('pointermove', { bubbles: true }), { pointerType, clientX: x, clientY: y })); });

  it("draws a tile per highlight: its icon (or its own picture) over its title and words", () => {
    page(tilt());
    const root = screen.getByTestId('features-tilt');
    expect(root.querySelectorAll('[data-tilt]')).toHaveLength(4);
    expect(within(root).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Fresh', 'Local', 'Small groups', 'Central']);
    expect(root.querySelectorAll('img')).toHaveLength(1);
    expect(root.querySelector('img')?.getAttribute('src')).toContain('local.webp');
  });

  it('turns toward a mouse in one frame per move, and settles flat when it leaves', () => {
    page(tilt());
    const cell = cellOf('Fresh');
    const card = cell.querySelector('[data-tilt-card]') as HTMLElement;
    expect(asked).toBe(0);
    move(card, 10, 10);
    move(card, 20, 20);
    // Two moves before a frame ask for one.
    expect(asked).toBe(1);
    runFrames(1016);
    expect(card.style.transform).toMatch(/^perspective\(1000px\) rotateX\(-[\d.]+deg\) rotateY\([\d.]+deg\)$/);
    expect(card).toHaveAttribute('data-tilting');
    act(() => { screen.getByTestId('features-tilt').dispatchEvent(new Event('pointerleave')); });
    expect(card.style.transform).toBe('');
    expect(card).not.toHaveAttribute('data-tilting');
    // Away, nothing more is asked.
    expect(asked).toBe(1);
  });

  it('a move onto another tile lays the first flat', () => {
    page(tilt());
    const first = cellOf('Fresh').querySelector('[data-tilt-card]') as HTMLElement;
    const second = cellOf('Local').querySelector('[data-tilt-card]') as HTMLElement;
    move(first, 150, 30);
    runFrames(1016);
    move(second, 50, 250);
    runFrames(1032);
    expect(first.style.transform).toBe('');
    expect(second.style.transform).toContain('rotateX(');
  });

  it('stands still on a touch screen, for a finger, held still, and in the editor', () => {
    page(tilt());
    let card = cellOf('Fresh').querySelector('[data-tilt-card]') as HTMLElement;
    move(card, 10, 10, 'touch');
    expect(asked).toBe(0);
    fine = false;
    const { unmount } = page(tilt());
    card = screen.getAllByText('Fresh')[1].closest('[data-tilt]')!.querySelector('[data-tilt-card]') as HTMLElement;
    move(card, 10, 10);
    expect(asked).toBe(0);
    unmount();
    fine = true;
    still = true;
    const held = page(tilt());
    expect(held.container.querySelector('[data-testid="features-tilt"]')).toHaveAttribute('data-still', 'true');
    move(held.container.querySelector('[data-tilt-card]')!, 10, 10);
    expect(asked).toBe(0);
    held.unmount();
    still = false;
    page(tilt(), true);
    const all = screen.getAllByTestId('features-tilt');
    const edited = all[all.length - 1];
    expect(edited.querySelector('[data-lt-edit="components.about.features.1.title"]')?.textContent).toBe('Local');
    expect(edited.querySelector('[data-lt-edit="components.about.features.1.image"]')).not.toBeNull();
    move(edited.querySelector('[data-tilt-card]')!, 10, 10);
    expect(asked).toBe(0);
  });

  it('moves nothing but its transform', async () => {
    oldPhoneSafe(await sourceText('src/components/Layout/FeatureTilt.css'));
  });
});

describe("'fan': the highlights' pictures fanned", () => {
  const fan = (features = FEATURES, options = {}) => configOf([{ id: 'f', type: 'features', variant: 'fan' }], { features, ...options });
  const cards = () => within(screen.getByTestId('features-fan')).getAllByRole('button');
  const shownWords = () => screen.getByTestId('features-fan').querySelector('.lt-fan-words-on')?.textContent;

  it("pops in once when it comes into view, each card its own picture or the site's in turn, the first chosen", () => {
    vi.useFakeTimers();
    try {
      page(fan());
      const root = screen.getByTestId('features-fan');
      const box = root.querySelector('.lt-fan') as HTMLElement;
      expect(box).toHaveAttribute('data-stage', 'waiting');
      seen(true);
      expect(box).toHaveAttribute('data-stage', 'entering');
      act(() => { vi.advanceTimersByTime(4 * 100 + 700); });
      expect(box).toHaveAttribute('data-stage', 'settled');
      const srcs = [...root.querySelectorAll('.lt-fan img')].map((img) => img.getAttribute('src'));
      // The second has its own; the rest take the gallery's, then the hero's, in turn.
      expect(srcs).toEqual([expect.stringContaining('g0.jpg'), expect.stringContaining('local.webp'), expect.stringContaining('g2.jpg'), expect.stringContaining('hero.jpg')]);
      expect(cards().map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
      expect(shownWords()).toContain('Fresh');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a tap chooses a card: it stands straight in front, its words beside the stack', () => {
    page(fan());
    const small = screen.getByRole('button', { name: 'Small groups' });
    expect(small).toHaveAccessibleDescription('Six at most');
    fireEvent.click(small);
    expect(small).toHaveAttribute('aria-pressed', 'true');
    expect(small.className).toContain('lt-fan-on');
    expect(small.style.zIndex).toBe('20');
    expect(shownWords()).toContain('Six at most');
    // The words beside it are the eyes' copy: the cards carry them for screen readers.
    expect(screen.getByTestId('features-fan').querySelector('.lt-fan-words')?.parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('the keyboard moves along the cards in the reading direction, Home and End to the ends', async () => {
    const user = userEvent.setup();
    language = 'en';
    page(fan());
    const [first, second, , last] = cards();
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{End}');
    expect(last).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(second).toHaveFocus();
    expect(shownWords()).toContain('From the area');
  });

  it('on a right-to-left page the next card is to the left, and the first stands on the right', async () => {
    const user = userEvent.setup();
    page(fan());
    const [first, second] = cards();
    expect(Number(first.style.getPropertyValue('--k'))).toBeGreaterThan(0);
    first.focus();
    await user.keyboard('{ArrowLeft}');
    expect(second).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
  });

  it("a mouse chooses the card nearest it across the stack, one frame per move", () => {
    language = 'en';
    page(fan());
    const box = screen.getByTestId('features-fan').querySelector('.lt-fan') as HTMLElement;
    box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON() {} });
    act(() => { box.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 990, clientY: 200 })); });
    act(() => { box.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 980, clientY: 200 })); });
    expect(asked).toBe(1);
    runFrames(1016);
    expect(cards()[3]).toHaveAttribute('aria-pressed', 'true');
    // A finger chooses by tapping, not by passing.
    act(() => { box.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'touch', clientX: 10, clientY: 200 })); });
    expect(asked).toBe(1);
  });

  it('shows six at most, and stands as the tiles with fewer than three pictures', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ icon: 'Star', title: `h${i}`, description: `d${i}` }));
    const { unmount } = page(fan(seven));
    expect(cards()).toHaveLength(6);
    unmount();
    // No site pictures and two of its own: the tiles.
    page(fan([{ ...FEATURES[0], image: 'a.webp' }, FEATURES[1], FEATURES[2]], { gallery: [], hero: false }));
    expect(screen.queryByTestId('features-fan')).toBeNull();
    expect(screen.getByText('Small groups')).toBeTruthy();
  });

  it('a highlight with no picture shows its icon on the site\'s colour', () => {
    page(fan([{ ...FEATURES[0], image: 'a.webp' }, { ...FEATURES[1], image: 'b.webp' }, { ...FEATURES[2], image: 'c.webp' }, FEATURES[3]], { gallery: [], hero: false }));
    expect(cards()).toHaveLength(4);
    expect(cards()[3].querySelector('img')).toBeNull();
    expect(cards()[3].querySelector('.lt-fan-tint svg')).not.toBeNull();
  });

  it('held still, the pictures lie flat, each over its title and words', () => {
    still = true;
    page(fan());
    const root = screen.getByTestId('features-fan');
    expect(root).toHaveAttribute('data-still', 'true');
    expect(within(root).queryAllByRole('button')).toHaveLength(0);
    expect(root.querySelectorAll('img')).toHaveLength(4);
    expect(within(root).getAllByRole('heading', { level: 3 })).toHaveLength(4);
    expect(within(root).getByText('Five minutes away')).toBeTruthy();
  });

  it('in the editor, flat, every word and picture can be picked', () => {
    page(fan(), true);
    const root = screen.getByTestId('features-fan');
    expect(root.querySelector('[data-lt-edit="components.about.features.3.title"]')?.textContent).toBe('Central');
    expect(root.querySelector('[data-lt-edit="components.about.features.1.description"]')?.textContent).toBe('From the area');
    expect(root.querySelector('[data-lt-edit="components.about.features.0.image"]')).not.toBeNull();
  });

  it('moves nothing but transforms and opacity', async () => {
    oldPhoneSafe(await sourceText('src/components/Layout/FeatureFan.css'));
  });
});

describe('the three are free designs', () => {
  it('the free plan keeps every one of them', () => {
    const free = WebsiteConfig.fromJSON({
      ...RAW_AI_RESPONSE_SHAPE,
      motion: false,
      blocks: [{ type: 'features', variant: 'flip' }, { type: 'features', variant: 'tilt' }, { type: 'features', variant: 'fan' }],
    });
    expect(free.blocks.map((b) => b.variant)).toEqual(['flip', 'tilt', 'fan']);
  });
});
