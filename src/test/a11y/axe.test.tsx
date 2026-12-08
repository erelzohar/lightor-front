import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import axe from 'axe-core';
import ComposedPage from '../../components/blocks/ComposedPage';
import { MemoryRouter } from 'react-router-dom';
import ProductsPage from '../../components/products/ProductsPage';
import ProductPage from '../../components/products/ProductPage';
import BlogPage from '../../components/blog/BlogPage';
import PostPage from '../../components/blog/PostPage';
import WebConfigService from '../../services/WebConfigService';
import Navbar from '../../components/Layout/Navbar';
import Schedule from '../../components/Layout/Schedule/Schedule';
import AccessibilityMenu from '../../components/a11y/AccessibilityMenu';
import AccessibilityStatement from '../../components/a11y/AccessibilityStatement';
import { MaterialSelect } from '../../components/Layout/Schedule/ScheduleForms';
import { ListChecks } from 'lucide-react';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { openStatement, closeStatement } from '../../services/a11yStatement';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-356 — the automatic accessibility check. axe-core (the engine behind
 * most accessibility checkers) runs over a full page of every section, the
 * booking flow step by step, and the accessibility menu and statement, in
 * Hebrew, English and Arabic. Any WCAG 2.x A/AA violation it can see fails
 * the build, so what phase 2 fixed cannot quietly break again.
 *
 * What jsdom cannot judge is switched off: colour contrast (no rendering;
 * the palette clamps in services/contrast cover it) and landmarks/regions
 * (a component rendered alone has no page around it).
 */

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
vi.stubGlobal('IntersectionObserver', NoopObserver);
Element.prototype.scrollIntoView = vi.fn();

let lang = 'he';
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));
vi.mock('../../services/AppointmentService', () => ({
  default: { getInstance: () => ({ getCalendar: vi.fn().mockResolvedValue({ busy: [], classes: [] }), getAvailability: vi.fn() }) },
}));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
    language: lang,
    setLanguage: () => {},
    setContentLanguage: () => {},
  }),
}));

const ITEMS = [1, 2, 3, 4].map((n) => ({ url: `https://picsum.photos/seed/${n}/800/600`, title: `Work ${n}`, description: `About ${n}`, alt: `A finished piece of work, number ${n}` }));

const fullConfig = (blocks: unknown[]) => WebsiteConfig.fromJSON({
  ...RAW_AI_RESPONSE_SHAPE,
  components: {
    ...RAW_AI_RESPONSE_SHAPE.components,
    portfolio: { visible: true, title: 'Gallery', description: 'Our work', items: ITEMS },
    testimonials: { visible: true, title: 'Reviews', items: [{ name: 'Noa', text: 'Great' }, { name: 'Dan', text: 'Lovely' }] },
    faq: { visible: true, title: 'Questions', items: [{ question: 'Parking?', answer: 'Yes' }, { question: 'Cards?', answer: 'Yes' }] },
    about: { visible: true, title: 'About', description: 'd', paragraphs: { intro: 'We cut hair.', mission: 'Well.' }, features: [{ icon: 'Star', title: 'Fast', description: 'Quick' }] },
  },
  appointmentTypes: [
    { _id: 's1', name: 'Haircut', price: '100', durationMS: '2400000' },
    { _id: 's2', name: 'Beard', price: '60', durationMS: '1200000' },
  ],
  blocks,
});

const BLOCKS = [
  { type: 'hero' }, { type: 'intro' }, { type: 'features' }, { type: 'gallery' }, { type: 'quote' },
  { type: 'faq' }, { type: 'ledger' }, { type: 'process', props: { steps: [{ title: 'Pick' }, { title: 'Come' }] } },
  { type: 'hours' }, { type: 'schedule' }, { type: 'contact' }, { type: 'footer' },
];

const RULES: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  rules: {
    'color-contrast': { enabled: false },
    region: { enabled: false },
  },
};

const violationsIn = async (node: Element): Promise<string[]> => {
  const result = await axe.run(node, RULES);
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
};

describe.each(['he', 'en', 'ar'])('no WCAG A/AA violation axe can see (%s)', (language) => {
  beforeEach(() => {
    lang = language;
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'en' ? 'ltr' : 'rtl';
    act(() => closeStatement());
  });

  it('a page with every common section', async () => {
    const { container } = render(<ComposedPage config={fullConfig(BLOCKS)} jitter={getSiteJitter('axe')} isPreview />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it('every products layout, and a single product (LT-540)', async () => {
    const product = (i: number) => ({
      id: `p${i}`, slug: `p-${i}`, name: `Product ${i}`, summary: 'Made by hand', price: 12000, category: i % 2 ? 'Rings' : 'Chains',
      images: [{ url: `a${i}.webp` }, { url: `b${i}.webp` }], details: ['925 silver'], description: 'Words', soldOut: i === 2,
    });
    const shelf = { total: 6, pages: true, items: Array.from({ length: 6 }, (_, i) => product(i)) };
    for (const variant of ['well', 'swap', 'bento', 'list', 'belt', 'hanger', 'coverflow', 'orbit']) {
      const config = fullConfig([{ type: 'products', variant }]);
      config.products = shelf;
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect([variant, ...(await violationsIn(container))]).toEqual([variant]);
      unmount();
    }
    const one = fullConfig([{ type: 'products' }]);
    one.products = { total: 1, pages: false, items: [product(0)] };
    const { container } = render(<ComposedPage config={one} jitter={getSiteJitter('axe')} isPreview />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it('the highlights in orbs and the steps as pinned notes (LT-583)', async () => {
    const config = fullConfig([
      { type: 'features', variant: 'orbs' },
      { type: 'process', variant: 'pinned', props: { title: 'How', steps: [{ title: 'Pick', text: 'One' }, { title: 'Come' }, { title: 'Enjoy', text: 'Three' }] } },
    ]);
    config.components.about.features = [
      { icon: 'Star', title: 'Fast', description: 'Quick' }, { icon: 'Heart', title: 'Kind', description: 'Warm' }, { icon: 'Clock', title: 'On time', description: 'Always' },
    ];
    const { container } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it("LT-744's dealt highlights, as they fly and held still", async () => {
    const config = fullConfig([{ type: 'features', variant: 'deal', props: { title: 'Why us' } }]);
    config.components.about.features = [
      { icon: 'Star', title: 'Fast', description: 'Quick' }, { icon: 'Heart', title: 'Kind', description: 'Warm', image: 'kind.webp' },
      { icon: 'Clock', title: 'On time', description: 'Always' }, { icon: 'MapPin', title: 'Near', description: 'Close by' },
    ];
    const moving = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
    expect(moving.container.querySelector('[data-card]')).not.toBeNull();
    expect(['deal', ...(await violationsIn(moving.container))]).toEqual(['deal']);
    moving.unmount();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const held = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect(held.container.querySelector('[data-still]')).not.toBeNull();
      expect(['deal still', ...(await violationsIn(held.container))]).toEqual(['deal still']);
      held.unmount();
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("LT-588's highlights with pictures, the drops card and the two new cards", async () => {
    const product = (i: number) => ({
      id: `p${i}`, slug: `p-${i}`, name: `Product ${i}`, summary: 'Made by hand', price: 12000, category: i % 2 ? 'Rings' : 'Chains',
      images: [{ url: `a${i}.webp` }, { url: `b${i}.webp` }], details: ['925 silver'], soldOut: i === 2,
      colors: [{ name: 'Red', hex: '#cc2233' }, { name: 'Black', hex: '#111111' }], sizes: ['S', 'M'],
    });
    const shelf = { total: 6, pages: true, items: Array.from({ length: 6 }, (_, i) => product(i)) };
    const stack = fullConfig([{ type: 'features', variant: 'stack' }, { type: 'products', variant: 'drops' }]);
    stack.components.about.features = [{ icon: 'Star', title: 'Fast', description: 'Quick' }, { icon: 'Heart', title: 'Kind', description: 'Warm' }];
    stack.products = shelf;
    const first = render(<ComposedPage config={stack} jitter={getSiteJitter('axe')} isPreview />);
    expect(['stack + drops', ...(await violationsIn(first.container))]).toEqual(['stack + drops']);
    first.unmount();
    for (const card of ['reveal', 'options']) {
      const config = fullConfig([{ type: 'products', variant: 'well' }]);
      config.products = shelf;
      config.design.productCard = card;
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect([card, ...(await violationsIn(container))]).toEqual([card]);
      unmount();
    }
  });

  it("LT-587/588's products pages: by category, rows, shelves, the shop, and a product's detail page", async () => {
    const drafts = Array.from({ length: 6 }, (_, i) => ({
      id: `draft-${i}`, slug: `draft-${i}`, name: `Product ${i}`, price: 1000 + i * 500, category: i % 3 ? 'Rings' : undefined,
      images: [{ url: `a${i}.webp` }], details: ['Silver'], colors: [{ name: 'Red', hex: '#cc2233' }], sizes: ['M'],
    }));
    for (const layout of ['well', 'rows', 'shelves', 'shop']) {
      const { container, unmount } = render(<MemoryRouter initialEntries={['/products']}><ProductsPage businessName="Shop" drafts={drafts} layout={layout as never} /></MemoryRouter>);
      expect([layout, ...(await violationsIn(container))]).toEqual([layout]);
      unmount();
    }
    const { container } = render(<MemoryRouter initialEntries={['/products/draft-1']}><ProductPage slug="draft-1" businessName="Shop" drafts={drafts} layout="detail" /></MemoryRouter>);
    expect(['detail', ...(await violationsIn(container))]).toEqual(['detail']);
  });

  it("LT-591's slant hero and the bubbles contact section", async () => {
    const config = fullConfig([{ type: 'hero', variant: 'slant' }, { type: 'contact', variant: 'bubbles' }]);
    const { container } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it("LT-605's mesh hero with the splash button, the wall of shelves and the two product pages", async () => {
    const product = (i: number) => ({
      id: `draft-${i}`, slug: `draft-${i}`, name: `Product ${i}`, summary: 'Made by hand', price: 1000 + i * 500, category: i % 2 ? 'Rings' : 'Chains',
      images: [{ url: `a${i}.webp` }, { url: `b${i}.webp` }, { url: `c${i}.webp` }, { url: `d${i}.webp` }], details: ['Silver'],
      colors: [{ name: 'Red', hex: '#cc2233' }, { name: 'Black', hex: '#111111' }], sizes: ['S', 'M'], soldOut: i === 2,
    });
    const drafts = Array.from({ length: 6 }, (_, i) => product(i));
    const home = fullConfig([{ type: 'hero', variant: 'mesh' }, { type: 'products', variant: 'wall' }]);
    home.design.buttonStyle = 'splash';
    home.products = { total: 6, pages: true, items: drafts };
    const first = render(<ComposedPage config={home} jitter={getSiteJitter('axe')} isPreview />);
    expect(['mesh + wall', ...(await violationsIn(first.container))]).toEqual(['mesh + wall']);
    first.unmount();
    const list = render(<MemoryRouter initialEntries={['/products']}><ProductsPage businessName="Shop" drafts={drafts} layout="wall" /></MemoryRouter>);
    expect(['products wall', ...(await violationsIn(list.container))]).toEqual(['products wall']);
    list.unmount();
    for (const layout of ['stand', 'stage']) {
      const { container, unmount } = render(<MemoryRouter initialEntries={['/products/draft-1']}><ProductPage slug="draft-1" businessName="Shop" drafts={drafts} layout={layout as never} /></MemoryRouter>);
      expect([layout, ...(await violationsIn(container))]).toEqual([layout]);
      unmount();
    }
  });

  it("LT-610's blog: the home section's three looks, the blog's three and a post's two", async () => {
    const card = (i: number) => ({
      id: `p${i}`, slug: `post-${i}`, title: `Post ${i}`, summary: 'A useful line', category: i % 2 ? 'Tips' : '',
      cover: i === 2 ? undefined : `c${i}.webp`, publishedAt: '2026-11-01T09:00:00.000Z', updatedAt: '2026-11-05T09:00:00.000Z', minutes: 4,
    });
    const posts = Array.from({ length: 5 }, (_, i) => card(i));
    for (const variant of ['latest', 'article', 'carousel']) {
      const home = fullConfig([{ type: 'hero' }, { type: 'blog', variant }, { type: 'contact' }, { type: 'footer' }]);
      home.blog = { total: 5, latest: posts };
      const { container, unmount } = render(<ComposedPage config={home} jitter={getSiteJitter('axe')} isPreview />);
      expect(container.querySelector('[data-testid="blog-section"]')).not.toBeNull();
      expect([variant, ...(await violationsIn(container))]).toEqual([variant]);
      unmount();
    }
    vi.spyOn(WebConfigService.getInstance(), 'getPosts').mockResolvedValue(posts);
    for (const layout of ['grid', 'tagged', 'glass']) {
      const { container, unmount } = render(<MemoryRouter initialEntries={['/blog']}><BlogPage businessName="Shop" layout={layout as never} /></MemoryRouter>);
      await screen.findByTestId('blog-page');
      expect([layout, ...(await violationsIn(container))]).toEqual([layout]);
      unmount();
    }
    const body = [
      { kind: 'p', text: 'One.' }, { kind: 'h2', text: 'A heading' }, { kind: 'ul', items: ['a', 'b'] }, { kind: 'ol', items: ['c'] },
      { kind: 'h3', text: 'Smaller' }, { kind: 'quote', text: 'Mine' }, { kind: 'image', url: 'in.webp', caption: 'A caption' },
    ];
    vi.spyOn(WebConfigService.getInstance(), 'getPost').mockResolvedValue({ post: { ...card(1), body } as never, more: posts.slice(2, 4) });
    for (const layout of ['classic', 'wide']) {
      const { container, unmount } = render(<MemoryRouter initialEntries={['/blog/post-1']}><PostPage slug="post-1" businessName="Shop" layout={layout as never} cta={{ href: '/#schedule', label: 'Book' }} /></MemoryRouter>);
      await screen.findByTestId('post-body');
      expect([layout, ...(await violationsIn(container))]).toEqual([layout]);
      unmount();
    }
    vi.restoreAllMocks();
  });

  it('every gallery layout', async () => {
    for (const variant of ['grid', 'masonry', 'filmstrip', 'polaroid', 'bento', 'scroller', 'spotlight', 'carousel', 'clothesline', 'curve', 'cascade']) {
      const { container, unmount } = render(<ComposedPage config={fullConfig([{ type: 'gallery', variant }])} jitter={getSiteJitter('axe')} isPreview />);
      expect([variant, ...(await violationsIn(container))]).toEqual([variant]);
      unmount();
    }
  });

  it('every footer, contact and hero layout', async () => {
    const layouts: [string, string[]][] = [
      ['footer', ['columns', 'minimal', 'line', 'ticker', 'curtain']],
      ['quote', ['cards', 'quote', 'bubbles', 'spotlight', 'editorial']],
      ['ledger', ['ledger', 'roman', 'menu', 'board', 'table', 'tags', 'soft', 'arch', 'index']],
      ['bookingBand', ['poster', 'slant', 'quiet', 'card', 'ticket', 'split']],
      ['manifesto', ['display', 'ruled', 'outline', 'marker', 'soft']],
      ['contact', ['split', 'stacked', 'poster', 'editorial', 'statement', 'band', 'cards', 'bubbles']],
      ['hero', ['centered', 'split', 'image-right', 'poster-split', 'poster-statement', 'parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'fan', 'pendulum', 'floating']],
    ];
    for (const [type, variants] of layouts) {
      for (const variant of variants) {
        const { container, unmount } = render(<ComposedPage config={fullConfig([{ type, variant, props: { text: 'A line' } }])} jitter={getSiteJitter('axe')} isPreview />);
        const label = `${type}:${variant}`;
        expect([label, ...(await violationsIn(container))]).toEqual([label]);
        unmount();
      }
    }
  });

  it("LT-758's backdrops behind the hero's words: the flowing lines and the four still patterns", async () => {
    for (const decor of ['paths', 'dots', 'grid', 'glow', 'diagonal']) {
      const config = fullConfig([{ type: 'hero', variant: 'centered' }, { type: 'contact' }]);
      config.design = { ...config.design, decor } as typeof config.design;
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect([decor, ...(await violationsIn(container))]).toEqual([decor]);
      unmount();
    }
  });

  it("LT-758's title motions: the rotating line, the marker and the words' entrance, on heroes of every kind", async () => {
    for (const headlineMotion of ['rotate', 'highlight', 'wordfade']) {
      for (const variant of ['centered', 'image-right', 'poster-statement', 'fullbleed', 'mesh', 'floating', 'fan']) {
        const config = fullConfig([{ type: 'hero', variant }, { type: 'contact' }]);
        config.design = { ...config.design, headlineMotion } as typeof config.design;
        const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
        const label = `${headlineMotion}:${variant}`;
        expect([label, ...(await violationsIn(container))]).toEqual([label]);
        unmount();
      }
    }
  });

  it("LT-758's main buttons (the arrow that fills in, the running light, the rings) on heroes of every kind, and the shining notice", async () => {
    for (const buttonStyle of ['arrow', 'shimmer', 'pulse']) {
      for (const variant of ['centered', 'image-right', 'fullbleed', 'parallax', 'aero', 'floating']) {
        const config = fullConfig([{ type: 'hero', variant }, { type: 'contact' }]);
        config.design = { ...config.design, buttonStyle } as typeof config.design;
        const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
        const label = `${buttonStyle}:${variant}`;
        expect([label, ...(await violationsIn(container))]).toEqual([label]);
        unmount();
      }
    }
    for (const variant of ['plain', 'shine']) {
      const { container, unmount } = render(<ComposedPage config={fullConfig([{ type: 'hero' }, { type: 'announcement', variant, props: { text: 'Free parking in the yard' } }, { type: 'contact' }])} jitter={getSiteJitter('axe')} isPreview />);
      const label = `announcement:${variant}`;
      expect([label, ...(await violationsIn(container))]).toEqual([label]);
      unmount();
    }
  });

  it("LT-758 (round 4)'s highlights that turn over, tilt and fan, moving and held still", async () => {
    const features = [
      { icon: 'Star', title: 'Fast', description: 'Quick' }, { icon: 'Heart', title: 'Kind', description: 'Warm', image: 'kind.webp' },
      { icon: 'Clock', title: 'On time', description: 'Always' }, { icon: 'MapPin', title: 'Near', description: 'Close by' },
    ];
    const configs = () => ['flip', 'tilt', 'fan'].map((variant) => {
      const config = fullConfig([{ type: 'features', variant }]);
      config.components.about.features = features;
      return [variant, config] as const;
    });
    for (const [label, config] of configs()) {
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect([label, ...(await violationsIn(container))]).toEqual([label]);
      unmount();
    }
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      for (const [label, config] of configs()) {
        const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
        expect([`${label} still`, ...(await violationsIn(container))]).toEqual([`${label} still`]);
        unmount();
      }
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("LT-758 (round 4)'s figures counting up, in the numbers section and the hero's row, moving and held still", async () => {
    const items = [{ value: '1,200', label: 'pieces' }, { value: '4.9', label: 'rating' }, { value: '24/7', label: 'online' }];
    const config = () => fullConfig([{ type: 'hero', variant: 'fan', props: { items } }, { type: 'stats', variant: 'count', props: { items } }]);
    const moving = render(<ComposedPage config={config()} jitter={getSiteJitter('axe')} isPreview />);
    expect(moving.container.querySelector('[data-count]')).not.toBeNull();
    expect(['count', ...(await violationsIn(moving.container))]).toEqual(['count']);
    moving.unmount();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const held = render(<ComposedPage config={config()} jitter={getSiteJitter('axe')} isPreview />);
      expect(held.container.querySelector('[data-count]')).toBeNull();
      expect(['count still', ...(await violationsIn(held.container))]).toEqual(['count still']);
      held.unmount();
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("LT-759's ruled band counting its numbers the same way, moving and held still", async () => {
    const items = [{ value: '1,200', label: 'pieces' }, { value: '4.9', label: 'rating' }, { value: 'מעל 200', label: 'workshops' }, { value: '24/7', label: 'online' }];
    const config = () => fullConfig([{ type: 'stats', props: { items } }]);
    const moving = render(<ComposedPage config={config()} jitter={getSiteJitter('axe')} isPreview />);
    expect(moving.container.querySelectorAll('[data-count]')).toHaveLength(3);
    expect(['band', ...(await violationsIn(moving.container))]).toEqual(['band']);
    moving.unmount();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const held = render(<ComposedPage config={config()} jitter={getSiteJitter('axe')} isPreview />);
      expect(held.container.querySelector('[data-count]')).toBeNull();
      expect(['band still', ...(await violationsIn(held.container))]).toEqual(['band still']);
      held.unmount();
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("LT-765's colour cards, with the site's picture and without, light and dark, moving and held still", async () => {
    const items = [{ value: '1,200', label: 'pieces' }, { value: '4.9', label: 'rating' }, { value: 'מעל 200', label: 'workshops' }, { value: '24/7', label: 'online' }];
    const withPicture = () => fullConfig([{ type: 'stats', variant: 'cards', props: { items } }]);
    const without = () => {
      const config = fullConfig([{ type: 'stats', variant: 'cards', props: { items: items.slice(0, 3) } }]);
      config.components.portfolio.items = [];
      config.components.hero.heroImageSrc = '';
      return config;
    };
    try {
      for (const dark of [false, true]) {
        document.documentElement.classList.toggle('dark', dark);
        for (const [label, config] of [['cards with a picture', withPicture()], ['cards', without()]] as const) {
          const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
          expect(container.querySelectorAll('li.lt-stat-card').length).toBeGreaterThan(2);
          expect(container.querySelectorAll('[data-count]').length).toBeGreaterThan(1);
          const name = `${label}${dark ? ' dark' : ''}`;
          expect([name, ...(await violationsIn(container))]).toEqual([name]);
          unmount();
        }
      }
      const matchMedia = window.matchMedia;
      window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
      try {
        const held = render(<ComposedPage config={withPicture()} jitter={getSiteJitter('axe')} isPreview />);
        expect(held.container.querySelector('[data-count]')).toBeNull();
        expect(['cards still', ...(await violationsIn(held.container))]).toEqual(['cards still']);
        held.unmount();
      } finally {
        window.matchMedia = matchMedia;
      }
    } finally {
      document.documentElement.classList.remove('dark');
    }
  });

  it("LT-758 (round 5)'s before/after pairs, one and three, held still and in the editor's gallery-made one", async () => {
    const pair = (n: number, caption?: string) => ({ before: `https://picsum.photos/seed/b${n}/800/600`, after: `https://picsum.photos/seed/a${n}/800/600`, ...(caption ? { caption } : {}) });
    const configs = () => [
      ['one', fullConfig([{ type: 'beforeAfter', props: { title: 'Before and after', pairs: [pair(1, 'Curls, straightened')] } }])],
      ['three', fullConfig([{ type: 'beforeAfter', props: { pairs: [pair(1, 'One'), pair(2), pair(3, 'Three')] } }])],
      ['gallery', fullConfig([{ type: 'beforeAfter', source: 'portfolio' }])],
    ] as const;
    for (const [label, config] of configs()) {
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect(container.querySelectorAll('[role="slider"]').length).toBeGreaterThan(0);
      expect([label, ...(await violationsIn(container))]).toEqual([label]);
      unmount();
    }
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const [, [label, config]] = configs();
      const { container, unmount } = render(<ComposedPage config={config} jitter={getSiteJitter('axe')} isPreview />);
      expect(container.querySelector('[data-still]')).not.toBeNull();
      expect([`${label} still`, ...(await violationsIn(container))]).toEqual([`${label} still`]);
      unmount();
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("LT-758 (round 6)'s open-now pill beside the name, in every navbar style, closed and opened into the week", async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // A Tuesday morning in Israel: open (the fixture's hours are Monday to Friday).
    vi.setSystemTime(Date.UTC(2026, 11, 8, 8, 0));
    try {
      for (const navbarStyle of ['floating', 'solid', 'transparent', 'minimal', 'centered', 'pill', 'split']) {
        const config = fullConfig([{ type: 'hero' }, { type: 'gallery' }, { type: 'contact' }]);
        config.design = { ...config.design, navbarStyle } as typeof config.design;
        config.components.navbar.openNow = true;
        const { container, unmount } = render(<Navbar websiteConfig={config} isPreview />);
        const pill = container.querySelector<HTMLButtonElement>('[data-testid="open-now"] button[aria-expanded]')!;
        expect([navbarStyle, ...(await violationsIn(container))]).toEqual([navbarStyle]);
        fireEvent.click(pill);
        expect(pill.getAttribute('aria-expanded')).toBe('true');
        expect(container.querySelectorAll('[data-testid="open-now"] li')).toHaveLength(7);
        expect([`${navbarStyle} open`, ...(await violationsIn(container))]).toEqual([`${navbarStyle} open`]);
        unmount();
      }
      // A vacation today: today's row closed, with its note.
      const away = fullConfig([{ type: 'hero' }, { type: 'contact' }]);
      away.components.navbar.openNow = true;
      away.vacations = [{ _id: 'v1', title: 'Away', startDate: String(Date.UTC(2026, 11, 7, 22, 0)), endDate: String(Date.UTC(2026, 11, 8, 22, 0)), webConfig_id: 'w1' }];
      const { container, unmount } = render(<Navbar websiteConfig={away} isPreview />);
      fireEvent.click(container.querySelector<HTMLButtonElement>('[data-testid="open-now"] button[aria-expanded]')!);
      expect(container.querySelector('[data-testid="open-now"] .lt-island__note')).not.toBeNull();
      expect(['away', ...(await violationsIn(container))]).toEqual(['away']);
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('every navbar style, with the phone menu open', async () => {
    for (const navbarStyle of ['floating', 'solid', 'transparent', 'minimal', 'centered', 'pill', 'split']) {
      const config = fullConfig([{ type: 'hero' }, { type: 'gallery' }, { type: 'contact' }]);
      config.design = { ...config.design, navbarStyle } as typeof config.design;
      const { container, unmount } = render(<Navbar websiteConfig={config} isPreview />);
      const burger = container.querySelector<HTMLButtonElement>('button[aria-expanded]');
      if (burger) fireEvent.click(burger);
      expect([navbarStyle, ...(await violationsIn(container))]).toEqual([navbarStyle]);
      unmount();
    }
  });

  it('the booking flow, step by step', async () => {
    const config = fullConfig([]);
    const { container } = render(
      <Schedule
        config={config.components.schedule}
        workingDays={['09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00']}
        user_id="u1"
        phone="050-0000000"
        businessName="Studio"
        timeToCancel={3600000}
        vacations={[]}
        appointmentTypes={config.appointmentTypes}
        isPreview
      />,
    );
    expect(['service step', ...(await violationsIn(container))]).toEqual(['service step']);

    fireEvent.click(screen.getByRole('button', { name: /Haircut/ }));
    expect(['date step', ...(await violationsIn(container))]).toEqual(['date step']);

    const day = container.querySelector<HTMLButtonElement>('[role="group"] .grid button:not([disabled])');
    expect(day).not.toBeNull();
    fireEvent.click(day!);
    expect(['time step', ...(await violationsIn(container))]).toEqual(['time step']);

    const slot = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^\s*\d{2}:\d{2}\s*$/.test(b.textContent ?? ''));
    expect(slot).toBeDefined();
    fireEvent.click(slot!);
    expect(['details step', ...(await violationsIn(container))]).toEqual(['details step']);
  });

  it("an owner's choice question, closed and open (LT-365)", async () => {
    const { container } = render(
      <MaterialSelect icon={ListChecks} label="Room" value="" options={['Front', 'Back']} placeholder="Choose" onChange={() => {}} name="answer-room" id="q-room" error="Pick one" />
    );
    expect(await violationsIn(container)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /Room/ }));
    // The open list is portalled to <body>.
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(await violationsIn(document.body)).toEqual([]);
  });

  it('the accessibility menu and statement', async () => {
    const { container } = render(<><AccessibilityMenu aboveContactButton={false} /><AccessibilityStatement businessName="Studio" phone="050-0000000" bookable /></>);
    fireEvent.click(screen.getByRole('button', { name: 'a11y.menu.button' }));
    act(() => openStatement());
    expect(await violationsIn(container)).toEqual([]);
  });
});
