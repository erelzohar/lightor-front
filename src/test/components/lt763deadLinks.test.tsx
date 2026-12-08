import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import Navbar from '../../components/Layout/Navbar';
import Hero from '../../components/Layout/Hero';
import PriceCards from '../../components/blocks/PriceCards';
import ServicesLedger from '../../components/Layout/ServicesLedger';
import { ProductActions } from '../../components/products/ProductParts';
import { ProductInquiryContext } from '../../services/productAction';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { HeroConfig } from '../../models/HeroConfig';
import { AppointmentType } from '../../models/AppointmentType';
import { mainCta } from '../../services/siteMode';
import { blockShows, sectionsOnPage, shownBlocks } from '../../services/pageSections';
import { getSiteJitter } from '../../services/seed';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-763: a site never shows a button or a menu link that points at a section
 * not on its page. The case that started it: a leads site whose owner removed
 * the contact section, with a products section and no products yet.
 */

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): unknown[] { return []; }
}

vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key, language: 'en' }),
}));

const t = (k: string) => k;
const KITCHEN = { _id: 's1', name: 'Kitchen renovation', price: '500', durationMS: '' };
const PRODUCT = { id: 'p1', slug: 'chair', name: 'Chair', images: [{ url: 'https://x/chair.jpg' }] };
// The customer's page: hero, pull quote, intro, products, footer - no contact.
const NO_CONTACT = [
  { id: 'b1', type: 'hero', variant: 'centered' },
  { id: 'b2', type: 'pullQuote', props: { text: 'Made by hand' } },
  { id: 'b3', type: 'intro' },
  { id: 'b4', type: 'products' },
  { id: 'b5', type: 'footer' },
];

const site = (opts: { blocks?: unknown[]; products?: unknown[]; contactVisible?: boolean; cta?: string } = {}) =>
  WebsiteConfig.fromJSON({
    ...RAW_AI_RESPONSE_SHAPE,
    conversion: 'lead',
    appointmentTypes: [KITCHEN],
    ...(opts.blocks ? { blocks: opts.blocks } : {}),
    products: { total: (opts.products ?? []).length, items: opts.products ?? [] },
    design: { ...(RAW_AI_RESPONSE_SHAPE as { design?: object }).design, buttonStyle: 'solid', navbarStyle: 'minimal' },
    components: {
      ...RAW_AI_RESPONSE_SHAPE.components,
      hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, cta: opts.cta ?? 'Get a quote' },
      contact: { ...RAW_AI_RESPONSE_SHAPE.components.contact, visible: opts.contactVisible ?? true },
      products: { title: 'Our chairs' },
    },
  });

/** Every in-page or home-page link to a section. */
const hrefs = (root: ParentNode, section: string): Element[] =>
  Array.from(root.querySelectorAll('a[href]')).filter((a) => {
    const h = a.getAttribute('href') ?? '';
    return h === `#${section}` || h === `/#${section}`;
  });

describe('the resolver (LT-763)', () => {
  it('reads a composed page by the blocks it really draws', () => {
    expect(sectionsOnPage(site({ blocks: NO_CONTACT }))).toEqual({ schedule: false, contact: false, products: false });
    expect(sectionsOnPage(site({ blocks: NO_CONTACT, products: [PRODUCT] }))).toEqual({ schedule: false, contact: false, products: true });
    expect(sectionsOnPage(site({ blocks: [...NO_CONTACT, { id: 'b6', type: 'contact' }] }))).toEqual({ schedule: false, contact: true, products: false });
    // A hidden contact block is not on the page.
    expect(sectionsOnPage(site({ blocks: [...NO_CONTACT, { id: 'b6', type: 'contact', mod: { hidden: true } }] })).contact).toBe(false);
  });

  it('reads a page from before blocks by its section flags', () => {
    expect(sectionsOnPage(site({ contactVisible: false }))).toEqual({ schedule: false, contact: false, products: false });
    expect(sectionsOnPage(site({ contactVisible: true, products: [PRODUCT] }))).toEqual({ schedule: false, contact: true, products: true });
  });

  it('counts an empty gallery, empty questions and no products as not drawn', () => {
    const config = site({ blocks: NO_CONTACT });
    expect(blockShows({ id: 'g', type: 'gallery' }, config)).toBe(false);
    expect(blockShows({ id: 'p', type: 'products' }, config)).toBe(false);
    expect(blockShows({ id: 'f', type: 'faq' }, config)).toBe(true);
    expect(blockShows({ id: 'f', type: 'faq' }, { ...config, components: { ...config.components, faq: { ...config.components.faq, items: [] } } })).toBe(false);
    expect(shownBlocks(config).map((b) => b.type)).toEqual(['hero', 'pullQuote', 'intro', 'footer']);
  });
});

describe('the main button (LT-763)', () => {
  it('only leads to a section that is on the page', () => {
    expect(mainCta({ conversion: 'lead', onPage: { schedule: true, contact: false, products: false } }, t)).toBeNull();
    expect(mainCta({ conversion: 'lead', onPage: { schedule: true, contact: false, products: true } }, t)).toMatchObject({ target: 'products', href: '#products' });
    expect(mainCta({ conversion: 'lead', onPage: { schedule: true, contact: true, products: false } }, t)).toMatchObject({ target: 'contact', href: '#contact' });
    expect(mainCta({ conversion: 'book', types: [{ name: 'Cut', durationMS: 1800000 }], onPage: { schedule: true, contact: false, products: false } }, t)).toMatchObject({ target: 'schedule' });
    expect(mainCta({ conversion: 'book', types: [], onPage: { schedule: true, contact: true, products: false } }, t)).toBeNull();
  });
});

describe('a leads site without a contact section (LT-763)', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', NoopObserver);
    vi.stubGlobal('ResizeObserver', NoopObserver);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('draws no main button and no link to the contact or the products in the page (hero, footer)', () => {
    const { container } = render(<ComposedPage config={site({ blocks: NO_CONTACT })} jitter={getSiteJitter('lt763')} isPreview={false} />);
    expect(container.querySelector('[id="contact"]')).toBeNull();
    expect(container.querySelector('[id="products"]')).toBeNull();
    expect(hrefs(container, 'contact')).toHaveLength(0);
    expect(hrefs(container, 'products')).toHaveLength(0);
    expect(screen.queryByText('Get a quote')).toBeNull();
    expect(screen.queryByText('hero.contact')).toBeNull();
    // The footer is there, its links lead to what is drawn.
    expect(container.querySelector('footer')).not.toBeNull();
  });

  it('draws no main button and no contact or products link in the navbar', () => {
    const { container } = render(<Navbar websiteConfig={site({ blocks: NO_CONTACT })} />);
    expect(hrefs(container, 'contact')).toHaveLength(0);
    expect(hrefs(container, 'products')).toHaveLength(0);
    expect(screen.queryByText('Get a quote')).toBeNull();
    expect(screen.queryByText('Our chairs')).toBeNull();
  });

  it('with a product to show, the menu has the products link and the button leads to them', () => {
    const { container } = render(<Navbar websiteConfig={site({ blocks: NO_CONTACT, products: [PRODUCT] })} />);
    expect(hrefs(container, 'contact')).toHaveLength(0);
    expect(hrefs(container, 'products').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Get a quote')[0].closest('a')).toHaveAttribute('href', '#products');
  });

  it('a page from before blocks with its contact section hidden: no button, no contact link', () => {
    const config = site({ contactVisible: false });
    const nav = render(<Navbar websiteConfig={config} />);
    expect(hrefs(nav.container, 'contact')).toHaveLength(0);
    expect(screen.queryByText('Get a quote')).toBeNull();
    nav.unmount();
    const hero = render(
      <Hero
        config={HeroConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE.components.hero, cta: 'Get a quote' })}
        social={config.social}
        phone={null}
        isContactVisible={sectionsOnPage(config).contact}
        conversion="lead"
        appointmentTypes={config.appointmentTypes}
        isPreview={false}
        design={{ heroLayout: 'centered', buttonStyle: 'solid' } as never}
        jitter={{ posterAlt: false, flipPosterSplit: false, decorStart: false } as never}
      />
    );
    expect(hrefs(hero.container, 'contact')).toHaveLength(0);
    expect(screen.queryByText('Get a quote')).toBeNull();
    expect(screen.queryByText('hero.contact')).toBeNull();
  });

  it("a service's card or row has no link to a form that is not there", () => {
    const types = [AppointmentType.fromJSON(KITCHEN)];
    const cards = render(<PriceCards appointmentTypes={types} bookable={false} contact={false} />);
    expect(screen.getByText('Kitchen renovation').closest('a')?.hasAttribute('href')).toBe(false);
    cards.unmount();
    const withForm = render(<PriceCards appointmentTypes={types} bookable={false} contact />);
    expect(screen.getByText('Kitchen renovation').closest('a')).toHaveAttribute('href', '#contact');
    withForm.unmount();
    const ledger = render(<ServicesLedger appointmentTypes={types} tone="bg" look="table" bookable={false} contact={false} />);
    expect(hrefs(ledger.container, 'contact')).toHaveLength(0);
    expect(screen.queryByLabelText('hero.book: Kitchen renovation')).toBeNull();
    ledger.unmount();
    render(<ServicesLedger appointmentTypes={types} tone="bg" look="table" bookable={false} contact />);
    expect(screen.getByLabelText('hero.book: Kitchen renovation')).toHaveAttribute('href', '#contact');
  });

  it("a product's ask button only where the page has the form", () => {
    const product = { ...PRODUCT, images: [], price: 100 } as never;
    const without = render(
      <ProductInquiryContext.Provider value={{ inquiry: null, setInquiry: () => {}, formShown: false }}>
        <ProductActions product={product} label="Ask about it" />
      </ProductInquiryContext.Provider>
    );
    expect(screen.queryByText('Ask about it')).toBeNull();
    expect(hrefs(without.container, 'contact')).toHaveLength(0);
    without.unmount();
    render(
      <ProductInquiryContext.Provider value={{ inquiry: null, setInquiry: () => {}, formShown: true }}>
        <ProductActions product={product} label="Ask about it" />
      </ProductInquiryContext.Provider>
    );
    expect(screen.getByText('Ask about it').closest('a')).toHaveAttribute('href', '#contact');
  });
});

describe('a booking site without its calendar section (LT-763)', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', NoopObserver);
    vi.stubGlobal('ResizeObserver', NoopObserver);
  });
  afterEach(() => vi.unstubAllGlobals());

  const HAIRCUT = { _id: 's2', name: 'Haircut', price: '80', durationMS: 1800000 };
  const booking = (blocks: unknown[], footer = 'columns') => WebsiteConfig.fromJSON({
    ...RAW_AI_RESPONSE_SHAPE,
    conversion: 'book',
    appointmentTypes: [HAIRCUT],
    blocks: [
      { id: 'h', type: 'hero', variant: 'centered' },
      { id: 'p', type: 'priceCards' },
      { id: 'bb', type: 'bookingBand', props: { text: 'Come in for a trim' } },
      ...blocks,
      { id: 'f', type: 'footer', variant: footer },
    ],
    design: { ...(RAW_AI_RESPONSE_SHAPE as { design?: object }).design, buttonStyle: 'solid', navbarStyle: 'minimal' },
    components: { ...RAW_AI_RESPONSE_SHAPE.components, hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, cta: 'Book a trim' } },
  });
  const CONTACT = [{ id: 'c', type: 'contact' }];

  it('reads the calendar off the page', () => {
    expect(sectionsOnPage(booking(CONTACT))).toEqual({ schedule: false, contact: true, products: false });
    expect(sectionsOnPage(booking([{ id: 's', type: 'schedule' }, ...CONTACT])).schedule).toBe(true);
    expect(sectionsOnPage(booking([{ id: 's', type: 'schedule', mod: { hidden: true } }])).schedule).toBe(false);
    // A page from before blocks: its calendar is there whenever there is something to book.
    const legacy = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, conversion: 'book' });
    expect(sectionsOnPage(legacy).schedule).toBe(true);
    expect(mainCta({ conversion: 'book', types: [HAIRCUT], own: 'Book a trim', onPage: { schedule: false, contact: true, products: false } }, t))
      .toEqual({ target: 'contact', href: '#contact', label: 'hero.contact' });
    expect(mainCta({ conversion: 'book', types: [HAIRCUT], own: 'Book a trim', onPage: { schedule: false, contact: false, products: false } }, t)).toBeNull();
  });

  it('with the contact section: the main button leads there, labelled as a contact button; no band, no link to the calendar', () => {
    const config = booking(CONTACT);
    const { container } = render(<ComposedPage config={config} jitter={getSiteJitter('lt763')} isPreview={false} />);
    expect(hrefs(container, 'schedule')).toHaveLength(0);
    expect(screen.queryByText('Book a trim')).toBeNull();
    expect(screen.queryByText('Come in for a trim')).toBeNull();
    expect(screen.getByRole('link', { name: 'hero.contact' })).toHaveAttribute('href', '#contact');
    // A service's card leads to the form.
    expect(within(container.querySelector('[id="services"]') as HTMLElement).getByText('Haircut').closest('a')).toHaveAttribute('href', '#contact');
  });

  it('the navbar too', () => {
    const { container } = render(<Navbar websiteConfig={booking(CONTACT)} />);
    expect(hrefs(container, 'schedule')).toHaveLength(0);
    expect(screen.queryByText('Book a trim')).toBeNull();
    expect(screen.getAllByText('hero.contact')[0].closest('a')).toHaveAttribute('href', '#contact');
  });

  it('with neither the calendar nor the contact section: no main button, no link to either (hero, navbar, footer)', async () => {
    const config = booking([], 'curtain');
    const page = render(<ComposedPage config={config} jitter={getSiteJitter('lt763')} isPreview={false} />);
    await screen.findByTestId('footer-curtain');
    for (const section of ['schedule', 'contact']) expect(hrefs(page.container, section)).toHaveLength(0);
    expect(screen.queryByText('Book a trim')).toBeNull();
    expect(screen.queryByText('hero.contact')).toBeNull();
    expect(screen.queryByText('hero.book')).toBeNull();
    expect(within(page.container.querySelector('[id="services"]') as HTMLElement).getByText('Haircut').closest('a')?.hasAttribute('href')).toBe(false);
    page.unmount();
    const nav = render(<Navbar websiteConfig={config} />);
    for (const section of ['schedule', 'contact']) expect(hrefs(nav.container, section)).toHaveLength(0);
    expect(screen.queryByText('Book a trim')).toBeNull();
  });

  it('a booking site with its calendar keeps its button on the calendar, in the owner\'s words', () => {
    const config = booking([{ id: 's', type: 'schedule' }, ...CONTACT]);
    const { container } = render(<Navbar websiteConfig={config} />);
    expect(screen.getAllByText('Book a trim')[0].closest('a')).toHaveAttribute('href', '#schedule');
    expect(hrefs(container, 'schedule').length).toBeGreaterThan(0);
    const types = [AppointmentType.fromJSON(HAIRCUT)];
    render(<PriceCards appointmentTypes={types} bookable contact />);
    expect(screen.getByText('Haircut').closest('a')).toHaveAttribute('href', '#schedule');
  });
});
