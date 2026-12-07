import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../components/Layout/Hero';
import Navbar from '../../components/Layout/Navbar';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { GAP } from '../../components/Layout/heroes/floating';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-758 'floating' (Erel's pick: Fancy Components' parallax floating, rebuilt):
 * the site's own pictures float at three depths round the centred words; a paid design.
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

const GALLERY = ['g1.jpg', 'g2.jpg', 'g3.jpg', 'g4.jpg', 'g5.jpg', 'g6.jpg', 'g7.jpg', 'g8.jpg'];
const config = (over: Partial<HeroConfig> = {}) => ({ ...new HeroConfig(true, 'סטודיו נועה', 'קרמיקה בעבודת יד', 'כלים לבית ולשולחן, בסדנה ברמת גן', 'hero.jpg', 'gradient', 'round', undefined, 'קביעת תור'), ...over }) as HeroConfig;
const services = [{ name: 'סדנת אובניים', durationMS: 3600000, image: 'wheel.jpg' }, { name: 'שיעור פרטי', durationMS: 3600000 }] as never[];

const hero = (props: Partial<React.ComponentProps<typeof Hero>> = {}, design: Record<string, unknown> = {}, editing = false) => (
  <EditContext.Provider value={{ editing }}>
    <MemoryRouter>
      <Hero
        config={config()}
        social={Social.fromJSON({ instagram: 'https://instagram.com/noa' })}
        phone="+972501234567"
        isContactVisible
        businessName="נועה"
        appointmentTypes={services}
        thumbs={GALLERY}
        design={DesignConfig.fromJSON({ heroLayout: 'floating', ...design })}
        {...props}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

const pictures = () => [...screen.getByTestId('hero-floating').querySelectorAll('img')];
/** A picture's written shift, px. */
const shift = (el: HTMLElement): [number, number] => {
  const m = el.style.transform.match(/translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/);
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};

/**
 * The device's cores: a device of 4 or fewer shows fewer pictures (heroes/common.ts lowEnd). jsdom reports the
 * machine's own count, and a CI runner has 4 or fewer, so every test here says which device it is.
 */
const cores = (n: number) => vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(n);

beforeEach(() => {
  still = false;
  language = 'he';
  cores(8);
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the floating hero (LT-758)', () => {
  it('has the one headline, the title over the subtitle in the site\'s colour, and the description', () => {
    render(hero());
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('סטודיו נועהקרמיקה בעבודת יד');
    expect(h1.querySelector('.text-primary-readable')?.textContent).toBe('קרמיקה בעבודת יד');
    expect(screen.getByText('כלים לבית ולשולחן, בסדנה ברמת גן')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('floats the site\'s own pictures, the hero\'s first and named, the rest silent, at three depths', () => {
    render(hero());
    const root = screen.getByTestId('hero-floating');
    const imgs = pictures();
    // Before it is measured it places a desktop's: seven of the nine (the hero's, the gallery's, the service's).
    expect(imgs.length).toBe(Number(root.getAttribute('data-pictures')));
    expect(imgs.length).toBe(7);
    expect(imgs[0].getAttribute('src')).toContain('hero.jpg');
    expect(imgs[0].getAttribute('alt')).toBe('נועה');
    expect(imgs[0].getAttribute('fetchpriority')).toBe('high');
    for (const img of imgs.slice(1)) expect(img.getAttribute('alt')).toBe('');
    const depths = new Set([...root.querySelectorAll('[data-depth]')].map((n) => n.getAttribute('data-depth')));
    expect(depths).toEqual(new Set(['0', '1', '2']));
    // Each keeps its own shape, in the site's corners, and drifts on the compositor.
    for (const img of imgs) {
      expect(img.className).toContain('rounded-design-card');
      expect(img.className).toContain('max-w-full');
      expect(img.className).toContain('lt-fl-drift');
      expect(img.style.getPropertyValue('--fl-t')).toMatch(/s$/);
    }
  });

  it('on a device of 4 cores or fewer shows fewer of them: six on a wide screen', () => {
    cores(4);
    render(hero());
    expect(pictures()).toHaveLength(6);
    const depths = new Set([...screen.getByTestId('hero-floating').querySelectorAll('[data-depth]')].map((n) => n.getAttribute('data-depth')));
    expect(depths).toEqual(new Set(['0', '1', '2']));
  });

  it('carries the site\'s own buttons once, as the owner chose them (the words stand on the page\'s colours)', () => {
    const { container } = render(hero({}, { buttonStyle: 'outline' }));
    const main = screen.getAllByRole('link', { name: 'קביעת תור' });
    expect(main).toHaveLength(1);
    expect(main[0].className).toContain('border-2');
    expect(main[0].className).not.toContain('bg-primary ');
    expect(container.querySelectorAll('a[href="#contact"]')).toHaveLength(1);
  });

  it('with fewer than three pictures is the full picture, and with no picture at all the type alone', () => {
    render(hero({ thumbs: ['g1.jpg'], appointmentTypes: [] }));
    expect(screen.queryByTestId('hero-floating')).toBeNull();
    // The full picture: the hero's photo across the fold, the title on it.
    const photo = screen.getByRole('img', { name: 'סטודיו נועה' });
    expect(photo.className).toContain('object-cover');
    expect(photo.closest('section')?.querySelector('h1')).not.toBeNull();
  });

  it('with fewer than three pictures and none of the hero\'s, the words alone', () => {
    const { container } = render(hero({ config: config({ heroImageSrc: '' }), thumbs: ['g1.jpg'], appointmentTypes: [] }));
    expect(screen.queryByTestId('hero-floating')).toBeNull();
    expect(container.querySelector('section img')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })[0].textContent).toBe('סטודיו נועה');
  });

  it('three pictures are enough, from the gallery alone', () => {
    render(hero({ config: config({ heroImageSrc: '' }), thumbs: ['a.jpg', 'b.jpg', 'c.jpg'], appointmentTypes: [] }));
    expect(pictures()).toHaveLength(3);
  });

  it('runs edge to edge over its own backdrop: no moving background under it', async () => {
    const { loadVantaDeps } = await import('../../components/Layout/vantaDeps');
    vi.mocked(loadVantaDeps).mockClear();
    render(hero());
    const section = screen.getByTestId('hero-floating').closest('section') as HTMLElement;
    expect(section.querySelector('.container')).toBeNull();
    expect(loadVantaDeps).not.toHaveBeenCalled();
  });

  it('held still (less motion asked), the pictures rest: no drift, no entrance, nothing written', () => {
    still = true;
    render(hero());
    const root = screen.getByTestId('hero-floating');
    expect(root.getAttribute('data-still')).toBe('true');
    for (const slot of root.querySelectorAll<HTMLElement>('[data-depth]')) expect(slot.style.transform).toBe('');
  });

  it('in the editor it stands still and every word and picture on it can be picked', () => {
    render(hero({}, {}, true));
    const root = screen.getByTestId('hero-floating');
    expect(root.getAttribute('data-still')).toBe('true');
    for (const path of ['components.hero.title', 'components.hero.subtitle', 'components.hero.description']) {
      expect(root.querySelector(`[data-lt-edit="${path}"]`)).not.toBeNull();
    }
    expect(root.querySelector('img[data-lt-edit="components.hero.heroImageSrc"]')).not.toBeNull();
    expect(root.querySelector('img[data-lt-edit="components.portfolio.items.0.url"]')).not.toBeNull();
  });

  it('as the page scrolls, writes each picture\'s place away from the words, and only while it moves', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    render(hero());
    const root = screen.getByTestId('hero-floating');
    // The first frame on arrival, then nothing more is asked.
    act(() => { while (frames.length) frames.shift()!(performance.now() + 16); });
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ top: -300, left: 0, width: 1280, height: 800, right: 1280, bottom: 500, x: 0, y: -300, toJSON: () => ({}) });
    act(() => { fireEvent.scroll(window); });
    expect(frames).toHaveLength(1);
    act(() => { frames.shift()!(performance.now() + 16); });
    const slots = [...root.querySelectorAll<HTMLElement>('[data-depth]')];
    const words = (root.querySelector('h1') as HTMLElement).parentElement as HTMLElement;
    expect(words).toBeTruthy();
    for (const slot of slots) {
      const [x, y] = shift(slot);
      expect(Math.hypot(x, y)).toBeGreaterThan(20);
      // Away from the words' centre: the shift points the way the picture already stands from it.
      const cx = parseFloat(slot.style.left) + parseFloat(slot.style.width) / 2 - 50;
      if (Math.abs(cx) > 5) expect(Math.sign(x)).toBe(Math.sign(cx));
    }
    // Nothing moves any more (the mouse is still): the loop has stopped; scrolled, the drift waits.
    expect(frames).toHaveLength(0);
    expect(root.hasAttribute('data-scrolled')).toBe(true);
  });

  it('follows the mouse only on a fine pointer', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: fine'), media: q, addEventListener() {}, removeEventListener() {} }));
    render(hero());
    const root = screen.getByTestId('hero-floating');
    act(() => { while (frames.length) frames.shift()!(performance.now() + 16); });
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ top: 0, left: 0, width: 1280, height: 800, right: 1280, bottom: 800, x: 0, y: 0, toJSON: () => ({}) });
    act(() => { root.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 1280, clientY: 800 })); });
    expect(frames.length).toBe(1);
    let t = performance.now();
    for (let i = 0; i < 400 && frames.length; i++) act(() => { frames.shift()!((t += 16)); });
    const near = root.querySelector<HTMLElement>('[data-depth="0"]')!;
    const far = root.querySelector<HTMLElement>('[data-depth="2"]')!;
    const xOf = (el: HTMLElement) => shift(el)[0];
    expect(xOf(near)).toBeGreaterThan(xOf(far));
    expect(xOf(near)).toBeLessThan(GAP);
    // A touch is no mouse.
    frames.length = 0;
    act(() => { root.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'touch', clientX: 0, clientY: 0 })); });
    expect(frames).toHaveLength(0);
  });

  it('is a paid design: the free plan shows the full picture instead', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { heroLayout: 'floating' }, blocks: [{ type: 'hero', variant: 'floating' }] });
    expect(free.design.heroLayout).toBe('fullbleed');
    expect(free.blocks[0].variant).toBe('fullbleed');
    expect(withoutPaidDesigns({ design: { heroLayout: 'floating' } }).design).toEqual({ heroLayout: 'fullbleed' });
  });

  it('paints the bar from the first frame, as over the parallax and the pendulum', () => {
    const cfg = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, blocks: [{ type: 'hero', variant: 'floating' }] });
    const { container } = render(<MemoryRouter><Navbar websiteConfig={cfg} isPreview /></MemoryRouter>);
    const bar = container.querySelector('nav')?.className ?? '';
    expect(bar).toContain('backdrop-blur-md');
    expect(bar).not.toContain('bg-transparent');
  });

  it('mirrors its pictures on a right-to-left page', () => {
    const lefts = (lang: string) => {
      language = lang;
      const { unmount } = render(hero({}, {}));
      const out = [...screen.getByTestId('hero-floating').querySelectorAll<HTMLElement>('[data-depth]')].map((s) => parseFloat(s.style.left) + parseFloat(s.style.width) / 2);
      unmount();
      return out;
    };
    const he = lefts('he');
    const en = lefts('en');
    expect(he.map((x, i) => Math.round(x + en[i]))).toEqual(he.map(() => 100));
  });
});
