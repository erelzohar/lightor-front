import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { partsFor } from '../../designs/parts';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';
import {
  CHIP_EDGE, PAIRS_MAX, REST, SLOP, STEP, chipNear, clampPercent, keyStep, lineFromLeft, pairsToDraw, percentAt,
} from '../../components/blocks/comparison';

/**
 * LT-758 (round 5): the before/after block (Erel's pick, Motion Primitives'
 * "Image Comparison"): the maths - the drag's place, the mirror in Hebrew and
 * Arabic, the keyboard's steps, the clamps - and the section: one to three
 * pairs, a mouse's drag, a finger's (a sideways move takes the line, a tap
 * jumps it, a scroll leaves it), the keyboard, held still and in the editor.
 */

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
vi.stubGlobal('IntersectionObserver', NoopObserver);

let still = false;
let language = 'he';
vi.mock('../../hooks/useA11yPrefs', async (importOriginal) => ({ ...(await importOriginal<object>()), useStill: () => still }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

const pic = (n: string) => `https://x/${n}.jpg`;
const PAIR = (n: number, caption?: string) => ({ before: pic(`b${n}`), after: pic(`a${n}`), ...(caption ? { caption } : {}) });
const GALLERY = ['g0', 'g1', 'g2'].map((n, i) => ({ url: pic(n), title: i === 0 ? 'Curls' : '' }));

const configOf = (block: Record<string, unknown>, gallery = GALLERY) => WebsiteConfig.fromJSON({
  ...RAW_AI_RESPONSE_SHAPE,
  components: {
    ...RAW_AI_RESPONSE_SHAPE.components,
    portfolio: { ...RAW_AI_RESPONSE_SHAPE.components.portfolio, items: gallery },
  },
  blocks: [{ id: 'b7', type: 'beforeAfter', ...block }],
});
const draw = (block: Record<string, unknown>, editing = false, gallery = GALLERY) => render(
  <EditContext.Provider value={{ editing }}>
    <ComposedPage config={configOf(block, gallery)} jitter={getSiteJitter('lt758r5')} isPreview />
  </EditContext.Provider>,
);
const pairs = () => screen.queryAllByTestId('before-after-pair');
const frames = () => document.querySelectorAll<HTMLElement>('.lt-ba-frame');
const at = (frame: Element): string => (frame as HTMLElement).style.getPropertyValue('--ba');

/** Events as the browser sends them (jsdom has no PointerEvent). */
const pointer = (el: Element, type: string, init: Record<string, unknown>) =>
  act(() => { el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 1, isPrimary: true, button: 0, clientY: 100, ...init })); });
const boxed = (frame: Element, left = 100, width = 400) => {
  (frame as HTMLElement).getBoundingClientRect = () => ({ left, top: 0, width, height: 300, right: left + width, bottom: 300, x: left, y: 0, toJSON() {} });
};

beforeEach(() => {
  still = false;
  language = 'he';
});
afterEach(() => vi.restoreAllMocks());

describe('the maths', () => {
  it('keeps the line between the two edges, a tenth of a percent at most, the middle for no number', () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(105)).toBe(100);
    expect(clampPercent(33.333)).toBe(33.3);
    expect(clampPercent(Number.NaN)).toBe(REST);
    expect(REST).toBe(50);
  });

  it('puts the line where the pointer is, "before" measured from the left on a left-to-right page', () => {
    const box = { left: 100, width: 400 };
    expect(percentAt(200, box, false)).toBe(25);
    expect(percentAt(300, box, false)).toBe(50);
    expect(percentAt(450, box, false)).toBe(87.5);
    // A pointer past an edge is on it.
    expect(percentAt(20, box, false)).toBe(0);
    expect(percentAt(900, box, false)).toBe(100);
  });

  it('mirrors it in Hebrew and Arabic: "before" on the right, measured from the right', () => {
    const box = { left: 100, width: 400 };
    expect(percentAt(200, box, true)).toBe(75);
    expect(percentAt(450, box, true)).toBe(12.5);
    expect(percentAt(20, box, true)).toBe(100);
    expect(lineFromLeft(25, false)).toBe(25);
    expect(lineFromLeft(25, true)).toBe(75);
  });

  it('does not place a line on a frame with no width', () => {
    expect(percentAt(200, { left: 0, width: 0 }, false)).toBeNull();
    expect(percentAt(Number.NaN, { left: 0, width: 400 }, false)).toBeNull();
  });

  it('moves it 5% a key, the arrows the way they point (mirrored values in RTL), up and down, Home and End', () => {
    expect(STEP).toBe(5);
    expect(keyStep('ArrowRight', 50, false)).toBe(55);
    expect(keyStep('ArrowLeft', 50, false)).toBe(45);
    expect(keyStep('ArrowRight', 50, true)).toBe(45);
    expect(keyStep('ArrowLeft', 50, true)).toBe(55);
    expect(keyStep('ArrowUp', 50, true)).toBe(55);
    expect(keyStep('ArrowDown', 50, false)).toBe(45);
    expect(keyStep('Home', 70, false)).toBe(0);
    expect(keyStep('End', 30, true)).toBe(100);
    expect(keyStep('Enter', 50, false)).toBeNull();
  });

  it('clamps the keys at the edges', () => {
    expect(keyStep('ArrowRight', 98, false)).toBe(100);
    expect(keyStep('ArrowLeft', 3, false)).toBe(0);
    expect(keyStep('ArrowLeft', 98, true)).toBe(100);
    expect(keyStep('ArrowDown', 2, true)).toBe(0);
  });

  it("fades a side's chip once the line reaches it", () => {
    expect(chipNear(50)).toBe('');
    expect(chipNear(CHIP_EDGE)).toBe('');
    expect(chipNear(CHIP_EDGE - 1)).toBe('before');
    expect(chipNear(100 - CHIP_EDGE + 1)).toBe('after');
  });

  it("draws the block's own pairs with both pictures, three at most; the editor also the ones still waiting for a picture", () => {
    const props = { pairs: [PAIR(1, 'One'), { before: pic('b2'), after: '' }, PAIR(3), PAIR(4), PAIR(5)] };
    expect(PAIRS_MAX).toBe(3);
    expect(pairsToDraw(props, GALLERY, false, false).map((p) => [p.at, p.caption])).toEqual([[0, 'One'], [2, '']]);
    expect(pairsToDraw(props, GALLERY, false, true).map((p) => p.at)).toEqual([0, 1, 2]);
    expect(pairsToDraw({ pairs: 'x' as unknown as [] }, GALLERY, false, false)).toEqual([]);
  });

  it("draws the gallery's first two for a block made before its own pairs, and nothing for one with neither", () => {
    expect(pairsToDraw(undefined, GALLERY, true, false)).toEqual([{ before: pic('g0'), after: pic('g1'), caption: '', at: null, titles: ['Curls', ''] }]);
    expect(pairsToDraw({ title: 'Ours' }, GALLERY, true, false)).toHaveLength(1);
    expect(pairsToDraw(undefined, GALLERY.slice(0, 1), true, false)).toEqual([]);
    expect(pairsToDraw(undefined, GALLERY, false, false)).toEqual([]);
    // Its own pairs win over the gallery, even when none is complete yet.
    expect(pairsToDraw({ pairs: [] }, GALLERY, true, false)).toEqual([]);
  });
});

describe('the section', () => {
  it.each([1, 2, 3])('draws %i pair(s), side by side from a tablet up', (n) => {
    draw({ props: { title: 'החלקות', pairs: Array.from({ length: n }, (_, i) => PAIR(i + 1, `Pair ${i + 1}`)) } });
    expect(pairs()).toHaveLength(n);
    const list = screen.getByTestId('before-after').querySelector('ul') as HTMLElement;
    expect(list.className).toContain('grid-cols-1');
    if (n === 2) expect(list.className).toContain('sm:grid-cols-2');
    if (n === 3) expect(list.className).toContain('md:grid-cols-3');
    for (let i = 1; i <= n; i++) expect(screen.getByText(`Pair ${i}`).tagName).toBe('FIGCAPTION');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('החלקות');
  });

  it('draws three at most, and the heading in the site language when the owner wrote none', () => {
    draw({ props: { pairs: [PAIR(1), PAIR(2), PAIR(3), PAIR(4)] } });
    expect(pairs()).toHaveLength(3);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('blocks.beforeAfterTitle');
  });

  it('names each picture before or after, a slider each, and keeps the chips out of what is read', () => {
    draw({ props: { pairs: [PAIR(1, 'Curls'), PAIR(2)] } });
    const [first] = pairs();
    expect(within(first).getByAltText('blocks.before').getAttribute('src')).toBe(pic('b1'));
    expect(within(first).getByAltText('blocks.after').getAttribute('src')).toBe(pic('a1'));
    const sliders = screen.getAllByRole('slider');
    expect(sliders.map((s) => s.getAttribute('aria-label'))).toEqual(['blocks.beforeAfterHandle: Curls', 'blocks.beforeAfterHandle 2']);
    expect(sliders[0].getAttribute('aria-valuenow')).toBe('50');
    expect(sliders[0].getAttribute('aria-valuetext')).toBe('blocks.before 50%, blocks.after 50%');
    for (const chip of document.querySelectorAll('.lt-ba-chip')) expect(chip.getAttribute('aria-hidden')).toBe('true');
  });

  it('puts "before" on the reading side: the right in Hebrew, the left in English', () => {
    draw({ props: { pairs: [PAIR(1)] } });
    expect(frames()[0].hasAttribute('data-rtl')).toBe(true);
    expect(document.querySelector('.lt-ba-before .lt-ba-chip')?.getAttribute('data-at')).toBe('right');
    expect(document.querySelector('.lt-ba-after .lt-ba-chip')?.getAttribute('data-at')).toBe('left');
  });

  it('in English the other way round', () => {
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    expect(frames()[0].hasAttribute('data-rtl')).toBe(false);
    expect(document.querySelector('.lt-ba-before .lt-ba-chip')?.getAttribute('data-at')).toBe('left');
  });

  it('draws nothing for a block with no complete pair, the one still waiting for a picture left out', () => {
    const { container } = draw({ props: { pairs: [{ before: pic('b1'), after: '' }] } });
    expect(container.querySelector('[data-testid="before-after"]')).toBeNull();
  });

  it("draws the gallery's first two for a block made before its own pairs", () => {
    draw({ source: 'portfolio' });
    expect(pairs()).toHaveLength(1);
    expect(screen.getByAltText('blocks.before: Curls').getAttribute('src')).toBe(pic('g0'));
    expect(screen.getByAltText('blocks.after').getAttribute('src')).toBe(pic('g1'));
  });
});

describe('a mouse', () => {
  it('takes the line where it presses and drags it, one value kept when it lets go', () => {
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    const frame = frames()[0];
    boxed(frame);
    pointer(frame, 'pointerdown', { pointerType: 'mouse', clientX: 200 });
    expect(at(frame)).toBe('25');
    pointer(frame, 'pointermove', { pointerType: 'mouse', clientX: 380 });
    expect(at(frame)).toBe('70');
    expect(frame.getAttribute('data-near')).toBe('');
    pointer(frame, 'pointermove', { pointerType: 'mouse', clientX: 470 });
    expect(at(frame)).toBe('92.5');
    // Near the "after" edge its chip fades.
    expect(frame.getAttribute('data-near')).toBe('after');
    pointer(frame, 'pointerup', { pointerType: 'mouse', clientX: 470 });
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('93');
    // Moving without a press does nothing.
    pointer(frame, 'pointermove', { pointerType: 'mouse', clientX: 150 });
    expect(at(frame)).toBe('92.5');
  });

  it('is mirrored in Hebrew: "before" grows from the right', () => {
    draw({ props: { pairs: [PAIR(1)] } });
    const frame = frames()[0];
    boxed(frame);
    pointer(frame, 'pointerdown', { pointerType: 'mouse', clientX: 200 });
    expect(at(frame)).toBe('75');
    pointer(frame, 'pointerup', { pointerType: 'mouse', clientX: 200 });
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('75');
  });

  it('ignores a right button and a second finger', () => {
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    const frame = frames()[0];
    boxed(frame);
    pointer(frame, 'pointerdown', { pointerType: 'mouse', clientX: 200, button: 2 });
    expect(at(frame)).toBe('50');
    pointer(frame, 'pointerdown', { pointerType: 'touch', clientX: 200, isPrimary: false });
    pointer(frame, 'pointerup', { pointerType: 'touch', clientX: 200, isPrimary: false });
    expect(at(frame)).toBe('50');
  });
});

describe('a finger', () => {
  const start = () => {
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    const frame = frames()[0];
    boxed(frame);
    return frame;
  };

  it('leaves the page its up-and-down scroll: the frame pans only vertically, and a scroll leaves the line', async () => {
    const css = await sourceText('src/components/blocks/BeforeAfter.css');
    expect(css).toMatch(/\.lt-ba-frame \{[^}]*touch-action: pan-y;/);
    const frame = start();
    pointer(frame, 'pointerdown', { pointerType: 'touch', clientX: 200 });
    expect(at(frame)).toBe('50');
    // The browser takes the vertical swipe as a scroll and cancels the pointer.
    pointer(frame, 'pointercancel', { pointerType: 'touch', clientX: 200 });
    expect(at(frame)).toBe('50');
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('50');
  });

  it('takes the line with a sideways move past a few pixels', () => {
    const frame = start();
    pointer(frame, 'pointerdown', { pointerType: 'touch', clientX: 300 });
    pointer(frame, 'pointermove', { pointerType: 'touch', clientX: 300 + SLOP - 1 });
    expect(at(frame)).toBe('50');
    pointer(frame, 'pointermove', { pointerType: 'touch', clientX: 200 });
    expect(at(frame)).toBe('25');
    pointer(frame, 'pointerup', { pointerType: 'touch', clientX: 200 });
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('25');
  });

  it('jumps the line to a tap', () => {
    const frame = start();
    pointer(frame, 'pointerdown', { pointerType: 'touch', clientX: 140 });
    pointer(frame, 'pointerup', { pointerType: 'touch', clientX: 140 });
    expect(at(frame)).toBe('10');
    expect(frame.getAttribute('data-near')).toBe('before');
  });
});

describe('the keyboard', () => {
  it('moves the line 5% a press with the arrows, Home and End to its ends', () => {
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    const slider = screen.getByRole('slider');
    expect(slider.tabIndex).toBe(0);
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider.getAttribute('aria-valuenow')).toBe('55');
    expect(at(frames()[0])).toBe('55');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuenow')).toBe('45');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider.getAttribute('aria-valuenow')).toBe('0');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuenow')).toBe('0');
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider.getAttribute('aria-valuenow')).toBe('100');
  });

  it('in Hebrew the arrows still move the line the way they point', () => {
    draw({ props: { pairs: [PAIR(1)] } });
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuenow')).toBe('55');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider.getAttribute('aria-valuenow')).toBe('45');
  });

  it('moves one pair at a time', () => {
    draw({ props: { pairs: [PAIR(1), PAIR(2)] } });
    const [one, two] = screen.getAllByRole('slider');
    fireEvent.keyDown(one, { key: 'ArrowUp' });
    expect(one.getAttribute('aria-valuenow')).toBe('55');
    expect(two.getAttribute('aria-valuenow')).toBe('50');
  });
});

describe('held still', () => {
  it('rests in the middle with nothing moving by itself, and the visitor can still move the line', () => {
    still = true;
    language = 'en';
    draw({ props: { pairs: [PAIR(1)] } });
    const frame = frames()[0];
    expect(frame.hasAttribute('data-still')).toBe(true);
    expect(at(frame)).toBe('50');
    expect(frame.getAnimations?.() ?? []).toEqual([]);
    boxed(frame);
    pointer(frame, 'pointerdown', { pointerType: 'mouse', clientX: 400 });
    pointer(frame, 'pointerup', { pointerType: 'mouse', clientX: 400 });
    expect(at(frame)).toBe('75');
  });
});

describe('in the editor', () => {
  it('rests in the middle, takes no drag, and each picture and caption is its own field', () => {
    language = 'en';
    draw({ props: { title: 'Ours', pairs: [PAIR(1, 'One'), PAIR(2)] } }, true);
    const frame = frames()[0];
    expect(frame.hasAttribute('data-editing')).toBe(true);
    boxed(frame);
    pointer(frame, 'pointerdown', { pointerType: 'mouse', clientX: 150 });
    pointer(frame, 'pointerup', { pointerType: 'mouse', clientX: 150 });
    expect(at(frame)).toBe('50');
    expect(screen.getAllByRole('slider')[0].tabIndex).toBe(-1);
    const fields = [...document.querySelectorAll<HTMLElement>('[data-lt-edit]')].map((el) => `${el.dataset.ltEdit}:${el.dataset.ltKind}`);
    expect(fields).toEqual(expect.arrayContaining([
      'blocks.b7.props.title:text',
      'blocks.b7.props.pairs.0.before:image',
      'blocks.b7.props.pairs.0.after:image',
      'blocks.b7.props.pairs.0.caption:text',
      'blocks.b7.props.pairs.1.before:image',
      'blocks.b7.props.pairs.1.after:image',
      // An unwritten caption stands there, to be clicked and written.
      'blocks.b7.props.pairs.1.caption:text',
    ]));
    expect(screen.getByText('editor.pairCaption').tagName).toBe('FIGCAPTION');
  });

  it('keeps a pair still waiting for a picture, its empty half there to be picked', () => {
    draw({ props: { pairs: [{ before: '', after: pic('a1') }] } }, true);
    const empty = document.querySelector<HTMLElement>('[data-lt-edit="blocks.b7.props.pairs.0.before"]');
    expect(empty?.tagName).toBe('DIV');
    expect(empty?.textContent).toContain('editor.pickPicture');
    // In Hebrew "before" is the right half.
    expect((empty?.querySelector('.lt-ba-empty-inner') as HTMLElement).style.right).toBe('0px');
    expect(document.querySelector('[data-lt-edit="blocks.b7.props.pairs.0.after"]')?.tagName).toBe('IMG');
  });

  it("lets a block made before its own pairs be picked as a whole (its pictures are the gallery's)", () => {
    draw({ source: 'portfolio' }, true);
    expect(pairs()).toHaveLength(1);
    expect(document.querySelector('[data-lt-edit*="portfolio"]')).toBeNull();
    expect(document.querySelector('[data-lt-edit*="pairs"]')).toBeNull();
    expect(document.querySelector('[data-lt-edit="blocks.b7.props.title"]')).not.toBeNull();
  });
});

describe('older phones and the main script', () => {
  it('moves by clip-path and a transform that read one property: no frame loop, no container units, no svh, no color-mix', async () => {
    const css = await sourceText('src/components/blocks/BeforeAfter.css');
    const tsx = await sourceText('src/components/blocks/BeforeAfter.tsx');
    expect(css).toContain('clip-path: inset(0 calc(100% - var(--ba, 50) * 1%) 0 0)');
    expect(css).toContain('transform: translateX(calc((var(--ba, 50) - 50) * 1%))');
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/\b\d*(cqw|cqh|cqi|cqb|cqmin|cqmax|svh|lvh|dvh)\b|color-mix|@container/);
    expect(tsx).not.toMatch(/requestAnimationFrame|setInterval|animate\(/);
  });

  it('comes in its own part, named for the block', () => {
    expect(partsFor(configOf({ props: { pairs: [PAIR(1)] } }), '/').now).toContain('beforeAfter');
    expect(partsFor(WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, blocks: [{ id: 'b1', type: 'hero' }] }), '/').now).not.toContain('beforeAfter');
  });
});
