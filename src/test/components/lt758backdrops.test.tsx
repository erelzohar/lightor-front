import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../components/Layout/Hero';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { loadVantaDeps } from '../../components/Layout/vantaDeps';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-758: two kinds of backdrop behind the hero's words: Kokonut's flowing lines
 * ('paths', paid) and Pattern Craft's still patterns ('dots', 'grid', 'glow',
 * 'diagonal', free). Each gives way where the words stand.
 */

let still = false;
let language = 'he';
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => still }));
vi.mock('../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => new Promise(() => {})) }));

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}

const config = () => new HeroConfig(true, 'סטודיו נועה', 'קרמיקה בעבודת יד', 'כלים לבית ולשולחן', 'hero.jpg', 'gradient', 'round', undefined, 'קביעת תור');

const hero = (decor: string, heroLayout = 'centered', editing = false) => (
  <EditContext.Provider value={{ editing }}>
    <MemoryRouter>
      <Hero
        config={config()}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'סדנה', durationMS: 3600000 }] as never[]}
        thumbs={['a.jpg', 'b.jpg', 'c.jpg']}
        design={DesignConfig.fromJSON({ heroLayout, decor })}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

/** A laid-out page: the hero 1280 x 800, its words in the middle. */
const layOut = () => {
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const tag = this.tagName;
    if (tag === 'SECTION') return box(0, 0, 1280, 800) as DOMRect;
    if (tag === 'H1') return box(340, 300, 600, 160) as DOMRect;
    if (tag === 'P') return box(400, 480, 480, 60) as DOMRect;
    if (tag === 'A' || tag === 'BUTTON') return box(520, 560, 240, 56) as DOMRect;
    return box(0, 0, 0, 0) as DOMRect;
  });
};

/**
 * The device's cores: the lines draw fewer depths on 4 or fewer (heroes/common.ts lowEnd). jsdom reports the
 * machine's own count, and a CI runner has 4 or fewer, so every test here says which device it is.
 */
const cores = (n: number) => vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(n);

beforeEach(() => {
  still = false;
  language = 'he';
  cores(8);
  vi.mocked(loadVantaDeps).mockClear();
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the flowing lines behind the words (LT-758 paths)', () => {
  it('draws three depths of lines, the far one in the text colour and the near two in the site\'s colour, out of the reader\'s way', () => {
    render(hero('paths'));
    const paths = screen.getByTestId('hero-paths');
    expect(paths.getAttribute('aria-hidden')).toBe('true');
    expect(paths.className).toContain('pointer-events-none');
    const layers = [...paths.querySelectorAll('svg')];
    expect(layers).toHaveLength(3);
    expect(layers[0].getAttribute('class')).toContain('text-light-text');
    expect(layers[2].getAttribute('class')).toContain('text-primary');
    for (const layer of layers) {
      expect(layer.querySelectorAll('path')).toHaveLength(14);
      expect(layer.getAttribute('class')).toContain('lt-paths-layer');
      expect(layer.style.getPropertyValue('--lp-t')).toMatch(/s$/);
    }
  });

  it('on a device of 4 cores or fewer draws two depths, the near ones, of 9 lines each', () => {
    cores(4);
    render(hero('paths'));
    const paths = screen.getByTestId('hero-paths');
    expect(paths.getAttribute('data-layers')).toBe('2');
    const layers = [...paths.querySelectorAll('svg')];
    expect(layers.map((l) => l.getAttribute('data-depth'))).toEqual(['1', '2']);
    for (const layer of layers) expect(layer.getAttribute('class')).toContain('text-primary');
    expect(paths.querySelectorAll('path')).toHaveLength(18);
  });

  it('is its own backdrop: no moving background under it, no half veil over it', () => {
    const { container } = render(hero('paths'));
    expect(loadVantaDeps).not.toHaveBeenCalled();
    expect(container.querySelector('section > .bg-light-bg\\/50')).toBeNull();
  });

  it('waits for the words to be found before it shows, then veils them in the page\'s own colour', () => {
    render(hero('paths'));
    expect(screen.getByTestId('hero-paths').querySelector('.opacity-0')).not.toBeNull();
    screen.getByTestId('hero-paths').remove();
    layOut();
    render(hero('paths'));
    const all = screen.getAllByTestId('hero-paths');
    const paths = all[all.length - 1];
    expect(paths.querySelector('.lt-paths-on')).not.toBeNull();
    // A still box of the page's own colour over the words' union (320..960 x 280..636, padded), soft at its edges.
    const veil = within(paths).getByTestId('paths-veil');
    expect([veil.style.left, veil.style.top, veil.style.width, veil.style.height]).toEqual(['248px', '208px', '784px', '500px']);
    expect(veil.style.backgroundImage).toContain('var(--lt-veil)');
    expect(paths.querySelector('.lt-paths-veil')).not.toBeNull();
  });

  it('held still (less motion asked) or in the editor, it rests', () => {
    still = true;
    const { unmount } = render(hero('paths'));
    expect(screen.getByTestId('hero-paths').getAttribute('data-still')).toBe('true');
    unmount();
    still = false;
    render(hero('paths', 'centered', true));
    expect(screen.getByTestId('hero-paths').getAttribute('data-still')).toBe('true');
  });

  it('is a paid design: the free plan shows the hero\'s own background', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { decor: 'paths' } });
    expect(free.design.decor).toBe('none');
    expect(withoutPaidDesigns({ design: { decor: 'paths' } }).design).toEqual({ decor: 'none' });
    render(hero('none'));
    expect(screen.queryByTestId('hero-paths')).toBeNull();
    expect(loadVantaDeps).toHaveBeenCalled();
  });

  it('is mirrored on a right-to-left page', () => {
    const firstX = () => Number((screen.getByTestId('hero-paths').querySelector('path')?.getAttribute('d') ?? '').slice(1).split(' ')[0]);
    language = 'en';
    const { unmount } = render(hero('paths'));
    const ltr = firstX();
    unmount();
    language = 'he';
    render(hero('paths'));
    expect(Math.round(firstX() + ltr)).toBe(1280);
  });
});

describe('the still patterns behind the words (LT-758 dots, grid, glow, diagonal)', () => {
  it.each(['dots', 'grid', 'glow', 'diagonal'])('%s: its own paint, clear where the words stand, nothing moving', (kind) => {
    layOut();
    const { container } = render(hero(kind));
    const pattern = screen.getByTestId('hero-pattern');
    expect(pattern.getAttribute('data-pattern')).toBe(kind);
    expect(pattern.getAttribute('aria-hidden')).toBe('true');
    const paint = pattern.querySelector(`.lt-pat-${kind}`) as HTMLElement;
    expect(paint).not.toBeNull();
    const mask = paint.style.getPropertyValue('mask-image') || paint.style.getPropertyValue('-webkit-mask-image');
    if (kind === 'glow') {
      // An oval round the words, the light shining over them from the top's middle.
      expect(mask).toContain(`${Math.ceil(320 * Math.SQRT2)}px ${Math.ceil(178 * Math.SQRT2)}px at 640px 458px, transparent 0, transparent 100%`);
      expect(paint.style.getPropertyValue('--lt-glow-x')).toBe('50%');
    } else {
      expect(mask).toContain('transparent 320px, transparent 960px');
      expect(mask).toContain('transparent 280px, transparent 636px');
    }
    // Faded under the bar, but a glow keeps the top it shines from.
    expect(pattern.className).toContain(kind === 'glow' ? 'lt-pat-foot' : 'lt-pat-edges');
    expect(loadVantaDeps).not.toHaveBeenCalled();
    expect(container.querySelector('section > .bg-light-bg\\/50')).toBeNull();
    expect(container.querySelector('[class*="animate"]')).toBeNull();
  });

  it('draws nothing under the words before they are found', () => {
    render(hero('grid'));
    expect(screen.getByTestId('hero-pattern').children).toHaveLength(0);
  });

  it('are free: the free plan keeps them', () => {
    for (const decor of ['dots', 'grid', 'glow', 'diagonal']) {
      expect(withoutPaidDesigns({ design: { decor } }).design).toEqual({ decor });
    }
  });

  it('stand behind the hero\'s words, not behind a hero that runs edge to edge over its own backdrop', () => {
    render(hero('dots', 'parallax'));
    expect(screen.queryByTestId('hero-pattern')).toBeNull();
    render(hero('paths', 'floating'));
    expect(screen.queryByTestId('hero-paths')).toBeNull();
  });

  it('behind the split hero, a fan and a statement too', () => {
    for (const layout of ['split', 'fan', 'poster-statement', 'image-right']) {
      const { unmount } = render(hero('glow', layout));
      expect({ layout, pattern: !!screen.queryByTestId('hero-pattern') }).toEqual({ layout, pattern: true });
      unmount();
    }
  });
});
