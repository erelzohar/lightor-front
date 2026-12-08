import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import Navbar from '../../components/Layout/Navbar';
import Footer from '../../components/Layout/Footer';
import { AppointmentType } from '../../models/AppointmentType';

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key, language: 'he' }),
}));

const HAIRCUT = AppointmentType.fromJSON({ _id: 's1', name: 'Haircut', price: '80', durationMS: 1800000 });
const components = (titles: Partial<Record<'about' | 'portfolio' | 'schedule' | 'faq' | 'contact', string>>) => ({
  navbar: { visible: true, darkMode: false, languageSwitcher: false },
  about: { visible: true, title: titles.about },
  // LT-763: a gallery and questions to show, or their sections are not drawn (and have no link).
  portfolio: { visible: true, title: titles.portfolio, items: [{ url: 'a.jpg' }] },
  schedule: { title: titles.schedule },
  faq: { title: titles.faq, items: [{ question: 'q', answer: 'a' }] },
  contact: { visible: true, title: titles.contact },
});
const BLOCKS = ['hero', 'intro', 'gallery', 'schedule', 'faq', 'contact'].map((type, i) => ({ id: `b${i}`, type }));
const TITLES = { about: 'קצת עלינו', portfolio: 'היצירות שלנו', schedule: 'הזמנת מארזים', faq: 'שאלות נפוצות', contact: 'דברו איתנו' };

/** Text of the first anchor per href, whichever navbar layout rendered it. */
const labelsByHref = (container: HTMLElement): Record<string, string> => {
  const out: Record<string, string> = {};
  container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => { if (!(a.getAttribute('href')! in out)) out[a.getAttribute('href')!] = a.textContent?.trim() ?? ''; });
  return out;
};

/** LT-168 — menu labels are the headings they scroll to. */
describe('nav labels follow the section titles', () => {
  beforeEach(() => { vi.stubGlobal('ResizeObserver', NoopObserver); vi.stubGlobal('IntersectionObserver', NoopObserver); });
  afterEach(() => vi.unstubAllGlobals());

  it('composed menu: each link reads as its section title', () => {
    const { container } = render(<Navbar websiteConfig={{ logoImageName: 'l.png', businessName: 'Z', components: components(TITLES), blocks: BLOCKS, appointmentTypes: [HAIRCUT] }} />);
    const labels = labelsByHref(container);
    expect(labels['#about']).toBe(TITLES.about);
    expect(labels['#portfolio']).toBe(TITLES.portfolio);
    expect(labels['#faq']).toBe(TITLES.faq);
    expect(labels['#contact']).toBe(TITLES.contact);
  });

  it('composed menu: a section without a title keeps the generic label', () => {
    const { container } = render(<Navbar websiteConfig={{ logoImageName: 'l.png', businessName: 'Z', components: components({ ...TITLES, faq: '  ' }), blocks: BLOCKS, appointmentTypes: [HAIRCUT] }} />);
    expect(labelsByHref(container)['#faq']).toBe('שאלות');
  });

  it('a heading too long for the bar keeps the generic label (LT-173)', () => {
    const { container } = render(<Navbar websiteConfig={{ logoImageName: 'l.png', businessName: 'Z', components: components({ ...TITLES, contact: 'צרו קשר להזמנות מיוחדות', about: 'Dedicated to Basketball Culture' }), blocks: BLOCKS, appointmentTypes: [HAIRCUT] }} />);
    const labels = labelsByHref(container);
    expect(labels['#contact']).toBe('צור קשר');
    expect(labels['#about']).toBe('אודות');
  });

  it('legacy menu: same rule', () => {
    const { container } = render(<Navbar websiteConfig={{ logoImageName: 'l.png', businessName: 'Z', components: components({ about: 'עלינו' }), appointmentTypes: [HAIRCUT] }} />);
    const labels = labelsByHref(container);
    expect(labels['#about']).toBe('עלינו');
    expect(labels['#portfolio']).toBe('nav.portfolio');
    expect(labels['#contact']).toBe('nav.contact');
  });

  it('footer quick links: same rule', () => {
    const { container } = render(
      <Footer
        onPage={{ schedule: true, contact: true, products: false }}
        config={{ description: 'd' }}
        social={{ instagram: '', facebook: '', tiktok: '' } as never}
        businessName="Z"
        logoImageName="l.png"
        appointmentsType={[HAIRCUT]}
        websiteConfig={components({ about: 'עלינו', schedule: 'הזמנת מארזים' })}
        layout="columns"
      />
    );
    const labels = labelsByHref(container);
    expect(labels['#about']).toBe('עלינו');
    expect(labels['#schedule']).toBe('הזמנת מארזים');
    expect(labels['#contact']).toBe('nav.contact');
  });

  it("footer quick links on a composed page follow its blocks, a hidden one left out (LT-252)", () => {
    const blocks = [...BLOCKS.map((b) => (b.type === 'intro' ? { ...b, mod: { hidden: true } } : b)).filter((b) => b.type !== 'gallery')];
    const { container } = render(
      <Footer
        onPage={{ schedule: true, contact: true, products: false }}
        config={{ description: 'd' }}
        social={{ instagram: '', facebook: '', tiktok: '' } as never}
        businessName="Z"
        logoImageName="l.png"
        appointmentsType={[HAIRCUT]}
        websiteConfig={components(TITLES)}
        layout="columns"
        blocks={blocks}
      />
    );
    const labels = labelsByHref(container);
    // About is hidden and the gallery is not on the page, whatever the section flags say.
    expect(labels['#about']).toBeUndefined();
    expect(labels['#portfolio']).toBeUndefined();
    expect(labels['#faq']).toBe(TITLES.faq);
    expect(labels['#contact']).toBe(TITLES.contact);
  });

  it("every footer's link to the wizard opens it in the visitor's language (LT-710)", () => {
    for (const layout of ['columns', 'minimal', 'line', 'ticker'] as const) {
      const { getAllByRole, unmount } = render(
        <Footer
          onPage={{ schedule: true, contact: true, products: false }}
          config={{ description: 'd' }}
          social={{ instagram: '', facebook: '', tiktok: '' } as never}
          businessName="Z"
          logoImageName="l.png"
          appointmentsType={[HAIRCUT]}
          websiteConfig={components({})}
          layout={layout}
        />
      );
      const links = getAllByRole('link', { name: 'footer.business_link' });
      expect(links.length, layout).toBeGreaterThan(0);
      for (const link of links) expect(link, layout).toHaveAttribute('href', 'https://register.lightor.app/?lang=he');
      unmount();
    }
  });
});

