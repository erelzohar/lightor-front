import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import postcss, { type AtRule, type Rule } from 'postcss';
import Hero from '../../components/Layout/Hero';
import GradientButton from '../../components/ui/GradientButton';
import ComposedPage from '../../components/blocks/ComposedPage';
import Loading from '../../components/Loading';
import NotFound from '../../components/NotFound';
import Testimonials from '../../components/Layout/Testimonials';
import { TestimonialsConfig, TestimonialItem } from '../../models/TestimonialsConfig';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { getSiteJitter } from '../../services/seed';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';

/**
 * LT-759 (part 2, battery): a site that stands still asks for no frames. The
 * default main button's light and its fill's drift, the contact section's glow
 * and the loading screen's pulse moved through framer-motion's frame loop for
 * good: the page asked for a frame 60 times a second while nothing moved (the
 * glow, the one-colour fill), or while the compositor could move it alone (the
 * light), and the loading screen's endless fade left an endless copy running
 * after it went (a framer-motion 11 bug: a stopped animation it handed to the
 * browser samples itself with a copy that plays). Each is CSS or still now, the
 * same look. The testimonials' spotlight still turns by itself, but only where
 * it can be seen.
 */

// Every framer-motion element drawn, with its animation, so a test can say none moves for good.
const drawn = vi.hoisted(() => ({ endless: [] as { tag: string; animate: unknown; transition: Record<string, unknown> }[] }));
vi.mock('framer-motion', async (orig) => {
  const real = await orig<typeof import('framer-motion')>();
  const React = await import('react');
  const cache = new Map<string, unknown>();
  const forGood = (t: unknown): t is Record<string, unknown> => !!t && typeof t === 'object' && (t as { repeat?: unknown }).repeat === Infinity;
  const motion = new Proxy(real.motion, {
    get(target, key) {
      const C = Reflect.get(target, key);
      if (typeof key !== 'string' || key === 'create' || !/^[a-z]/.test(key)) return C;
      if (!cache.has(key)) {
        const Wrapped = React.forwardRef((props: Record<string, unknown>, ref) => {
          const t = props.transition as Record<string, unknown> | undefined;
          const nested = t && typeof t === 'object' ? Object.values(t).filter(forGood) : [];
          if (forGood(t) || nested.length) drawn.endless.push({ tag: key, animate: props.animate, transition: forGood(t) ? t : nested[0] });
          return React.createElement(C as React.ElementType, { ...props, ref });
        });
        cache.set(key, Wrapped);
      }
      return cache.get(key);
    },
  });
  return { ...real, motion };
});

let still = false;
let language = 'he';
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => still }));
vi.mock('../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => new Promise(() => {})) }));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

/** Every IntersectionObserver made, so a test can say the button left the screen. */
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
class NoopObserver { observe() {} unobserve() {} disconnect() {} }
const seen = (el: Element, on: boolean) => act(() => {
  for (const io of observers.filter((o) => o.els.includes(el))) io.cb([{ isIntersecting: on, target: el } as unknown as IntersectionObserverEntry], io as unknown as IntersectionObserver);
});
const tabHidden = (hidden: boolean) => act(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
});

const LABEL = 'קביעת תור';
const hero = (design: Record<string, unknown>, { editing = false }: { editing?: boolean } = {}) => (
  <EditContext.Provider value={{ editing }}>
    <MemoryRouter>
      <Hero
        config={new HeroConfig(true, 'קרמיקה בעבודת יד', 'סטודיו ירושלמי לכלים', 'כלים שימושיים', 'hero.jpg', 'gradient', 'round', undefined, LABEL)}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'סדנה', durationMS: 3600000 }] as never[]}
        thumbs={['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg']}
        design={DesignConfig.fromJSON(design)}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

/** A whole page of blocks, as a live site draws it. */
const page = (blocks: unknown[], design: Record<string, unknown> = {}) => render(
  <MemoryRouter>
    <ComposedPage
      config={WebsiteConfig.fromJSON({
        ...RAW_AI_RESPONSE_SHAPE,
        conversion: 'lead',
        contact: { phone: '0501234567', mail: 'hello@example.com' },
        design: { ...RAW_AI_RESPONSE_SHAPE.design, ...design },
        blocks,
      })}
      jitter={getSiteJitter('lt759')}
      isPreview={false}
    />
  </MemoryRouter>,
);

beforeEach(() => {
  still = false;
  language = 'he';
  observers = [];
  drawn.endless = [];
  // jsdom reports the machine's own cores: the heroes that ask say which device this is.
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
  vi.stubGlobal('IntersectionObserver', FakeIO);
  vi.stubGlobal('ResizeObserver', NoopObserver);
});
afterEach(() => {
  Reflect.deleteProperty(document, 'hidden');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Read from disk: under vitest a CSS import (even ?raw) comes back empty.
const css = postcss.parse(await sourceText('src/index.css'));
const decls = (node: Rule | AtRule) => {
  const out: Record<string, string> = {};
  node.walkDecls((d) => { out[d.prop] = d.value; });
  return out;
};
const inKeyframes = (r: Rule) => r.parent?.type === 'atrule' && (r.parent as AtRule).name === 'keyframes';
const ruleOf = (selector: string): Rule => {
  let found: Rule | undefined;
  css.walkRules((r) => { if (!inKeyframes(r) && r.selector === selector) found = r; });
  if (!found) throw new Error(`no rule ${selector}`);
  return found;
};
/** A keyframes block as [offset 0..1, { prop: value }], in order. */
const keyframesOf = (name: string): [number, Record<string, string>][] => {
  const out: [number, Record<string, string>][] = [];
  css.walkAtRules('keyframes', (a) => {
    if (a.params !== name) return;
    a.walkRules((r) => {
      for (const sel of r.selectors) out.push([sel === 'from' ? 0 : sel === 'to' ? 1 : parseFloat(sel) / 100, decls(r)]);
    });
  });
  return out.sort((x, y) => x[0] - y[0]);
};
/** The percentage a translateX(...%) keyframes block stands at, `at` (0..1) through a linear cycle. */
const translateAt = (frames: [number, Record<string, string>][], at: number): number => {
  const x = (v: string) => Number(/^translateX\((-?[\d.]+)%?\)$/.exec(v)?.[1]);
  for (let i = 0; i < frames.length - 1; i++) {
    const [a, fa] = frames[i];
    const [b, fb] = frames[i + 1];
    if (at >= a && at <= b) return b === a ? x(fb.transform) : x(fa.transform) + (x(fb.transform) - x(fa.transform)) * ((at - a) / (b - a));
  }
  throw new Error(`no keyframe around ${at}`);
};

describe('the default main button (gradient)', () => {
  it('is the default: a site that stores no button style draws it', () => {
    expect(DesignConfig.fromJSON({}).buttonStyle).toBe('gradient');
    render(hero({ heroLayout: 'centered' }));
    expect(screen.getByRole('link', { name: LABEL })).toHaveAttribute('data-testid', 'gradient-button');
  });

  const FILL = 'absolute inset-0 bg-gradient-to-r from-primary via-accent-violet to-primary dark:from-primary-dark dark:via-accent-cyan dark:to-primary-dark';

  it('draws its light as a CSS layer and its fill still: no framer-motion animation runs for good', () => {
    render(hero({ heroLayout: 'centered', buttonStyle: 'gradient' }));
    const link = screen.getByRole('link', { name: LABEL });
    const [fill, sheen] = Array.from(link.querySelectorAll(':scope > div')) as HTMLElement[];
    // The same pictures as before: the fill, and a light with a white middle.
    expect(fill.className).toBe(FILL);
    expect(sheen.className).toBe('lt-cta-sheen absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent');
    for (const layer of [fill, sheen]) {
      expect(layer).toHaveAttribute('aria-hidden', 'true');
      // Nothing writes it from script: no inline position, no inline transform.
      expect(layer.getAttribute('style')).toBeNull();
    }
    expect(drawn.endless).toEqual([]);
    // The button around them as it was: its colour, its corner, its clip, its words and icon.
    expect(link.className).toContain('bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark');
    expect(link.className).toContain('overflow-hidden');
    expect(link.className).toContain('rounded-xl');
    expect(link.textContent).toBe(LABEL);
    expect(link.querySelector('.lucide-calendar')).not.toBeNull();
  });

  it("its fill is one colour, so its old drift showed nothing: the gradient's middle colours are not the theme's", async () => {
    // Tailwind draws via-accent-violet / via-accent-cyan only for colours its theme names; it names none
    // (were they ever added, the fill would become a gradient, and whether it drifts a new decision).
    expect(await sourceText('tailwind.config.js')).not.toMatch(/accent/);
  });

  it('waits off screen and in a hidden tab, and moves again when seen', () => {
    render(hero({ heroLayout: 'centered', buttonStyle: 'gradient' }));
    const link = screen.getByRole('link', { name: LABEL });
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

  it('held still (less motion, "stop animations"): the same fill, no light, nothing to wait for', () => {
    still = true;
    render(hero({ heroLayout: 'centered', buttonStyle: 'gradient' }));
    const link = screen.getByRole('link', { name: LABEL });
    expect(link.querySelector('.lt-cta-sheen')).toBeNull();
    expect(Array.from(link.querySelectorAll(':scope > div')).map((d) => d.className)).toEqual([FILL]);
    expect(observers.flatMap((o) => o.els)).not.toContain(link);
    expect(link).not.toHaveAttribute('data-asleep');
    expect(drawn.endless).toEqual([]);
  });

  it('in the editor it moves as it always did, and the words stay the editor\'s', () => {
    render(hero({ heroLayout: 'centered', buttonStyle: 'gradient' }, { editing: true }));
    const link = screen.getByRole('link', { name: LABEL });
    expect(link.querySelector('.lt-cta-sheen')).not.toBeNull();
    expect(link.querySelector('[data-lt-edit="components.hero.cta"]')?.textContent).toBe(LABEL);
  });

  it('the light crosses and waits as framer-motion moved it, on the compositor', () => {
    expect(decls(ruleOf('.lt-cta-sheen'))).toMatchObject({ animation: 'lt-cta-sheen 4.5s linear infinite' });
    // Physical (translateX), as framer-motion's slide was: the same in a Hebrew and an English page.
    css.walkRules((r) => { if (/lt-cta/.test(r.selector)) expect(r.selector).not.toMatch(/rtl|ltr/); });
    // Only a transform moves (the compositor's).
    const sheen = keyframesOf('lt-cta-sheen');
    for (const [, d] of sheen) expect(Object.keys(d)).toEqual(['transform']);
    // The old light: from -100% to 100% of its width in 1.5 s, linear, then 3 s at 100% (off the button), again.
    for (let t = 0; t < 4.5; t += 0.05) {
      const old = -100 + 200 * Math.min(1, t / 1.5);
      expect(translateAt(sheen, t / 4.5)).toBeCloseTo(old, 2);
    }
    // Off screen and in a hidden tab it waits.
    expect(decls(ruleOf('[data-asleep] > .lt-cta-sheen'))).toMatchObject({ 'animation-play-state': 'paused' });
  });

  it('on its own: takes its words, its corner and its width from the hero', () => {
    render(<GradientButton href="#contact" label="Go" className="rounded-none w-full" icon={<i data-testid="icon" />} />);
    const link = screen.getByRole('link', { name: 'Go' });
    expect(link).toHaveAttribute('href', '#contact');
    expect(link.className).toContain('rounded-none w-full');
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });
});

describe('the contact section\'s glow', () => {
  it.each(['split', 'stacked'])('%s: a still picture behind the section, the size of the box (no position ever moved it)', (variant) => {
    page([{ id: 'c', type: 'contact', variant }]);
    const glow = screen.getByTestId('contact-glow');
    expect(glow.tagName).toBe('DIV');
    expect(glow.className).toBe('absolute inset-0 opacity-30');
    const style = glow.getAttribute('style') ?? '';
    expect(style).toContain('radial-gradient(circle at center, rgb(var(--color-primary) / 0.18) 0%, transparent 50%)');
    expect(style).toContain('background-size: 100% 100%');
    expect(style).not.toContain('background-position');
    expect(drawn.endless).toEqual([]);
  });
});

describe('a resting page of the default designs runs nothing for good', () => {
  it.each([
    'image-right', 'centered', 'split', 'text-first', 'poster-split', 'poster-statement', 'fullbleed', 'parallax',
    'expand', 'aero', 'collage', 'slant', 'mesh', 'fan', 'pendulum', 'floating',
  ])('the %s hero over the default contact, with the default button', (heroLayout) => {
    page([
      { id: 'h', type: 'hero', variant: heroLayout },
      { id: 'i', type: 'intro', variant: 'plain' },
      { id: 'c', type: 'contact' },
      { id: 'f', type: 'footer' },
    ], { buttonStyle: 'gradient', heroLayout, contactLayout: 'split' });
    expect(screen.getAllByTestId('gradient-button').length).toBeGreaterThan(0);
    expect(drawn.endless).toEqual([]);
  });

  it.each(['split', 'stacked', 'poster', 'editorial', 'statement', 'band', 'cards', 'bubbles'])('the %s contact', (contactLayout) => {
    page([{ id: 'h', type: 'hero' }, { id: 'c', type: 'contact', variant: contactLayout }, { id: 'f', type: 'footer' }], { buttonStyle: 'gradient', contactLayout });
    expect(drawn.endless).toEqual([]);
  });
});

describe("the testimonials' spotlight (one voice at a time, turning by itself)", () => {
  const voices = new TestimonialsConfig(true, 'המלצות', [1, 2, 3].map((i) => new TestimonialItem(`נועה ${i}`, `המלצה ${i}`)));
  const turnedTo = () => screen.getAllByRole('tab').findIndex((tab) => tab.getAttribute('aria-selected') === 'true') + 1;
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('turns every 6 s while it can be seen; scrolled away or in a hidden tab it waits, then turns on', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Testimonials config={voices} tone="bg" layout="spotlight" />);
      const section = container.querySelector('#testimonials') as HTMLElement;
      expect(turnedTo()).toBe(1);
      wait(6000);
      expect(turnedTo()).toBe(2);
      // Scrolled away: no turn (each turn is a framer-motion fade the page drew for nobody).
      seen(section, false);
      wait(12000);
      expect(turnedTo()).toBe(2);
      seen(section, true);
      wait(6000);
      expect(turnedTo()).toBe(3);
      tabHidden(true);
      wait(12000);
      expect(turnedTo()).toBe(3);
      tabHidden(false);
      wait(6000);
      expect(turnedTo()).toBe(1);
      // Read out as before: quiet while it turns by itself, whether or not it is on screen.
      expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'off');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a voice the visitor picks stays, and is read out', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Testimonials config={voices} tone="bg" layout="spotlight" />);
      act(() => { screen.getAllByRole('tab')[2].click(); });
      wait(12000);
      expect(turnedTo()).toBe(3);
      expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'polite');
      expect(observers.flatMap((o) => o.els)).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the loading screen', () => {
  it('pulses by CSS: nothing of framer-motion runs for good, so nothing is left behind when it goes', () => {
    const { container, rerender } = render(<Loading isLoading />);
    const beat = container.querySelector('.lt-loading-beat') as HTMLElement;
    const fade = container.querySelector('.lt-loading-fade') as HTMLElement;
    const halo = container.querySelector('.lt-loading-halo') as HTMLElement;
    expect(beat.className).toBe('w-32 h-32 relative lt-loading-beat');
    expect(fade.querySelector('img')).toHaveAttribute('src', '/lightor-loading.webp');
    expect(halo.className).toContain('rounded-full blur-2xl');
    for (const el of [beat, fade, halo]) expect(el.getAttribute('style')).toBeNull();
    expect(drawn.endless).toEqual([]);
    rerender(<Loading isLoading={false} />);
  });

  it('the same moves: the logo grows and fades and back every 1.5 s, the glow behind it grows and turns every 3 s, back the same way', () => {
    expect(decls(ruleOf('.lt-loading-beat')).animation).toBe('lt-loading-beat 1.5s cubic-bezier(0.22, 1, 0.36, 1) infinite alternate');
    expect(decls(ruleOf('.lt-loading-fade')).animation).toBe('lt-loading-fade 1.5s ease-in-out infinite alternate');
    expect(decls(ruleOf('.lt-loading-halo')).animation).toBe('lt-loading-halo 3s ease-in-out infinite alternate');
    expect(keyframesOf('lt-loading-beat')).toEqual([[0, { transform: 'scale(1)' }], [0.5, { transform: 'scale(1.2)' }], [1, { transform: 'scale(1)' }]]);
    expect(keyframesOf('lt-loading-fade')).toEqual([[0, { opacity: '0.5' }], [0.5, { opacity: '1' }], [1, { opacity: '0.5' }]]);
    expect(keyframesOf('lt-loading-halo')).toEqual([[0, { transform: 'scale(1) rotate(0deg)' }], [0.5, { transform: 'scale(1.2) rotate(180deg)' }], [1, { transform: 'scale(1) rotate(0deg)' }]]);
  });
});

describe('the not-found page', () => {
  it('its endless fades stay in framer-motion\'s own loop (\'mirror\'), so the home page its button opens asks for nothing', () => {
    render(<MemoryRouter><NotFound /></MemoryRouter>);
    const fades = drawn.endless.filter((e) => e.animate && typeof e.animate === 'object' && 'opacity' in (e.animate as object));
    expect(fades).toHaveLength(3);
    for (const f of fades) {
      // Its moves go there and back the same way (a loop and a mirror draw them alike).
      const a = f.animate as Record<string, unknown[]>;
      for (const values of Object.values(a)) expect(values).toEqual([...values].reverse());
      expect(f.transition.repeatType).toBe('mirror');
    }
  });
});
