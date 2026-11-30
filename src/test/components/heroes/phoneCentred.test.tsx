import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../../components/Layout/Hero';
import { HeroConfig } from '../../../models/HeroConfig';
import { DesignConfig, type HeroLayout } from '../../../models/DesignConfig';
import { Social } from '../../../models/Social';

// LT-733: on a phone a short in-flow hero stands in the middle of the screen.
vi.mock('../../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language: 'he' }),
}));
vi.mock('../../../hooks/useA11yPrefs', () => ({ useStill: () => false }));
vi.mock('../../../utils/cutout', async (orig) => ({ ...(await orig<typeof import('../../../utils/cutout')>()), useCutout: () => false }));
vi.mock('../../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => new Promise(() => {})) }));

class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}

const CENTRING = ['max-md:flex', 'max-md:flex-col', 'max-md:justify-center'];

const section = (heroLayout: HeroLayout) => {
  const { container } = render(
    <MemoryRouter>
      <Hero
        config={new HeroConfig(true, 'סטודיו נועה', 'טיפוח מדויק', 'סטודיו ביתי ברמת גן', 'hero.jpg', 'gradient', 'round', 'אפייה טרייה', 'קביעת תור')}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'מניקור', durationMS: 3600000 }] as never[]}
        design={DesignConfig.fromJSON({ heroLayout })}
      />
    </MemoryRouter>,
  );
  return container.querySelector('section#home') as HTMLElement;
};

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
});

describe('the hero section on a phone', () => {
  it.each(['centered', 'poster-statement', 'poster-split', 'text-first', 'split', 'fullbleed', 'image-right'] as const)(
    'centres the %s hero vertically',
    (layout) => {
      const el = section(layout);
      for (const c of CENTRING) expect(el.classList).toContain(c);
      expect(el.classList).toContain('min-h-screen');
    },
  );

  it.each(['parallax', 'expand', 'slant', 'mesh', 'aero', 'fan', 'collage'] as const)(
    'leaves the %s hero as it was',
    (layout) => {
      const el = section(layout);
      for (const c of CENTRING) expect(el.classList).not.toContain(c);
    },
  );
});
