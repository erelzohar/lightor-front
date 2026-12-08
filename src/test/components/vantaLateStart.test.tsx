import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../../components/Layout/Hero';
import { HeroConfig, type HeroBgType } from '../../models/HeroConfig';
import { DesignConfig } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import { EditContext } from '../../services/editMode';

/**
 * LT-761 (part 2): the hero's Vanta never runs its loop off screen. Its
 * scripts come from a CDN (vantaDeps), and Vanta starts its own loop as it is
 * made; when the CDN answered after the visitor had scrolled past the hero, the
 * observer that puts it to sleep (LT-445) had nothing new to say, and the loop
 * ran off screen until the hero was seen and left again. The hero's last
 * visibility is remembered now, and a Vanta made off screen sleeps at once.
 *
 * The effects here run as Vanta's base class does (vanta/src/_base.js): made,
 * they draw a first frame and ask for the next, each frame asks for one more,
 * and the hero stops one by cancelling its frame (req) as LT-445 does. The CDN,
 * the observer and the frames are the test's.
 */

type FakeVanta = { kind: string; req: number; prevNow: number; frames: number; animationLoop: () => number; destroy: () => void };

const v = vi.hoisted(() => {
  const state = {
    answer: null as null | (() => void),
    made: [] as FakeVanta[],
    io: null as null | ((entries: Array<{ isIntersecting: boolean }>) => void),
    effect: (kind: string) => ({
      default: () => {
        const e: FakeVanta = {
          kind,
          req: 0,
          prevNow: 0,
          frames: 0,
          animationLoop() {
            e.frames += 1;
            e.prevNow = performance.now();
            e.req = requestAnimationFrame(e.animationLoop);
            return e.req;
          },
          destroy() { cancelAnimationFrame(e.req); },
        };
        e.animationLoop();
        requestAnimationFrame(() => {}); // its one resize after the first frame
        state.made.push(e);
        return e;
      },
    }),
  };
  return state;
});

vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, o?: { name?: string }) => o?.name ?? k, language: 'he' }),
}));
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => false }));
// The CDN: it answers when the test says so.
vi.mock('../../components/Layout/vantaDeps', () => ({
  loadVantaDeps: vi.fn(() => new Promise<void>((resolve) => { v.answer = resolve; })),
}));
vi.mock('vanta/dist/vanta.fog.min', () => v.effect('fog'));
vi.mock('vanta/dist/vanta.clouds.min', () => v.effect('clouds'));

class FakeIO {
  constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) { v.io = cb; }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// The frames: asked for through requestAnimationFrame, given at 60 a second.
let pending = new Map<number, FrameRequestCallback>();
let seq = 0;
let clock = 1000;
const run = (secs: number) => act(() => {
  for (let i = 0; i < Math.round(secs * 60); i++) {
    clock += 1000 / 60;
    const due = [...pending.values()];
    pending = new Map();
    for (const cb of due) cb(clock);
  }
});
/** The observer's word on the hero: one entry per state, oldest first, as a busy page can hand several over. */
const see = (...states: boolean[]) => act(() => { v.io?.(states.map((isIntersecting) => ({ isIntersecting }))); });
/** The CDN answers; the effect is made. */
const cdnAnswers = async () => {
  await act(async () => { v.answer?.(); });
  await vi.waitFor(() => expect(v.made).toHaveLength(1));
};
/** Frames the effect ran over `secs`, counted from now. */
const framesOver = (secs: number) => {
  const before = v.made[0].frames;
  run(secs);
  return v.made[0].frames - before;
};

const hero = (bgType: HeroBgType) => (
  <EditContext.Provider value={{ editing: false }}>
    <MemoryRouter>
      <Hero
        config={new HeroConfig(true, 'סטודיו נועה', 'קרמיקה בעבודת יד', 'כלים לבית ולשולחן', 'hero.jpg', bgType, 'round', undefined, 'קביעת תור')}
        social={Social.fromJSON({})}
        phone={null}
        isContactVisible
        businessName="נועה"
        appointmentTypes={[{ name: 'סדנה', durationMS: 3600000 }] as never[]}
        design={DesignConfig.fromJSON({ heroLayout: 'image-right' })}
      />
    </MemoryRouter>
  </EditContext.Provider>
);

beforeEach(() => {
  v.answer = null;
  v.io = null;
  v.made.length = 0;
  pending = new Map();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { pending.set(++seq, cb); return seq; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { pending.delete(id); });
  vi.stubGlobal('IntersectionObserver', FakeIO);
  vi.stubGlobal('ResizeObserver', NoopObserver);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the hero's Vanta never runs off screen (LT-761)", () => {
  it.each([['fog', 'gradient'], ['fog', 'fog'], ['clouds', 'clouds']] as Array<[string, HeroBgType]>)(
    '%s (bgType %s): its CDN answering after the visitor scrolled past the hero, it waits; seen, it runs; away again, it sleeps',
    async (kind, bgType) => {
      render(hero(bgType));
      see(false); // scrolled past before the CDN answered
      await cdnAnswers();
      expect(v.made[0].kind).toBe(kind);
      expect(v.made[0].req).toBe(0);
      expect(framesOver(3)).toBe(0);
      see(true);
      expect(framesOver(1)).toBeGreaterThanOrEqual(59);
      see(false);
      expect(v.made[0].req).toBe(0);
      expect(framesOver(3)).toBe(0);
    },
  );

  it('on screen when its CDN answers, it runs, as before', async () => {
    render(hero('fog'));
    see(true);
    await cdnAnswers();
    expect(framesOver(1)).toBeGreaterThanOrEqual(59);
  });

  it("made before the observer's first word, it runs until told the hero is away, as before", async () => {
    render(hero('fog'));
    await cdnAnswers();
    expect(framesOver(1)).toBeGreaterThanOrEqual(59);
    see(false);
    expect(framesOver(2)).toBe(0);
  });

  it('the last word counts when an out and an in come at once', async () => {
    render(hero('fog'));
    see(true);
    await cdnAnswers();
    see(true, false); // in, then out: away
    expect(framesOver(2)).toBe(0);
    see(false, true); // out, then in: on screen
    expect(framesOver(1)).toBeGreaterThanOrEqual(59);
  });
});
