import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-744 'curtain' (Erel's CinematicFooter): the footer the page slides up off,
 * from the site's own name, actions and links; a paid design.
 */

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
vi.stubGlobal('IntersectionObserver', NoopObserver);
Element.prototype.scrollIntoView = vi.fn();

let still = false;
let language = 'he';
vi.mock('../../hooks/useA11yPrefs', async (importOriginal) => ({ ...(await importOriginal<object>()), useStill: () => still }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));
vi.mock('../../services/AppointmentService', () => ({
  default: { getInstance: () => ({ getCalendar: vi.fn().mockResolvedValue({ busy: [], classes: [] }), getAvailability: vi.fn() }) },
}));

const FEATURES = [
  { icon: 'Star', title: 'Fresh', description: 'Every morning' },
  { icon: 'Heart', title: 'Local', description: 'From the area', image: 'local.webp' },
  { icon: 'Users', title: 'Small groups', description: 'Six at most' },
  { icon: 'MapPin', title: 'Central', description: 'Five minutes away' },
];

const configOf = (blocks: unknown[], over: Record<string, unknown> = {}, components: Record<string, unknown> = {}) => WebsiteConfig.fromJSON({
  ...RAW_AI_RESPONSE_SHAPE,
  businessName: 'חומר וזמן',
  contact: { phone: '+972501234567', mail: 'a@b.co' },
  social: { instagram: 'https://instagram.com/clay', facebook: '', tiktok: '' },
  components: {
    ...RAW_AI_RESPONSE_SHAPE.components,
    hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, title: 'קרמיקה בעבודת יד', subtitle: 'סטודיו ירושלמי', description: 'כלים מהאובניים', cta: 'להזמנת סדנה' },
    about: { ...RAW_AI_RESPONSE_SHAPE.components.about, features: FEATURES },
    ...components,
  },
  appointmentTypes: [{ _id: 's1', name: 'סדנת אובניים', price: '280', durationMS: 3600000 }, { _id: 's2', name: 'שיעור פרטי', price: '350', durationMS: 3600000 }],
  blocks,
  ...over,
});

const page = (config: WebsiteConfig, editing = false) => render(
  <EditContext.Provider value={{ editing }}>
    <ComposedPage config={config} jitter={getSiteJitter('lt744')} isPreview={false} />
  </EditContext.Provider>,
);

beforeEach(() => {
  still = false;
  language = 'he';
});

describe('the curtain footer (LT-744)', () => {
  // LT-763: the calendar's section is on the page, so a booking site's main action is to book.
  const footer = (over: Record<string, unknown> = {}, components: Record<string, unknown> = {}, blocks: unknown[] = []) =>
    configOf([{ id: 'sc', type: 'schedule' }, ...blocks, { id: 'ft', type: 'footer', variant: 'curtain' }], over, components);

  it('carries the site\'s own actions: book first, then contact, WhatsApp and a call', () => {
    page(footer({}, {}, [{ id: 'c', type: 'contact' }]));
    const root = screen.getByTestId('footer-curtain');
    const pills = within(root).getAllByRole('listitem').slice(0, 4).map((li) => li.textContent);
    expect(pills).toEqual(['hero.book', 'hero.contact', 'contact.option.whatsapp', 'contact.option.call']);
    expect(within(root).getByRole('link', { name: 'hero.book' }).getAttribute('href')).toBe('#schedule');
  });

  it('its big line is the main action in the owner\'s words, else the default for the site\'s kind', () => {
    const { unmount } = page(footer());
    expect(within(screen.getByTestId('footer-curtain')).getByRole('heading', { level: 2 }).textContent).toBe('להזמנת סדנה');
    unmount();
    // LT-763: a leads site's main action is the contact form where the page has it.
    const lead = page(footer({ conversion: 'lead' }, { hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, cta: '' } }, [{ id: 'c', type: 'contact' }]));
    const root = screen.getByTestId('footer-curtain');
    expect(within(root).getByRole('heading', { level: 2 }).textContent).toBe('footer.curtain_lead');
    // A leads site's main action is the contact form: no second contact pill.
    expect(within(root).getAllByRole('link', { name: 'hero.contact' })).toHaveLength(1);
    lead.unmount();
    // LT-763: the owner removed the contact section: no action leads to it.
    const bare = page(footer({ conversion: 'lead' }, { hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, cta: '' } }));
    const plain = screen.getByTestId('footer-curtain');
    expect(within(plain).getByRole('heading', { level: 2 }).textContent).toBe('footer.curtain_visit');
    expect(within(plain).queryByRole('link', { name: 'hero.contact' })).toBeNull();
    expect(bare.container.querySelector('a[href="#contact"]')).toBeNull();
  });

  it('rolls the services, else the products, else the highlights, on its strip', () => {
    const { container, unmount } = page(footer());
    expect(container.querySelector('.lt-curtain-band')?.textContent).toContain('סדנת אובניים');
    unmount();
    // LT-763: the products' pill only where the page shows them.
    const products = page(footer({ appointmentTypes: [], conversion: 'lead', products: { total: 2, pages: true, items: [{ id: 'p1', slug: 'p1', name: 'ספל', images: [] }, { id: 'p2', slug: 'p2', name: 'קערה', images: [] }] } }, {}, [{ id: 'pr', type: 'products' }]));
    expect(products.container.querySelector('.lt-curtain-band')?.textContent).toContain('ספל');
    expect(within(screen.getByTestId('footer-curtain')).getAllByRole('listitem')[0].textContent).toBe('hero.products');
    products.unmount();
    const highlights = page(footer({ appointmentTypes: [] }));
    expect(highlights.container.querySelector('.lt-curtain-band')?.textContent).toContain('Fresh');
    highlights.unmount();
    const none = page(footer({ appointmentTypes: [] }, { about: { ...RAW_AI_RESPONSE_SHAPE.components.about, features: [] } }));
    expect(none.container.querySelector('.lt-curtain-band')).toBeNull();
  });

  it('keeps the footer\'s links, the social ones, the year and name, Lightor\'s line and the way back up', () => {
    page(footer());
    const root = screen.getByTestId('footer-curtain');
    for (const name of ['footer.policy.privacy', 'footer.policy.terms', 'footer.policy.security']) expect(within(root).getByRole('button', { name })).toBeTruthy();
    expect(within(root).getByRole('link', { name: 'a11y.menu.statement' })).toBeTruthy();
    expect(within(root).getByRole('link', { name: 'footer.social.follow.instagram' }).getAttribute('href')).toBe('https://instagram.com/clay');
    expect(within(root).getByRole('link', { name: 'footer.business_link' }).getAttribute('href')).toContain('register.lightor.app');
    expect(within(root).getByRole('button', { name: 'footer.back_to_top' })).toBeTruthy();
    expect(root.textContent).toContain(`© ${new Date().getFullYear()} חומר וזמן. footer.rights`);
    expect(root.querySelector('.lt-curtain-word')?.textContent).toContain('חומר וזמן');
  });

  it('held still, or in the editor, it is a footer in the page\'s flow; its big line can be picked', () => {
    still = true;
    const { unmount } = page(footer());
    expect(screen.getByTestId('footer-curtain').getAttribute('data-curtain')).toBeNull();
    expect(screen.getByTestId('footer-curtain').querySelector('footer')?.className).not.toContain('fixed');
    unmount();
    still = false;
    page(footer(), true);
    const root = screen.getByTestId('footer-curtain');
    expect(root.getAttribute('data-curtain')).toBeNull();
    expect(root.querySelector('[data-lt-edit="components.hero.cta"]')?.textContent).toBe('להזמנת סדנה');
  });

  it('is a paid design: the free plan shows the columns footer instead', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { footerLayout: 'curtain' }, blocks: [{ type: 'footer', variant: 'curtain' }] });
    expect(free.design.footerLayout).toBe('columns');
    expect(free.blocks[0].variant).toBe('columns');
    expect(withoutPaidDesigns({ design: { footerLayout: 'curtain' } }).design).toEqual({ footerLayout: 'columns' });
  });
});
