import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import postcss, { type AtRule, type Rule } from 'postcss';
import Hero from '../../components/Layout/Hero';
import { ArrowButton, PULSE_REACH, PulseButton, ShimmerButton, pulseScale } from '../../components/ui/HeroButtons';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';

/**
 * LT-758 (round 3, Erel's picks from Magic UI): three more looks of the hero's
 * main button. 'arrow' (free: it moves only when a mouse points at it) is a
 * pill with a dot that fills it, the words coming back with an arrow, filled
 * with the arrow on a phone; 'shimmer' (paid) a light running round its edge;
 * 'pulse' (paid) rings swelling out of it. Held still and in the editor each is
 * its plain still look; the moving two wait off screen and in a hidden tab.
 */

let still = false;
let language = 'he';
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => still }));
vi.mock('../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => new Promise(() => {})) }));

/** Every IntersectionObserver made, so a test can say a button left the screen. */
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
const tabHidden = (hidden: boolean) => act(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
});

const LABEL_HE = 'קביעת תור';
const LABEL_EN = 'Book a class';
const heroConfig = () => language === 'en'
  ? new HeroConfig(true, 'Handmade ceramics', 'A Jerusalem pottery studio', 'Everyday pieces', 'hero.jpg', 'gradient', 'round', undefined, LABEL_EN)
  : new HeroConfig(true, 'קרמיקה בעבודת יד', 'סטודיו ירושלמי לכלים', 'כלים שימושיים', 'hero.jpg', 'gradient', 'round', undefined, LABEL_HE);

const hero = (buttonStyle: string, heroLayout = 'centered', { editing = false }: { editing?: boolean } = {}) => (
  <EditContext.Provider value={{ editing }}>
    <MemoryRouter>
      <Hero
        config={heroConfig()}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'סדנה', durationMS: 3600000 }] as never[]}
        thumbs={['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg']}
        design={DesignConfig.fromJSON({ heroLayout, buttonStyle })}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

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
  Reflect.deleteProperty(document, 'hidden');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Read from disk: under vitest a CSS import (even ?raw) comes back empty.
const css = postcss.parse(await sourceText('src/components/ui/HeroButtons.css'));
const decls = (node: Rule | AtRule) => {
  const out: Record<string, string> = {};
  node.walkDecls((d) => { out[d.prop] = d.value; });
  return out;
};
const inKeyframes = (r: Rule) => r.parent?.type === 'atrule' && (r.parent as AtRule).name === 'keyframes';
const rulesOf = (selector: RegExp): Rule[] => {
  const found: Rule[] = [];
  css.walkRules((r) => { if (!inKeyframes(r) && selector.test(r.selector)) found.push(r); });
  return found;
};

describe("'arrow': the dot that fills the button, the words back with an arrow (free)", () => {
  it('draws the dot and the words, and the words again with an arrow pointing the way a Hebrew page reads', () => {
    render(hero('arrow'));
    const link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).toHaveAttribute('data-testid', 'arrow-button');
    expect(link).not.toHaveAttribute('data-still');
    expect(link.querySelector('.lt-arrow-dot')).not.toBeNull();
    expect(link.querySelector('.lt-arrow-text')?.textContent).toBe(LABEL_HE);
    expect(link.querySelector('.lt-arrow-go .lt-arrow-label')?.textContent).toBe(LABEL_HE);
    expect(link.querySelector('.lt-arrow-icon')?.getAttribute('class')).toContain('lucide-arrow-left');
    // The arrow is its icon: no calendar beside the words.
    expect(link.querySelector('.lucide-calendar')).toBeNull();
    // Both rows sit in one cell, hidden from screen readers (the link says its words once).
    expect(link.querySelector('.lt-arrow-stack')).toHaveAttribute('aria-hidden', 'true');
    // The site's corner (the default design's 'lg').
    expect(link.className).toContain('rounded-xl');
  });

  it('on an English page the arrow points right', () => {
    language = 'en';
    render(hero('arrow'));
    const link = screen.getByRole('link', { name: LABEL_EN });
    expect(link.querySelector('.lt-arrow-icon')?.getAttribute('class')).toContain('lucide-arrow-right');
  });

  it('held still and in the editor: one row, the words and the arrow, the words editable', () => {
    still = true;
    const { unmount } = render(hero('arrow'));
    let link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).toHaveAttribute('data-still');
    expect(link.querySelector('.lt-arrow-rest')).toBeNull();
    expect(link.querySelectorAll('.lt-arrow-label')).toHaveLength(1);
    unmount();
    still = false;
    render(hero('arrow', 'centered', { editing: true }));
    link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).toHaveAttribute('data-still');
    expect(link.querySelector('.lt-arrow-label')).toHaveAttribute('data-lt-edit', 'components.hero.cta');
  });

  it('moves only where a mouse can rest on it; a finger, less motion and the editor see it filled with the arrow', () => {
    // The base rule: filled in the site's colour, the resting row unseen.
    expect(decls(rulesOf(/^\.lt-arrow$/)[0])).toMatchObject({ background: 'rgb(var(--p))', color: 'rgb(var(--on))' });
    expect(decls(rulesOf(/^\.lt-arrow-rest$/)[0])).toMatchObject({ opacity: '0' });
    // Every rule that answers a pointer sits under (hover: hover) (LT-605: on iOS a hover move takes the first tap).
    const hovered = rulesOf(/:hover|:focus-visible/);
    expect(hovered.length).toBeGreaterThan(0);
    for (const r of hovered) expect({ s: r.selector, media: (r.parent as AtRule).params }).toEqual({ s: r.selector, media: '(hover: hover)' });
    // Pointed at, the dot grows to fill it: a scale, and the words go by transform and opacity.
    const grow = rulesOf(/:hover \.lt-arrow-dot/)[0];
    expect(decls(grow).transform).toMatch(/^scale\((\d+)\)$/);
    expect(Number(/scale\((\d+)\)/.exec(decls(grow).transform)?.[1]) * 0.5).toBeGreaterThanOrEqual(50); // rem across: covers a 400px button from its dot
  });

  it('the wider of its two rows holds the button: the words are never cut', () => {
    expect(decls(rulesOf(/^\.lt-arrow-stack$/)[0])).toMatchObject({ display: 'grid' });
    expect(decls(rulesOf(/^\.lt-arrow-stack > \*$/)[0])).toMatchObject({ 'grid-area': '1 / 1' });
  });
});

describe("'shimmer': a light running round the button's edge (paid)", () => {
  it("the light turns through a ring; the button keeps the site's icon and words", () => {
    render(hero('shimmer'));
    const link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).toHaveAttribute('data-testid', 'shimmer-button');
    expect(link.querySelector('.lt-shimmer-ring')).toHaveAttribute('aria-hidden', 'true');
    expect(link.querySelector('.lt-shimmer-label')?.textContent).toBe(LABEL_HE);
    expect(link.querySelector('.lucide-calendar')).not.toBeNull();
  });

  it('waits off screen and in a hidden tab, and runs again when seen', () => {
    render(hero('shimmer'));
    const link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).not.toHaveAttribute('data-asleep');
    seen(link, false);
    expect(link).toHaveAttribute('data-asleep');
    seen(link, true);
    expect(link).not.toHaveAttribute('data-asleep');
    tabHidden(true);
    expect(link).toHaveAttribute('data-asleep');
    tabHidden(false);
    expect(link).not.toHaveAttribute('data-asleep');
  });

  it('held still and in the editor: no light, the words editable', () => {
    render(hero('shimmer', 'centered', { editing: true }));
    const link = screen.getByRole('link', { name: LABEL_HE });
    expect(link.querySelector('.lt-shimmer-ring')).toBeNull();
    expect(link.querySelector('.lt-shimmer-label')).toHaveAttribute('data-lt-edit', 'components.hero.cta');
    expect(observers.flatMap((o) => o.els)).not.toContain(link);
  });

  it('turns on the compositor: one turning layer, paused by data-asleep', () => {
    const sweep = rulesOf(/^\.lt-shimmer-ring::before$/)[0];
    expect(decls(sweep).animation).toMatch(/^lt-shimmer-turn \S+ linear infinite$/);
    let turn: AtRule | undefined;
    css.walkAtRules('keyframes', (a) => { if (a.params === 'lt-shimmer-turn') turn = a; });
    expect(turn).toBeDefined();
    const props = new Set<string>();
    turn!.walkDecls((d) => { props.add(d.prop); });
    expect([...props]).toEqual(['transform']);
    expect(decls(rulesOf(/^\.lt-shimmer\[data-asleep\] \.lt-shimmer-ring::before$/)[0])).toMatchObject({ 'animation-play-state': 'paused' });
    // Seen only through a two-pixel ring: a mask of the ring's padding.
    expect(decls(rulesOf(/^\.lt-shimmer-ring$/)[0])).toMatchObject({ padding: '2px', '-webkit-mask-composite': 'xor', 'mask-composite': 'exclude' });
  });
});

describe("'pulse': soft rings swelling out of the button (paid)", () => {
  it('rings as wide above the button as beside it: a scale per side, from its size', () => {
    expect(PULSE_REACH).toBe(10);
    const s = pulseScale(300, 56)!;
    expect(300 * s.x - 300).toBeCloseTo(20);
    expect(56 * s.y - 56).toBeCloseTo(20);
    expect(pulseScale(0, 56)).toBeNull();
  });

  it('two rings behind the face, a half beat apart, sized from the button', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(250);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(50);
    render(hero('pulse'));
    const link = screen.getByRole('link', { name: LABEL_HE });
    expect(link).toHaveAttribute('data-testid', 'pulse-button');
    const rings = link.querySelectorAll('.lt-pulse-ring');
    expect(rings).toHaveLength(2);
    expect(rings[1].classList.contains('lt-pulse-late')).toBe(true);
    expect(link.style.getPropertyValue('--lt-pulse-x')).toBe('1.0800');
    expect(link.style.getPropertyValue('--lt-pulse-y')).toBe('1.4000');
    expect(within(link).getByText(LABEL_HE)).toHaveClass('lt-pulse-label');
  });

  it('waits off screen; held still it has no rings', () => {
    const { unmount } = render(hero('pulse'));
    const link = screen.getByRole('link', { name: LABEL_HE });
    seen(link, false);
    expect(link).toHaveAttribute('data-asleep');
    unmount();
    still = true;
    render(hero('pulse'));
    expect(screen.getByRole('link', { name: LABEL_HE }).querySelector('.lt-pulse-ring')).toBeNull();
  });

  it('grows by scale and fades by opacity (no animated shadow), the second ring by a negative delay', () => {
    let ring: AtRule | undefined;
    css.walkAtRules('keyframes', (a) => { if (a.params === 'lt-pulse-ring') ring = a; });
    const props = new Set<string>();
    ring!.walkDecls((d) => { props.add(d.prop); });
    expect([...props].sort()).toEqual(['opacity', 'transform']);
    expect(decls(rulesOf(/^\.lt-pulse-late$/)[0])['animation-delay']).toMatch(/^-/);
    expect(decls(rulesOf(/^\.lt-pulse\[data-asleep\] \.lt-pulse-ring$/)[0])).toMatchObject({ 'animation-play-state': 'paused' });
  });
});

describe('what old phones can draw', () => {
  it('no color-mix, no @property, no container or small-viewport units; every transition is a transform or an opacity', () => {
    const bare = css.clone();
    bare.walkComments((c) => { c.remove(); });
    expect(bare.toString()).not.toMatch(/color-mix|@property|\d(cqw|cqh|cqi|cqb|svh|dvh)\b/);
    css.walkDecls('transition', (d) => {
      for (const part of d.value.split(/,(?![^(]*\))/)) expect({ at: d.parent && (d.parent as Rule).selector, prop: part.trim().split(/\s+/)[0] }).toMatchObject({ prop: expect.stringMatching(/^(transform|opacity|none)$/) });
    });
    css.walkAtRules('keyframes', (a) => a.walkDecls((d) => expect(['transform', 'opacity']).toContain(d.prop)));
  });
});

describe('every hero draws the chosen button where its buttons stand, on a photo too', () => {
  it.each([
    ['arrow', 'arrow-button'],
    ['shimmer', 'shimmer-button'],
    ['pulse', 'pulse-button'],
  ])('%s', (buttonStyle, testId) => {
    for (const layout of ['image-right', 'centered', 'split', 'text-first', 'poster-split', 'poster-statement', 'fullbleed', 'parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'fan', 'pendulum', 'floating']) {
      const { unmount } = render(hero(buttonStyle, layout));
      // A photo under it does not turn it solid: each draws a fill of its own.
      expect({ layout, drawn: screen.queryAllByTestId(testId).length > 0 }).toEqual({ layout, drawn: true });
      unmount();
    }
  });
});

describe('the plan', () => {
  const served = (buttonStyle: string, motion?: boolean) => ({ ...RAW_AI_RESPONSE_SHAPE, ...(motion === undefined ? {} : { motion }), design: { stylePreset: 'crisp', buttonStyle } });

  it('without the paid designs the running light and the rings give way to the solid button; the arrow stays', () => {
    expect(WebsiteConfig.fromJSON(served('shimmer', false)).design.buttonStyle).toBe('solid');
    expect(WebsiteConfig.fromJSON(served('pulse', false)).design.buttonStyle).toBe('solid');
    expect(WebsiteConfig.fromJSON(served('arrow', false)).design.buttonStyle).toBe('arrow');
    expect(withoutPaidDesigns({ design: { buttonStyle: 'splash' } }).design).toEqual({ buttonStyle: 'splash' });
  });

  it('with them, or with no word on the plan (the wizard), every look is drawn', () => {
    for (const v of ['arrow', 'shimmer', 'pulse']) {
      expect(WebsiteConfig.fromJSON(served(v, true)).design.buttonStyle).toBe(v);
      expect(WebsiteConfig.fromJSON(served(v)).design.buttonStyle).toBe(v);
    }
  });

  it("a preset keeps its own button; the new looks come only by the site's choice", () => {
    for (const preset of ['crisp', 'electric', 'serene', 'festive', 'gallery']) expect(['solid', 'outline', 'ghost', 'gradient']).toContain(DesignConfig.fromJSON({ stylePreset: preset }).buttonStyle);
  });
});

describe('the parts on their own', () => {
  it('each takes its words, its corner and its width from the hero', () => {
    render(<>
      <ArrowButton href="#a" label="Go" className="rounded-none w-full" />
      <ShimmerButton href="#b" label="Shine" className="rounded-lg" />
      <PulseButton href="#c" label="Beat" className="rounded-xl" still />
    </>);
    expect(screen.getByRole('link', { name: 'Go' }).className).toContain('rounded-none w-full');
    expect(screen.getByRole('link', { name: 'Shine' })).toHaveAttribute('href', '#b');
    expect(screen.getByRole('link', { name: 'Beat' })).toHaveAttribute('data-still');
  });
});
