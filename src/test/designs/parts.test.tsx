import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { render } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import Navbar from '../../components/Layout/Navbar';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { PARTS, loadPart, partsFor, partWaits, preloadAllParts, preloadParts, resetPartsForTest, type PartKey } from '../../designs/parts';

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
vi.stubGlobal('IntersectionObserver', NoopObserver);
Element.prototype.scrollIntoView = vi.fn();

vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));
vi.mock('../../services/AppointmentService', () => ({
  default: { getInstance: () => ({ getCalendar: vi.fn().mockResolvedValue({ busy: [], classes: [] }), getAvailability: vi.fn() }) },
}));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string) => key, language: 'he' }),
}));

const PRODUCTS = (n: number) => ({
  total: n,
  pages: true,
  items: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, slug: `p${i}`, name: `Product ${i}`, price: 10 + i, images: [{ url: `https://x/p${i}.jpg` }] })),
});
const PICTURES = Array.from({ length: 6 }, (_, i) => ({ url: `https://x/g${i}.jpg`, title: `g${i}` }));
const STEPS = [{ title: 'Pick' }, { title: 'Bake' }, { title: 'Collect' }];

/** A page of every block, each in a look that comes in its own part. */
const EVERY_BLOCK = [
  { type: 'hero', variant: 'collage' },
  { type: 'intro' },
  { type: 'features', variant: 'stack' },
  { type: 'gallery', variant: 'clothesline' },
  { type: 'products', variant: 'orbit' },
  { type: 'quote', variant: 'editorial' },
  { type: 'ledger' },
  { type: 'interlude' },
  { type: 'bookingBand', props: { text: 'Book now' } },
  { type: 'ticker' },
  { type: 'announcement', props: { text: 'Open on Friday' } },
  { type: 'manifesto', props: { text: 'Made by hand' } },
  { type: 'stats', props: { items: [{ value: '10', label: 'years' }] } },
  { type: 'pullQuote', props: { text: 'Lovely' } },
  { type: 'process', props: { steps: STEPS } },
  { type: 'priceCards' },
  { type: 'hours' },
  { type: 'photoPair' },
  { type: 'beforeAfter', props: { pairs: [{ before: 'https://x/b0.jpg', after: 'https://x/a0.jpg', caption: 'Curls' }] } },
  { type: 'mapStrip' },
  { type: 'logoMark' },
  { type: 'social' },
  { type: 'schedule' },
  { type: 'contact' },
  { type: 'footer' },
];

const configOf = (blocks: unknown[], extra: Record<string, unknown> = {}) => WebsiteConfig.fromJSON({
  ...RAW_AI_RESPONSE_SHAPE,
  address: { state: '', city: 'Haifa', street: 'Herzl 1', other: '' },
  social: { instagram: 'https://instagram.com/x', facebook: '', tiktok: '' },
  components: {
    ...RAW_AI_RESPONSE_SHAPE.components,
    portfolio: { ...RAW_AI_RESPONSE_SHAPE.components.portfolio, items: PICTURES },
    about: { ...RAW_AI_RESPONSE_SHAPE.components.about, features: [{ title: 'f', description: 'd' }] },
    testimonials: { visible: true, title: 't', items: [{ name: 'Dana', text: 'Great' }, { name: 'Lior', text: 'Lovely' }] },
  },
  products: PRODUCTS(4),
  blocks,
  ...extra,
});

/** The parts a page needs, then the page: it must not wait for a single one. */
const drawsAtOnce = async (config: WebsiteConfig) => {
  resetPartsForTest();
  await preloadParts(partsFor(config, '/').now);
  render(<ComposedPage config={config} jitter={getSiteJitter('parts-test')} isPreview={false} />);
  return partWaits();
};

describe('the design parts (LT-603)', () => {
  beforeEach(() => resetPartsForTest());
  afterAll(() => preloadAllParts());

  it('every part loads', async () => {
    for (const key of Object.keys(PARTS) as PartKey[]) {
      const mod = (await loadPart(key)) as Record<string, unknown>;
      expect(Object.keys(mod).length, key).toBeGreaterThan(0);
    }
  });

  it('a page of every block, each in a look of its own part, waits for nothing it named', async () => {
    expect(await drawsAtOnce(configOf(EVERY_BLOCK))).toBe(0);
  });

  it.each(['belt', 'hanger', 'coverflow', 'drops', 'well', 'bento', 'wall'])('products drawn as %s wait for nothing', async (variant) => {
    expect(await drawsAtOnce(configOf([{ type: 'products', variant }, { type: 'footer' }]))).toBe(0);
  });

  it.each(['curve', 'cascade', 'grid', 'filmstrip'])('a gallery drawn as %s waits for nothing', async (variant) => {
    expect(await drawsAtOnce(configOf([{ type: 'gallery', variant }]))).toBe(0);
  });

  it.each(['parallax', 'expand', 'aero', 'slant', 'mesh', 'fan', 'pendulum', 'floating', 'split'])('a hero drawn as %s waits for nothing', async (variant) => {
    expect(await drawsAtOnce(configOf([{ type: 'hero', variant }]))).toBe(0);
  });

  it.each(['paths', 'dots', 'grid', 'glow', 'diagonal'])('LT-758: the %s backdrop waits for nothing, and comes only with its decor', async (decor) => {
    const config = configOf([{ type: 'hero', variant: 'centered' }]);
    config.design.decor = decor as typeof config.design.decor;
    const key = decor === 'paths' ? 'heroPaths' : 'heroPattern';
    expect(partsFor(config, '/').now).toContain(key);
    expect(await drawsAtOnce(config)).toBe(0);
    expect(partsFor(configOf([{ type: 'hero', variant: 'centered' }]), '/').now).not.toContain(key);
  });

  it.each([['rotate', 'headline-rotate'], ['highlight', 'headline-mark'], ['wordfade', 'headline-words']])("LT-758: the title's %s waits for nothing, and comes only with it", async (headlineMotion, drawn) => {
    // Two services: something for the line to turn through.
    const services = [{ _id: 's1', name: 'Cut', price: '100', durationMS: 2400000 }, { _id: 's2', name: 'Beard', price: '60', durationMS: 1200000 }];
    const config = configOf([{ type: 'hero', variant: 'centered' }, { type: 'contact' }], { appointmentTypes: services });
    config.design.headlineMotion = headlineMotion as typeof config.design.headlineMotion;
    expect(partsFor(config, '/').now).toContain('headlineMotion');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(document.querySelector(`[data-testid="${drawn}"]`)).not.toBeNull();
    expect(partsFor(configOf([{ type: 'hero', variant: 'centered' }]), '/').now).not.toContain('headlineMotion');
  });

  it("LT-758: a value the site does not know asks for no part (it draws the plain title)", () => {
    const config = configOf([{ type: 'hero', variant: 'centered' }]);
    (config.design as unknown as Record<string, unknown>).headlineMotion = 'sparkle';
    expect(partsFor(config, '/').now).not.toContain('headlineMotion');
  });

  it('LT-758: the floating hero comes only with its look', () => {
    expect(partsFor(configOf([{ type: 'hero', variant: 'floating' }]), '/').now).toContain('heroFloating');
    expect(partsFor(configOf([{ type: 'hero', variant: 'fan' }]), '/').now).not.toContain('heroFloating');
  });

  it('LT-744: the dealt highlights wait for nothing, and come only with their look', async () => {
    const four = [{ title: 'a', description: 'd' }, { title: 'b', description: 'd' }, { title: 'c', description: 'd' }, { title: 'e', description: 'd' }];
    const config = configOf([{ type: 'features', variant: 'deal' }]);
    config.components.about.features = four as typeof config.components.about.features;
    expect(partsFor(config, '/').now).toContain('featureDeal');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(partsFor(configOf([{ type: 'features' }]), '/').now).not.toContain('featureDeal');
  });

  it('LT-744: the curtain footer waits for nothing, comes on every page of the site, and only with its look', async () => {
    const config = configOf([{ type: 'footer', variant: 'curtain' }]);
    expect(partsFor(config, '/').now).toContain('footerCurtain');
    expect(partsFor(config, '/products').now).toContain('footerCurtain');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(partsFor(configOf([{ type: 'footer' }]), '/').now).not.toContain('footerCurtain');
    // A footer drawn by the design's own look.
    const byToken = configOf([{ type: 'footer' }]);
    byToken.design.footerLayout = 'curtain';
    expect(partsFor(byToken, '/').now).toContain('footerCurtain');
  });

  it.each([['flip', 'featureFlip'], ['tilt', 'featureTilt'], ['fan', 'featureFan']] as const)('LT-758 (round 4): the highlights as %s wait for nothing, and come only with their look', async (variant, key) => {
    const four = [{ title: 'a', description: 'd' }, { title: 'b', description: 'd' }, { title: 'c', description: 'd' }, { title: 'e', description: 'd' }];
    const config = configOf([{ type: 'features', variant }]);
    config.components.about.features = four as typeof config.components.about.features;
    expect(partsFor(config, '/').now).toContain(key);
    expect(await drawsAtOnce(config)).toBe(0);
    for (const other of ['featureFlip', 'featureTilt', 'featureFan'].filter((k) => k !== key)) expect(partsFor(config, '/').now).not.toContain(other);
    expect(partsFor(configOf([{ type: 'features' }]), '/').now).not.toContain(key);
  });

  it("LT-758 (round 4): the stats counting up wait for nothing, come only with their look, and the band never loads them", async () => {
    const items = [{ value: '1,200', label: 'pieces' }, { value: '4.9', label: 'rating' }];
    const counting = configOf([{ type: 'hero', variant: 'fan', props: { items } }, { type: 'stats', variant: 'count', props: { items } }]);
    expect(partsFor(counting, '/').now).toContain('statsCount');
    expect(partsFor(counting, '/').now).not.toContain('stats');
    expect(await drawsAtOnce(counting)).toBe(0);
    const band = configOf([{ type: 'stats', props: { items } }]);
    expect(partsFor(band, '/').now).toContain('stats');
    expect(partsFor(band, '/').now).not.toContain('statsCount');
  });

  it("LT-765: the colour cards wait for nothing, come only with their look, and the band and the count never load them", async () => {
    const items = [{ value: '1,200', label: 'pieces' }, { value: '4.9', label: 'rating' }, { value: '24/7', label: 'online' }];
    const cards = configOf([{ type: 'hero', variant: 'fan', props: { items } }, { type: 'stats', variant: 'cards', props: { items } }]);
    expect(partsFor(cards, '/').now).toContain('statsCards');
    expect(partsFor(cards, '/').now).not.toContain('stats');
    expect(await drawsAtOnce(cards)).toBe(0);
    expect(document.querySelectorAll('li.lt-stat-card')).toHaveLength(3);
    for (const variant of [undefined, 'count']) {
      expect(partsFor(configOf([{ type: 'stats', ...(variant ? { variant } : {}), props: { items } }]), '/').now).not.toContain('statsCards');
    }
  });

  it('LT-758 (round 5): the before/after pairs wait for nothing, and come only with their block', async () => {
    const pairs = [{ before: 'https://x/b0.jpg', after: 'https://x/a0.jpg' }, { before: 'https://x/b1.jpg', after: 'https://x/a1.jpg' }];
    const config = configOf([{ type: 'hero', variant: 'centered' }, { type: 'beforeAfter', props: { title: 'Ours', pairs } }, { type: 'footer' }]);
    expect(partsFor(config, '/').now).toContain('beforeAfter');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(document.querySelectorAll('[data-testid="before-after-pair"]')).toHaveLength(2);
    expect(partsFor(configOf([{ type: 'hero', variant: 'centered' }, { type: 'footer' }]), '/').now).not.toContain('beforeAfter');
    // One hidden by the owner is not drawn, so its part is not asked for.
    expect(partsFor(configOf([{ type: 'beforeAfter', props: { pairs }, mod: { hidden: true } }]), '/').now).not.toContain('beforeAfter');
  });

  it('LT-758 (round 6): the open-now pill comes on every page once the owner turned it on, and nothing waits for it', async () => {
    const config = configOf([{ type: 'hero', variant: 'centered' }, { type: 'footer' }]);
    expect(partsFor(config, '/').now).not.toContain('openNow');
    config.components.navbar.openNow = true;
    for (const page of ['/', '/products', '/blog']) expect(partsFor(config, page).now).toContain('openNow');
    // Not yet here, the bar draws without it and waits for nothing.
    resetPartsForTest();
    const { unmount } = render(<Navbar websiteConfig={config} isPreview={false} />);
    expect(document.querySelector('[data-testid="open-now"]')).toBeNull();
    expect(partWaits()).toBe(0);
    unmount();
    // Named by the page, it is there with the bar's first frame.
    await preloadParts(partsFor(config, '/').now);
    render(<Navbar websiteConfig={config} isPreview={false} />);
    expect(document.querySelector('[data-testid="open-now"]')).not.toBeNull();
    expect(partWaits()).toBe(0);
  });

  it("LT-605: the hero's splash button waits for nothing, and comes only with its style", async () => {
    const config = configOf([{ type: 'hero', variant: 'split' }]);
    config.design.buttonStyle = 'splash';
    expect(partsFor(config, '/').now).toContain('splashButton');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(partsFor(configOf([{ type: 'hero', variant: 'split' }]), '/').now).not.toContain('splashButton');
  });

  it.each([['arrow', 'arrow-button'], ['shimmer', 'shimmer-button'], ['pulse', 'pulse-button']])("LT-758: the main button as %s waits for nothing, and comes only with its style", async (buttonStyle, testId) => {
    // LT-763: a main button only leads to a section on the page: here the contact one (no calendar on this page).
    const config = configOf([{ type: 'hero', variant: 'split' }, { type: 'contact' }]);
    config.design.buttonStyle = buttonStyle as typeof config.design.buttonStyle;
    expect(partsFor(config, '/').now).toContain('heroButtons');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(document.querySelector(`[data-testid="${testId}"]`)).not.toBeNull();
    for (const other of ['solid', 'splash', 'outline']) {
      const plain = configOf([{ type: 'hero', variant: 'split' }]);
      plain.design.buttonStyle = other as typeof plain.design.buttonStyle;
      expect(partsFor(plain, '/').now).not.toContain('heroButtons');
    }
  });

  it("LT-758: the free plan's solid button asks for no part (the running light and the rings give way to it)", () => {
    const config = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { buttonStyle: 'pulse' }, blocks: [{ type: 'hero', variant: 'split' }] });
    expect(partsFor(config, '/').now).not.toContain('heroButtons');
  });

  it('LT-758: the shining notice comes with the notice and waits for nothing', async () => {
    const config = configOf([{ type: 'hero', variant: 'split' }, { type: 'announcement', variant: 'shine', props: { text: 'Open on Friday' } }]);
    expect(partsFor(config, '/').now).toContain('announcement');
    expect(await drawsAtOnce(config)).toBe(0);
    expect(document.querySelector('[data-testid="announcement-shine"]')).not.toBeNull();
  });

  it("LT-605: the wall's products page and the two product pages come with the products' pages", () => {
    const wall = configOf([{ type: 'products', variant: 'wall' }]);
    expect(partsFor(wall, '/').now).toContain('productWall');
    expect(partsFor(wall, '/products').now).toContain('productWall');
    for (const [look, key] of [['stand', 'productStand'], ['stage', 'productStage']] as const) {
      const config = configOf([{ type: 'products' }]);
      config.design.productPageLayout = look;
      expect(partsFor(config, '/').soon).toContain(key);
      expect(partsFor(config, '/products/p1').now).toContain(key);
    }
  });

  it('a single product, drawn in full, waits for nothing', async () => {
    expect(await drawsAtOnce(configOf([{ type: 'products' }], { products: PRODUCTS(1) }))).toBe(0);
  });

  it('a page asks only for what it draws', () => {
    const { now } = partsFor(configOf([{ type: 'hero', variant: 'split' }, { type: 'faq' }, { type: 'contact' }, { type: 'footer' }]), '/');
    expect(now).toEqual([]);
  });

  it('a hidden block downloads nothing', () => {
    const { now } = partsFor(configOf([{ type: 'gallery', variant: 'clothesline', mod: { hidden: true } }, { type: 'footer' }]), '/');
    expect(now).not.toContain('galleryClothesline');
    expect(now).not.toContain('gallery');
  });

  it("a leads site leaves the booking flow out, a booking site's page brings it", () => {
    expect(partsFor(configOf([{ type: 'schedule' }], { conversion: 'lead' }), '/').now).not.toContain('schedule');
    expect(partsFor(configOf([{ type: 'schedule' }]), '/').now).toContain('schedule');
  });

  it("the products' pages load after the home page, or first on their own address", () => {
    const config = configOf([{ type: 'products' }]);
    expect(partsFor(config, '/').soon).toEqual(expect.arrayContaining(['productsPage', 'productPage']));
    expect(partsFor(config, '/').now).not.toContain('productsPage');
    expect(partsFor(config, '/products').now).toEqual(expect.arrayContaining(['productsPage', 'productPage', 'products']));
    expect(partsFor(config, '/products/p1').now).toContain('productPage');
  });

  it('a booking link brings its page and the booking flow before any config', () => {
    expect(partsFor(null, '/manage/abc').now).toEqual(expect.arrayContaining(['manage', 'schedule']));
  });

  it('a page from before blocks names its parts from its design', () => {
    const legacy = configOf([], { design: { heroLayout: 'collage', portfolioLayout: 'curve', productsLayout: 'belt', aboutLayout: 'stack', testimonialsLayout: 'editorial', servicesLayout: 'ledger', bookingBand: 'band', decor: 'sonar' } });
    expect(partsFor(legacy, '/').now).toEqual(expect.arrayContaining([
      'heroCollage', 'heroSonar', 'gallery', 'galleryCurve', 'products', 'productBelt', 'featureStack', 'editorialQuotes', 'ledger', 'bookingBand', 'interlude', 'schedule',
    ]));
  });

  it('the contact window waits in the quiet after the page shows', () => {
    expect(partsFor(configOf([{ type: 'footer' }]), '/').soon).toContain('contactModal');
  });
});

describe("the site's main script (LT-603)", () => {
  // Every source file, to follow the main script's static imports by hand.
  const sources = import.meta.glob('../../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const files = new Set(Object.keys(sources).filter((f) => !f.includes('/test/')));
  const resolve = (from: string, spec: string): string | null => {
    if (!spec.startsWith('.')) return null;
    const base = from.split('/').slice(0, -1);
    for (const part of spec.split('/')) {
      if (part === '..') base.pop();
      else if (part !== '.') base.push(part);
    }
    const path = base.join('/');
    for (const candidate of [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, `${path}/index.tsx`]) if (files.has(candidate)) return candidate;
    return null;
  };
  // `import x from`, `import { y } from`, `export … from` - not `import type`, not `import()`.
  const STATIC = /(?:^|\n)\s*(?:import|export)\s+(?!type\s)(?:[^'"()]*?\sfrom\s+)?['"]([^'"]+)['"]/g;
  const reachable = (entry: string): Set<string> => {
    const seen = new Set<string>([entry]);
    const queue = [entry];
    while (queue.length) {
      const file = queue.pop()!;
      for (const m of (sources[file] ?? '').matchAll(STATIC)) {
        const next = resolve(file, m[1]);
        if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return seen;
  };
  // Read from parts.tsx itself: one `key: () => import('…')` per part.
  const PART_FILES = (Object.keys(PARTS) as PartKey[]).map((key) => {
    const spec = new RegExp(`\\b${key}: \\(\\) => import\\('([^']+)'\\)`).exec(sources['../../designs/parts.tsx'] ?? '')?.[1] ?? '';
    return resolve('../../designs/parts.tsx', spec);
  });

  it("knows every part's file", () => {
    expect(PART_FILES.every(Boolean)).toBe(true);
  });

  it('reaches no part through a static import: a design imported straight into a section lands in every site', () => {
    const main = reachable('../../main.tsx');
    expect(main.size).toBeGreaterThan(50);
    expect(PART_FILES.filter((f) => f && main.has(f))).toEqual([]);
  });

});
