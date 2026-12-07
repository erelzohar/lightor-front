import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-744 'deal' (Erel's CardDeal, his "about"): the owner's highlights dealt like
 * cards as the page scrolls; a paid design.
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
let framed = false;
vi.mock('../../services/previewMode', () => ({ awaitsPreviewData: () => framed }));
vi.mock('../../hooks/useA11yPrefs', async (importOriginal) => ({ ...(await importOriginal<object>()), useStill: () => still }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language }),
}));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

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
  framed = false;
  vi.unstubAllGlobals();
  vi.stubGlobal('IntersectionObserver', NoopObserver);
});

/** A window `width` pixels wide, as far as a media query on max-width can tell. */
const widthIs = (width: number) => vi.stubGlobal('matchMedia', (q: string) => {
  const max = /max-width:\s*([\d.]+)px/.exec(q);
  return { matches: max ? width <= Number(max[1]) : false, media: q, addEventListener() {}, removeEventListener() {} };
});

describe('the dealt highlights (LT-744)', () => {
  const deal = (features = FEATURES, props?: Record<string, unknown>) => configOf(
    [{ id: 'f', type: 'features', variant: 'deal', ...(props ? { props } : {}) }],
    {},
    { about: { ...RAW_AI_RESPONSE_SHAPE.components.about, features } },
  );

  it('deals the owner\'s highlights, its line the default one in the middle', () => {
    page(deal());
    const root = screen.getByTestId('features-deal');
    expect(root.querySelectorAll('[data-card]')).toHaveLength(4);
    expect(within(root).getByRole('heading', { level: 2 }).textContent).toBe('about.deal_title');
    // The cards themselves are pictures to a screen reader; the list says what they say.
    const items = within(root).getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Fresh: Every morning', 'Local: From the area', 'Small groups: Six at most', 'Central: Five minutes away']);
  });

  it('takes the block\'s own title as its line', () => {
    page(deal(FEATURES, { title: 'למה אצלנו' }));
    expect(within(screen.getByTestId('features-deal')).getByRole('heading', { level: 2 }).textContent).toBe('למה אצלנו');
  });

  it('deals six at most, and stands as the plain tiles for fewer than three', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ icon: 'Star', title: `h${i}`, description: `d${i}` }));
    const { unmount } = page(deal(seven));
    expect(screen.getByTestId('features-deal').querySelectorAll('[data-card]')).toHaveLength(6);
    unmount();
    page(deal(FEATURES.slice(0, 2)));
    expect(screen.queryByTestId('features-deal')).toBeNull();
    expect(screen.getByText('Fresh')).toBeTruthy();
  });

  it('held still, it is a plain grid of the same cards at its normal height', () => {
    still = true;
    page(deal());
    const root = screen.getByTestId('features-deal');
    expect(root.getAttribute('data-still')).toBe('true');
    expect(root.querySelectorAll('[data-card]')).toHaveLength(0);
    expect(root.querySelectorAll('li')).toHaveLength(4);
    expect(root.querySelector('img')?.getAttribute('src')).toContain('local.webp');
  });

  // LT-755: a pinned screen with only the line in it read as a blank gap on a phone and in the wizard's frame.
  const plainGrid = (n: number) => {
    const root = screen.getByTestId('features-deal');
    expect(root.getAttribute('data-still')).toBe('true');
    expect(root.querySelectorAll('[data-card]')).toHaveLength(0);
    expect(root.querySelectorAll('li')).toHaveLength(n);
    expect(root.getAttribute('style') ?? '').not.toContain('vh');
    for (const li of root.querySelectorAll('li')) expect((li as HTMLElement).style.visibility).not.toBe('hidden');
    expect(within(root).getByText('Fresh')).toBeTruthy();
  };

  it('on a phone it is the plain grid, every card in view, no screens-tall section', () => {
    widthIs(390);
    page(deal());
    plainGrid(4);
  });

  it('in a preview frame it is the plain grid at any width', () => {
    framed = true;
    widthIs(1280);
    const six = Array.from({ length: 6 }, (_, i) => ({ icon: 'Star', title: i ? `h${i}` : 'Fresh', description: `d${i}` }));
    page(deal(six));
    plainGrid(6);
  });

  it('on a wide screen outside a preview it still deals as the page scrolls', () => {
    widthIs(1280);
    page(deal());
    const root = screen.getByTestId('features-deal');
    expect(root.getAttribute('data-still')).toBeNull();
    expect(root.querySelectorAll('[data-card]')).toHaveLength(4);
    expect(root.getAttribute('style')).toMatch(/height: calc\([\d.]+vh\)/);
  });

  it('in the editor its line and every card\'s words can be picked', () => {
    page(deal(), true);
    const root = screen.getByTestId('features-deal');
    expect(root.querySelector('[data-lt-edit="blocks.f.props.title"]')?.textContent).toBe('about.deal_title');
    expect(root.querySelector('[data-lt-edit="components.about.features.3.title"]')?.textContent).toBe('Central');
    expect(root.querySelector('[data-lt-edit="components.about.features.0.description"]')?.textContent).toBe('Every morning');
  });

  it('is a paid design: the free plan shows the tiles instead', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, blocks: [{ type: 'features', variant: 'deal' }] });
    expect(free.blocks[0].variant).toBe('tiles');
  });
});
