import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TFunction } from 'i18next';
import Navbar from '../../components/Layout/Navbar';
import OpenNowPill from '../../components/Layout/OpenNowPill';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { zonedTimeToMs } from '../../utils/businessTime';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { realI18n } from '../helpers/realI18n';

/**
 * LT-758 (round 6): the "open now" pill beside the business name (Erel's pick,
 * Cult UI's Dynamic Island). Off unless the owner turns it on; drawn only on a
 * site with opening hours; a real button that grows into the week and closes
 * on a second tap, Escape, a tap outside or a scroll; asks again once, at the
 * minute its words change. The clock is frozen in every test.
 */

const words = vi.hoisted(() => ({ lang: 'he', t: ((key: string) => key) as (key: string, params?: Record<string, unknown>) => string }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: words.t, language: words.lang, setLanguage: () => {}, setContentLanguage: () => {} }),
}));

let tOf: (lang: string) => TFunction;
const speak = (lang: string) => {
  words.lang = lang;
  words.t = tOf(lang) as never;
};

const IL = 'Asia/Jerusalem';
const NY = 'America/New_York';
const WEEK = ['09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-14:00', null];
/** "YYYY-MM-DD HH:MM" on `tz`'s clock. 8.12.2026 is a Tuesday. */
const wall = (tz: string, text: string): number => {
  const [, y, mo, d, h, mi] = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text)!.map(Number);
  return zonedTimeToMs(y, mo - 1, d, h, mi, tz);
};

const siteOf = (extra: { openNow?: boolean; workingDays?: unknown; timeZone?: string; phone?: string; navbarStyle?: string; dateOverrides?: unknown[]; vacations?: unknown[] } = {}) => {
  const config = WebsiteConfig.fromJSON({
    ...RAW_AI_RESPONSE_SHAPE,
    businessName: 'סטודיו אורה',
    workingDays: 'workingDays' in extra ? extra.workingDays : WEEK,
    dateOverrides: extra.dateOverrides ?? [],
    vacations: extra.vacations ?? [],
    timeZone: extra.timeZone ?? IL,
    contact: { phone: extra.phone ?? '+972501234567', mail: 'a@b.co' },
    components: {
      ...RAW_AI_RESPONSE_SHAPE.components,
      navbar: { visible: true, darkMode: true, languageSwitcher: false, ...(extra.openNow !== undefined ? { openNow: extra.openNow } : {}) },
    },
  });
  if (extra.navbarStyle) config.design = { ...config.design, navbarStyle: extra.navbarStyle } as typeof config.design;
  return config;
};

const pill = () => screen.getByTestId('open-now');
/** The button with the logo and the business name. */
const brandOf = (root: HTMLElement): HTMLElement => within(root).getByText('סטודיו אורה').closest('button')!;
const pillButton = () => within(pill()).getByRole('button');

beforeAll(async () => {
  const i18n = await realI18n();
  tOf = (lang) => i18n.getFixedT(lang);
});

beforeEach(() => {
  speak('he');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(wall(IL, '2026-12-08 10:00'));
});

afterEach(() => {
  vi.useRealTimers();
});

/** The device asks for less motion. */
const reducedMotion = (): (() => void) => {
  const before = window.matchMedia;
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
  return () => { window.matchMedia = before; };
};

/** Date and the timers frozen together, from `at`. */
const frozenTimers = (at: number, extra: ('setInterval' | 'requestAnimationFrame')[] = []) => {
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', ...extra] });
  vi.setSystemTime(at);
};

describe('the "open now" pill in the navbar', () => {
  it('is off unless the owner turned it on: the bar is as it always was', () => {
    const { container } = render(<Navbar websiteConfig={siteOf()} isPreview />);
    expect(screen.queryByTestId('open-now')).toBeNull();
    // The brand sits straight in the bar's row, no wrapper around it.
    const home = brandOf(container);
    expect(home.parentElement?.className).toBe('flex items-center justify-between');
    render(<Navbar websiteConfig={siteOf({ openNow: false })} isPreview />);
    expect(screen.queryByTestId('open-now')).toBeNull();
  });

  it('turned on, says it is open and until when, beside the business name', () => {
    const { container } = render(<Navbar websiteConfig={siteOf({ openNow: true })} isPreview />);
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 19:00');
    // Read as one sentence, the dot left out.
    const button = screen.getByRole('button', { name: 'פתוח עכשיו עד 19:00' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('type', 'button');
    expect(pill()).toHaveAttribute('data-state', 'open');
    // The name's button and the pill share one place in the bar.
    const home = brandOf(container);
    expect(home.parentElement).toBe(pill().parentElement);
  });

  it('closed, says when it opens next', () => {
    vi.setSystemTime(wall(IL, '2026-12-08 20:00'));
    render(<Navbar websiteConfig={siteOf({ openNow: true })} isPreview />);
    expect(pillButton().textContent).toBe('סגור · נפתח מחר ב־09:00');
    expect(screen.getByRole('button', { name: 'סגור נפתח מחר ב־09:00' })).toBeInTheDocument();
    expect(pill()).toHaveAttribute('data-state', 'closed');
  });

  it('shows nothing on a site without opening hours, even turned on', () => {
    for (const workingDays of [Array(7).fill(null), [], undefined]) {
      const { unmount } = render(<Navbar websiteConfig={siteOf({ openNow: true, workingDays })} isPreview />);
      expect(screen.queryByTestId('open-now')).toBeNull();
      expect(screen.queryByRole('button', { name: /פתוח|סגור/ })).toBeNull();
      unmount();
    }
  });

  it.each(['floating', 'solid', 'transparent', 'minimal', 'centered', 'pill', 'split'])('sits beside the name in the %s bar', (navbarStyle) => {
    const { container } = render(<Navbar websiteConfig={siteOf({ openNow: true, navbarStyle })} isPreview />);
    const home = brandOf(container);
    expect(home.parentElement).toBe(pill().parentElement);
    expect(home.parentElement?.className).toContain('flex-wrap');
    // Never inside the phone menu, which it must not cover.
    expect(pill().closest('[class*="max-h-"]')).toBeNull();
  });

  it("reads the business's zone, never the visitor's", () => {
    render(<Navbar websiteConfig={siteOf({ openNow: true, timeZone: NY })} isPreview />);
    expect(pillButton().textContent).toBe('סגור · נפתח היום ב־09:00');
  });

  it('an American site in English: the 12-hour clock', () => {
    speak('en');
    vi.setSystemTime(wall(NY, '2026-12-08 10:00'));
    render(<Navbar websiteConfig={siteOf({ openNow: true, timeZone: NY, phone: '+12125550142' })} isPreview />);
    // The time never parts at a line's end.
    expect(pillButton().textContent).toBe('Open now · until 7:00\u00a0PM');
    expect(screen.getByRole('button', { name: 'Open now until 7:00\u00a0PM' })).toBeInTheDocument();
  });
});

describe('the pill opens into the week', () => {
  const openIt = () => {
    render(<Navbar websiteConfig={siteOf({ openNow: true })} isPreview />);
    fireEvent.click(pillButton());
  };

  it('a tap opens the week, Sunday first, today marked; a second tap closes it', () => {
    openIt();
    expect(pillButton()).toHaveAttribute('aria-expanded', 'true');
    expect(pill()).toHaveAttribute('data-open');
    const panel = document.getElementById(pillButton().getAttribute('aria-controls')!)!;
    const list = within(panel).getByRole('list', { name: 'שעות פעילות' });
    const days = within(list).getAllByRole('listitem');
    expect(days.map((d) => d.textContent)).toEqual([
      'ראשון09:00-19:00', 'שני09:00-19:00', 'שלישי09:00-19:00', 'רביעי09:00-19:00', 'חמישי09:00-19:00', 'שישי09:00-14:00', 'שבתסגור',
    ]);
    expect(days.filter((d) => d.getAttribute('aria-current') === 'date').map((d) => d.textContent)).toEqual(['שלישי09:00-19:00']);
    // The ranges read left to right inside a right-to-left list.
    expect(within(days[0]).getByText('09:00-19:00')).toHaveAttribute('dir', 'ltr');
    fireEvent.click(pillButton());
    expect(pillButton()).toHaveAttribute('aria-expanded', 'false');
    expect(pill()).not.toHaveAttribute('data-open');
  });

  it('Escape closes it and leaves the focus on the pill', () => {
    openIt();
    pillButton().focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(pillButton()).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(pillButton());
  });

  it('a tap outside closes it, a tap inside does not', () => {
    openIt();
    fireEvent.pointerDown(within(pill()).getAllByRole('listitem')[2]);
    expect(pillButton()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.pointerDown(document.body);
    expect(pillButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('a scroll of the page closes it', () => {
    openIt();
    fireEvent.scroll(window);
    expect(pillButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens from the keyboard: Enter and Space on the real button', async () => {
    const user = userEvent.setup();
    render(<Navbar websiteConfig={siteOf({ openNow: true })} isPreview />);
    pillButton().focus();
    await user.keyboard('{Enter}');
    expect(pillButton()).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(pillButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('held still and in the editor: the same island, with no transition', () => {
    const restore = reducedMotion();
    try {
      const { unmount } = render(<OpenNowPill config={siteOf()} />);
      expect(pill()).toHaveAttribute('data-still');
      fireEvent.click(pillButton());
      expect(pillButton()).toHaveAttribute('aria-expanded', 'true');
      unmount();
    } finally {
      restore();
    }
    render(<OpenNowPill config={siteOf()} />);
    expect(pill()).not.toHaveAttribute('data-still');
    cleanup();
    render(<EditContext.Provider value={{ editing: true }}><OpenNowPill config={siteOf()} /></EditContext.Provider>);
    expect(pill()).toHaveAttribute('data-still');
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 19:00');
  });

  it('moves by nothing of its own: no frame asked, no timer but the one to its next change', () => {
    frozenTimers(wall(IL, '2026-12-08 10:00'), ['setInterval', 'requestAnimationFrame']);
    render(<OpenNowPill config={siteOf()} />);
    expect(vi.getTimerCount()).toBe(1);
    fireEvent.click(pillButton());
    fireEvent.click(pillButton());
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe("a vacation or a one-day change: the pill counts it, today's row shows it", () => {
  const vacationToday = { _id: 'v1', title: 'חופשה', startDate: String(wall(IL, '2026-12-08 00:00')), endDate: String(wall(IL, '2026-12-09 00:00')) };
  const todayRow = () => within(pill()).getAllByRole('listitem').find((d) => d.getAttribute('aria-current') === 'date')!;

  it('a vacation today: closed, opens tomorrow; today "סגור היום" with its note, the other days as always', () => {
    render(<Navbar websiteConfig={siteOf({ openNow: true, vacations: [vacationToday] })} isPreview />);
    expect(pillButton().textContent).toBe('סגור · נפתח מחר ב־09:00');
    fireEvent.click(pillButton());
    expect(todayRow().textContent).toBe('שלישיסגור היוםשעות מיוחדות היום');
    expect(within(pill()).getAllByRole('listitem').map((d) => d.textContent)).toEqual([
      'ראשון09:00-19:00', 'שני09:00-19:00', 'שלישיסגור היוםשעות מיוחדות היום', 'רביעי09:00-19:00', 'חמישי09:00-19:00', 'שישי09:00-14:00', 'שבתסגור',
    ]);
  });

  it("a one-day change today: open until its end; today's row its hours, with the note", () => {
    render(<Navbar websiteConfig={siteOf({ openNow: true, dateOverrides: [{ date: '2026-12-08', hours: '09:00-14:00' }] })} isPreview />);
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 14:00');
    expect(todayRow().textContent).toBe('שלישי09:00-14:00שעות מיוחדות היום');
  });

  it('a vacation tomorrow: today as always, no note; closed tonight, it opens the day after', () => {
    const tomorrow = { ...vacationToday, startDate: String(wall(IL, '2026-12-09 00:00')), endDate: String(wall(IL, '2026-12-10 00:00')) };
    const { unmount } = render(<OpenNowPill config={siteOf({ vacations: [tomorrow] })} />);
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 19:00');
    expect(todayRow().textContent).toBe('שלישי09:00-19:00');
    unmount();
    vi.setSystemTime(wall(IL, '2026-12-08 20:00'));
    render(<OpenNowPill config={siteOf({ vacations: [tomorrow] })} />);
    expect(pillButton().textContent).toBe('סגור · נפתח ביום חמישי ב־09:00');
  });

  it('a lone one-day change does not make a pill on a site without weekly hours', () => {
    render(<OpenNowPill config={siteOf({ workingDays: Array(7).fill(null), dateOverrides: [{ date: '2026-12-08', hours: '10:00-12:00' }] })} />);
    expect(screen.queryByTestId('open-now')).toBeNull();
  });
});

describe('it asks again at the minute its words change, with one timer', () => {
  it('closes at 19:00 on the dot, then at midnight "tomorrow" turns into "today" and today moves on', () => {
    frozenTimers(wall(IL, '2026-12-08 18:59') + 30_000);
    render(<OpenNowPill config={siteOf()} />);
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 19:00');
    expect(vi.getTimerCount()).toBe(1);
    act(() => { vi.advanceTimersByTime(29_000); });
    expect(pillButton().textContent).toBe('פתוח עכשיו · עד 19:00');
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(pillButton().textContent).toBe('סגור · נפתח מחר ב־09:00');
    expect(vi.getTimerCount()).toBe(1);
    act(() => { vi.advanceTimersByTime(5 * 3_600_000); });
    expect(pillButton().textContent).toBe('סגור · נפתח היום ב־09:00');
    fireEvent.click(pillButton());
    expect(within(pill()).getAllByRole('listitem').find((d) => d.getAttribute('aria-current') === 'date')?.textContent).toBe('רביעי09:00-19:00');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('the timer goes with the pill', () => {
    frozenTimers(wall(IL, '2026-12-08 10:00'));
    const { unmount } = render(<OpenNowPill config={siteOf()} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no hours: no timer either', () => {
    frozenTimers(wall(IL, '2026-12-08 10:00'));
    render(<OpenNowPill config={siteOf({ workingDays: Array(7).fill(null) })} />);
    expect(screen.queryByTestId('open-now')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
