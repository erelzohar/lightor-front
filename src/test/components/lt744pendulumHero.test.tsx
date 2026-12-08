import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ComposedPage from '../../components/blocks/ComposedPage';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { getSiteJitter } from '../../services/seed';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';

/**
 * LT-744 'pendulum' (Erel's PendulumWipeHero, for every kind of site): a charm on
 * a cord wipes the opening between the page's colours and their inverse; a paid design.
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

describe('the pendulum hero (LT-744)', () => {
  const hero = (over: Record<string, unknown> = {}, components: Record<string, unknown> = {}) => configOf([{ id: 'h', type: 'hero', variant: 'pendulum' }], over, components);

  it('has two faces: the title on the one in front, the subtitle on the one behind it', () => {
    page(hero());
    const root = screen.getByTestId('hero-pendulum');
    const front = root.querySelector('[data-face="b"]') as HTMLElement;
    const back = root.querySelector('[data-face="a"]') as HTMLElement;
    expect(within(front).getByRole('heading', { level: 1 }).textContent).toBe('קרמיקה בעבודת יד סטודיו ירושלמי');
    expect(front.getAttribute('aria-hidden')).toBeNull();
    expect(back.getAttribute('aria-hidden')).toBe('true');
    expect(back.textContent).toContain('סטודיו ירושלמי');
    expect(back.textContent).toContain('כלים מהאובניים');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('shows the business\'s name behind when there is no subtitle', () => {
    page(hero({}, { hero: { ...RAW_AI_RESPONSE_SHAPE.components.hero, title: 'קרמיקה', subtitle: '', description: 'd' } }));
    const back = screen.getByTestId('hero-pendulum').querySelector('[data-face="a"]') as HTMLElement;
    expect(back.textContent).toContain('חומר וזמן');
  });

  it('draws the site\'s own buttons once, over both faces, each with a fill of its own', () => {
    // LT-763: the calendar's section is on the page, so the main button books.
    page(configOf([{ id: 'h', type: 'hero', variant: 'pendulum' }, { id: 's', type: 'schedule' }, { id: 'c', type: 'contact' }], { design: { heroLayout: 'pendulum', buttonStyle: 'outline' } }));
    const main = screen.getAllByRole('link', { name: 'להזמנת סדנה' });
    expect(main).toHaveLength(1);
    expect(main[0].className).toContain('bg-primary');
    expect(screen.getAllByRole('link', { name: 'hero.contact' })).toHaveLength(1);
  });

  it('its charm is a button a visitor can swing, by pointer or keys; the initials when there is no logo', () => {
    page(hero({ logoImageName: '' }));
    const charm = screen.getByRole('button', { name: 'hero.pendulum_swing' });
    expect(charm.textContent).toBe('חו');
    fireEvent.keyDown(charm, { key: 'ArrowRight' });
    fireEvent.pointerDown(charm, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(charm, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(screen.getByTestId('hero-pendulum').getAttribute('data-still')).toBeNull();
  });

  it('held still (less motion asked), nothing swings and the charm is no button', () => {
    still = true;
    page(hero());
    expect(screen.getByTestId('hero-pendulum').getAttribute('data-still')).toBe('true');
    expect(screen.queryByRole('button', { name: 'hero.pendulum_swing' })).toBeNull();
  });

  it('in the editor it stands still and every word on it can be picked', () => {
    page(hero(), true);
    const root = screen.getByTestId('hero-pendulum');
    expect(root.getAttribute('data-still')).toBe('true');
    expect(root.querySelector('[data-face="b"] [data-lt-edit="components.hero.title"]')).not.toBeNull();
    expect(root.querySelector('[data-face="b"] [data-lt-edit="components.hero.description"]')).not.toBeNull();
    expect(root.querySelector('[data-face="a"] [data-lt-edit="components.hero.subtitle"]')).not.toBeNull();
  });

  it('is a paid design: the free plan shows the full picture instead', () => {
    const free = WebsiteConfig.fromJSON({ ...RAW_AI_RESPONSE_SHAPE, motion: false, design: { heroLayout: 'pendulum' }, blocks: [{ type: 'hero', variant: 'pendulum' }] });
    expect(free.design.heroLayout).toBe('fullbleed');
    expect(free.blocks[0].variant).toBe('fullbleed');
    expect(withoutPaidDesigns({ design: { heroLayout: 'pendulum' } }).design).toEqual({ heroLayout: 'fullbleed' });
  });
});
