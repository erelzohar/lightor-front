import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../components/Layout/Hero';
import { HeroConfig } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';

/**
 * LT-764: Vanta sizes its canvas once and again only on a window `resize`.
 * The signup's phone screen changes the frame's size with no such event
 * (the drawn phone, then the whole screen), and a strip of the page showed
 * beside the hero's background in iPhone Safari. The hero now tells Vanta
 * when its own box changes, and lets go of the observer when it goes.
 */
const vanta = vi.hoisted(() => ({ resize: vi.fn(), destroy: vi.fn(), animationLoop: vi.fn(), req: 1 }));
const fog = vi.hoisted(() => vi.fn(() => vanta));
vi.mock('vanta/dist/vanta.fog.min', () => ({ default: fog }));
vi.mock('../../components/Layout/vantaDeps', () => ({ loadVantaDeps: vi.fn(() => Promise.resolve()) }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language: 'he' }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => false }));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));

let observers: FakeRO[] = [];
class FakeRO {
  cb: ResizeObserverCallback;
  els: Element[] = [];
  constructor(cb: ResizeObserverCallback) { this.cb = cb; observers.push(this); }
  observe(el: Element) { this.els.push(el); }
  unobserve() {}
  disconnect() { this.els = []; }
}
class NoopIO { observe() {} unobserve() {} disconnect() {} takeRecords(): IntersectionObserverEntry[] { return []; } }

const hero = () => (
  <MemoryRouter>
    <Hero
      config={new HeroConfig(true, 'קונדיטוריה', 'עוגות', 'מתוקים', 'hero.jpg', 'fog', 'round')}
      social={Social.fromJSON({})}
      phone={null}
      isContactVisible
      businessName="זוהר"
      appointmentTypes={[]}
      thumbs={[]}
      design={DesignConfig.fromJSON({ heroLayout: 'split', stylePreset: 'boutique' })}
    />
  </MemoryRouter>
);

describe('the hero background follows its box (LT-764)', () => {
  beforeEach(() => {
    observers = [];
    vanta.resize.mockClear();
    vi.stubGlobal('ResizeObserver', FakeRO);
    vi.stubGlobal('IntersectionObserver', NoopIO);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('resizes the background when the hero changes size, and stops watching on unmount', async () => {
    const { unmount } = render(hero());
    const watching = () => observers.filter((o) => o.els.length);
    await waitFor(() => expect(watching()).toHaveLength(1));
    await waitFor(() => expect(fog).toHaveBeenCalled());
    const [ro] = watching();
    act(() => ro.cb([{ target: ro.els[0] } as unknown as ResizeObserverEntry], ro as unknown as ResizeObserver));
    expect(vanta.resize).toHaveBeenCalledTimes(1);
    unmount();
    expect(watching()).toHaveLength(0);
  });
});
