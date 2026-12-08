import { describe, it, expect, beforeAll } from 'vitest';
import type { TFunction } from 'i18next';
import { zonedTimeToMs } from '../../utils/businessTime';
import { formatsForPhone } from '../../utils/siteFormats';
import { hasOpeningHours, openingStateAt, openingWords, openingsOf, weekRows, type OpeningExceptions, type OpeningState } from '../../utils/openingState';
import { realI18n } from '../helpers/realI18n';

/**
 * LT-758 (round 6): the "open now" pill's maths - open or closed on the
 * business's own clock, until when or when next, and the minute to ask again.
 * Every moment here is a fixed instant in a named zone, so the machine's own
 * zone never matters (the suite also runs under TZ=UTC and TZ=America/New_York).
 */

const IL = 'Asia/Jerusalem';
const NY = 'America/New_York';
const IL_PHONE = '+972501234567';
const US_PHONE = '+12125550142';
const LRI = '⁦';
const PDI = '⁩';
/** The no-break space that keeps "9:00 AM" on one line. */
const NB = '\u00a0';

/** The instant `tz`'s wall clock reads "YYYY-MM-DD HH:MM". */
const wall = (tz: string, text: string): number => {
  const [, y, mo, d, h, mi] = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(text)!.map(Number);
  return zonedTimeToMs(y, mo - 1, d, h, mi, tz);
};

/** A vacation from one Israeli wall-clock time to another, as the site is served it (epoch ms as text). */
const vac = (from: string, to: string) => ({ startDate: String(wall(IL, from)), endDate: String(wall(IL, to)) });

// 6.12.2026 is a Sunday. An Israeli week: Sunday to Thursday, a short Friday, Saturday closed.
const WEEK = ['09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-19:00', '09:00-14:00', null];
const NIGHTS = [null, null, null, '20:00-02:00', '20:00-02:00', '20:00-02:00', null];

const open = (s: OpeningState) => (s.kind === 'open' ? s.until : null);
const opens = (s: OpeningState) => (s.kind === 'closed' ? s.opens : null);

describe('the opening state, on the business clock', () => {
  it('is open until the evening, its next change the closing minute', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'));
    expect(s.kind).toBe('open');
    expect(s.today).toBe(2);
    expect(open(s)).toMatchObject({ days: 0, weekday: 2, clock: '19:00', hour: 19, minute: 0, inMinutes: 540 });
    expect(s.nextChange).toBe(Date.UTC(2026, 11, 8, 17, 0));
  });

  it("reads the business's zone, never the visitor's: the same instant is still night in New York", () => {
    const now = wall(IL, '2026-12-08 10:00');
    const s = openingStateAt(WEEK, NY, now);
    expect(s.kind).toBe('closed');
    expect(opens(s)).toMatchObject({ days: 0, weekday: 2, clock: '09:00', inMinutes: 360 });
    expect(s.nextChange).toBe(Date.UTC(2026, 11, 8, 14, 0));
  });

  it('after hours it opens tomorrow, and asks again at midnight first', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 20:00'));
    expect(opens(s)).toMatchObject({ days: 1, weekday: 3, clock: '09:00', inMinutes: 780 });
    expect(s.nextChange).toBe(wall(IL, '2026-12-09 00:00'));
  });

  it('past midnight the same opening is today', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-09 00:30'));
    expect(s.today).toBe(3);
    expect(opens(s)).toMatchObject({ days: 0, weekday: 3, clock: '09:00' });
    expect(s.nextChange).toBe(wall(IL, '2026-12-09 09:00'));
  });

  it('skips a closed day to the next opening, naming it', () => {
    expect(opens(openingStateAt(WEEK, IL, wall(IL, '2026-12-11 15:00')))).toMatchObject({ days: 2, weekday: 0, clock: '09:00' });
    expect(opens(openingStateAt(WEEK, IL, wall(IL, '2026-12-12 12:00')))).toMatchObject({ days: 1, weekday: 0 });
  });

  it('a break inside a day: closed until the afternoon, then open again', () => {
    const days = ['09:00-13:00,16:00-19:00', null, null, null, null, null, null];
    expect(open(openingStateAt(days, IL, wall(IL, '2026-12-06 12:00')))).toMatchObject({ clock: '13:00', days: 0 });
    const s = openingStateAt(days, IL, wall(IL, '2026-12-06 14:00'));
    expect(opens(s)).toMatchObject({ clock: '16:00', days: 0 });
    expect(s.nextChange).toBe(wall(IL, '2026-12-06 16:00'));
  });

  it('a business open one day a week opens that day next week', () => {
    const days = [null, '10:00-12:00', null, null, null, null, null];
    expect(opens(openingStateAt(days, IL, wall(IL, '2026-12-07 13:00')))).toMatchObject({ days: 7, weekday: 1, clock: '10:00' });
  });

  describe('hours that cross midnight', () => {
    it('"20:00-02:00": open until two, before and after midnight', () => {
      const before = openingStateAt(NIGHTS, IL, wall(IL, '2026-12-10 23:00'));
      expect(open(before)).toMatchObject({ clock: '02:00', days: 1, inMinutes: 180 });
      expect(before.nextChange).toBe(wall(IL, '2026-12-11 00:00'));
      const after = openingStateAt(NIGHTS, IL, wall(IL, '2026-12-11 01:00'));
      expect(after.today).toBe(5);
      expect(open(after)).toMatchObject({ clock: '02:00', days: 0, inMinutes: 60 });
      expect(after.nextChange).toBe(wall(IL, '2026-12-11 02:00'));
    });

    it('closed after the night, it opens again that evening, and after the last night some days on', () => {
      expect(opens(openingStateAt(NIGHTS, IL, wall(IL, '2026-12-11 03:00')))).toMatchObject({ days: 0, weekday: 5, clock: '20:00' });
      expect(open(openingStateAt(NIGHTS, IL, wall(IL, '2026-12-12 01:00')))).toMatchObject({ clock: '02:00', days: 0 });
      expect(opens(openingStateAt(NIGHTS, IL, wall(IL, '2026-12-12 03:00')))).toMatchObject({ days: 4, weekday: 3, clock: '20:00' });
    });

    it('as the store writes it ("20:00-23:59", then "00:00-02:00"): one night, open until two', () => {
      const days = [null, null, null, null, null, '20:00-23:59', '00:00-02:00'];
      const s = openingStateAt(days, IL, wall(IL, '2026-12-11 23:00'));
      expect(open(s)).toMatchObject({ clock: '02:00', days: 1, inMinutes: 180 });
      expect(open(openingStateAt(days, IL, wall(IL, '2026-12-12 01:30')))).toMatchObject({ clock: '02:00', days: 0 });
      // A day that ends at 23:59 with nothing after it closes at its own words.
      expect(open(openingStateAt([null, null, null, null, null, '20:00-23:59', null], IL, wall(IL, '2026-12-11 23:00')))).toMatchObject({ clock: '23:59', days: 0 });
    });
  });

  describe('days around the clock', () => {
    it('a whole day runs into the next: "until tomorrow at 18:00", then at a day away "until 18:00"', () => {
      const days = [null, '00:00-23:59', '00:00-18:00', null, null, null, null];
      const s = openingStateAt(days, IL, wall(IL, '2026-12-07 10:00'));
      expect(open(s)).toMatchObject({ clock: '18:00', days: 1, weekday: 2, inMinutes: 1920 });
      // The words change a minute under a day away, before midnight does.
      expect(s.nextChange).toBe(wall(IL, '2026-12-07 18:01'));
      const later = openingStateAt(days, IL, wall(IL, '2026-12-07 18:01'));
      expect(open(later)).toMatchObject({ clock: '18:00', days: 1, inMinutes: 1439 });
      expect(later.nextChange).toBe(wall(IL, '2026-12-08 00:00'));
    });

    it('several whole days name the closing day', () => {
      const days = ['00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-17:00', null, null];
      expect(open(openingStateAt(days, IL, wall(IL, '2026-12-06 10:00')))).toMatchObject({ clock: '17:00', days: 4, weekday: 4 });
    });

    it('a week with no gap is open around the clock', () => {
      const s = openingStateAt(Array(7).fill('00:00-23:59'), IL, wall(IL, '2026-12-08 03:00'));
      expect(s.kind).toBe('always');
      expect(s.nextChange).toBe(wall(IL, '2026-12-09 00:00'));
      expect(openingStateAt(Array(7).fill('00:00-24:00'), NY, wall(NY, '2026-12-08 23:59')).kind).toBe('always');
    });
  });

  it('daylight saving: the next change is the real minute on the changed clock', () => {
    const days = Array(7).fill('09:00-17:00');
    // New York springs forward at 2:00 on 14.3.2027: 9:00 that morning is 13:00 UTC, not 14:00.
    const spring = openingStateAt(days, NY, Date.UTC(2027, 2, 14, 6, 30));
    expect(opens(spring)).toMatchObject({ days: 0, clock: '09:00' });
    expect(spring.nextChange).toBe(Date.UTC(2027, 2, 14, 13, 0));
    // Israel falls back on 25.10.2026: Sunday's midnight is still summer time, 9:00 is winter time.
    const evening = openingStateAt(days, IL, Date.UTC(2026, 9, 24, 20, 0));
    expect(evening.nextChange).toBe(Date.UTC(2026, 9, 24, 21, 0));
    const night = openingStateAt(days, IL, Date.UTC(2026, 9, 24, 21, 30));
    expect(night.today).toBe(0);
    expect(night.nextChange).toBe(Date.UTC(2026, 9, 25, 7, 0));
  });

  it('no hours at all: nothing to say and nothing to wait for', () => {
    for (const days of [[], Array(7).fill(null), Array(7).fill(''), ['by appointment', 'soon', null, null, null, null, null], undefined, 'x']) {
      expect(hasOpeningHours(days)).toBe(false);
      const s = openingStateAt(days, IL, wall(IL, '2026-12-08 10:00'));
      expect(s.kind).toBe('none');
      expect(s.nextChange).toBeNull();
    }
    expect(hasOpeningHours(WEEK)).toBe(true);
    expect(hasOpeningHours([null, null, null, null, null, null, '10:00-11:00'])).toBe(true);
  });

  it('reads a day leniently and skips what cannot be a clock', () => {
    expect(openingsOf(' 9:00 - 13:00 , 25:00-26:00, 14:00-18:61, 16:00-19:00')).toEqual([
      { start: 540, end: 780, startClock: '9:00', endClock: '13:00', endShown: 780 },
      { start: 960, end: 1140, startClock: '16:00', endClock: '19:00', endShown: 1140 },
    ]);
    expect(openingsOf('22:00-02:00')).toEqual([{ start: 1320, end: 1560, startClock: '22:00', endClock: '02:00', endShown: 1560 }]);
    expect(openingsOf('18:00-23:59')).toEqual([{ start: 1080, end: 1440, startClock: '18:00', endClock: '23:59', endShown: 1439 }]);
    expect(openingsOf(null)).toEqual([]);
  });

  // LT-768: a long loop of the business clock; on a busy CI runner it took 5.3 s twice against the 5 s default (2.6 s on a quiet one).
  it('asks again exactly when its words or today change, and never sooner than they do', () => {
    const t = ((key: string, params?: Record<string, unknown>) => `${key} ${JSON.stringify(params ?? {})}`) as never;
    const formats = formatsForPhone(IL_PHONE, 'he');
    // Each week with and without a one-day change and a vacation (in Israel's dates; read in every zone).
    const exceptions: OpeningExceptions[] = [{}, { dateOverrides: [{ date: '2026-12-09', hours: '10:00-12:00' }, { date: '2026-12-12', hours: '09:00-11:00' }], vacations: [vac('2026-12-10 14:00', '2026-12-11 10:00')] }];
    const weeks: (string | null)[][] = [WEEK, NIGHTS, [null, '00:00-23:59', '00:00-18:00', null, null, null, '10:00-11:00'], Array(7).fill('00:00-23:59')];
    for (const tz of [IL, NY, 'Asia/Kathmandu']) {
      for (const days of weeks) {
        for (const extra of exceptions) {
          for (let now = Date.UTC(2026, 11, 5, 0, 7); now < Date.UTC(2026, 11, 13); now += 47 * 60_000) {
            const s = openingStateAt(days, tz, now, extra);
            const at = s.nextChange!;
            expect(at).toBeGreaterThan(now);
            expect(at - now).toBeLessThanOrEqual(25 * 3_600_000);
            const shown = (x: OpeningState) => JSON.stringify([openingWords(x, t, 'he', formats), x.today, x.todayChange]);
            // The same words until the minute before; something changes at it.
            expect(shown(openingStateAt(days, tz, at - 1_000, extra))).toBe(shown(s));
            expect(shown(openingStateAt(days, tz, at, extra))).not.toBe(shown(s));
          }
        }
      }
    }
  }, 20_000);
});

describe("the booking calendar's exceptions: vacations and one-day changes", () => {
  const TUESDAY = '2026-12-08';

  it('a vacation today: closed all day, the next opening tomorrow, today closed in the list', () => {
    for (const vacation of [vac('2026-12-08 00:00', '2026-12-09 00:00'), vac('2026-12-08 00:00', '2026-12-08 23:59')]) {
      const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { vacations: [vacation] });
      expect(s.kind).toBe('closed');
      expect(opens(s)).toMatchObject({ days: 1, weekday: 3, clock: '09:00' });
      expect(s.todayChange).toEqual({ hours: null });
      expect(s.nextChange).toBe(wall(IL, '2026-12-09 00:00'));
    }
  });

  it('a vacation tomorrow: today as always, and the next opening skips it', () => {
    const vacations = [vac('2026-12-09 00:00', '2026-12-09 23:59')];
    const morning = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { vacations });
    expect(open(morning)).toMatchObject({ clock: '19:00', days: 0 });
    expect(morning.todayChange).toBeNull();
    const evening = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 20:00'), { vacations });
    expect(opens(evening)).toMatchObject({ days: 2, weekday: 4, clock: '09:00' });
  });

  it('a one-day change that shortens today: open until its end, then the next day', () => {
    const dateOverrides = [{ date: TUESDAY, hours: '09:00-14:00' }];
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { dateOverrides });
    expect(open(s)).toMatchObject({ clock: '14:00', days: 0 });
    expect(s.nextChange).toBe(wall(IL, '2026-12-08 14:00'));
    expect(s.todayChange).toEqual({ hours: '09:00-14:00' });
    expect(opens(openingStateAt(WEEK, IL, wall(IL, '2026-12-08 15:00'), { dateOverrides }))).toMatchObject({ days: 1, clock: '09:00' });
  });

  it('a one-day change that closes today', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { dateOverrides: [{ date: TUESDAY, hours: null }] });
    expect(s.kind).toBe('closed');
    expect(opens(s)).toMatchObject({ days: 1, weekday: 3, clock: '09:00' });
    expect(s.todayChange).toEqual({ hours: null });
  });

  it('a change on a day that is normally closed opens it', () => {
    const dateOverrides = [{ date: '2026-12-12', hours: '10:00-13:00' }];
    // Friday afternoon: Saturday opens now, not Sunday.
    const friday = openingStateAt(WEEK, IL, wall(IL, '2026-12-11 15:00'), { dateOverrides });
    expect(opens(friday)).toMatchObject({ days: 1, weekday: 6, clock: '10:00' });
    expect(friday.todayChange).toBeNull();
    const saturday = openingStateAt(WEEK, IL, wall(IL, '2026-12-12 11:00'), { dateOverrides });
    expect(open(saturday)).toMatchObject({ clock: '13:00', days: 0 });
    expect(saturday.todayChange).toEqual({ hours: '10:00-13:00' });
    // The same hours as the week's are no change.
    expect(openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { dateOverrides: [{ date: TUESDAY, hours: '09:00-19:00' }] }).todayChange).toBeNull();
  });

  it('a vacation range that crosses a week: closed through the weekend, open again after it', () => {
    const vacations = [vac('2026-12-10 00:00', '2026-12-15 00:00')];
    const before = openingStateAt(WEEK, IL, wall(IL, '2026-12-09 20:00'), { vacations });
    expect(opens(before)).toMatchObject({ days: 6, weekday: 2, date: '2026-12-15', clock: '09:00' });
    const inside = openingStateAt(WEEK, IL, wall(IL, '2026-12-13 10:00'), { vacations });
    expect(inside.kind).toBe('closed');
    expect(inside.todayChange).toEqual({ hours: null });
    expect(opens(inside)).toMatchObject({ days: 2, weekday: 2 });
  });

  it('a vacation longer than a week: the next opening a fortnight away, by its date', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 20:00'), { vacations: [vac('2026-12-09 00:00', '2026-12-21 00:00')] });
    expect(opens(s)).toMatchObject({ days: 13, weekday: 1, date: '2026-12-21', clock: '09:00' });
    // Longer than the two months looked at: closed, no opening named.
    const long = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 20:00'), { vacations: [vac('2026-12-09 00:00', '2027-03-01 00:00')] });
    expect(long.kind).toBe('closed');
    expect(opens(long)).toBeNull();
    expect(long.nextChange).toBe(wall(IL, '2026-12-09 00:00'));
  });

  it('a vacation from an afternoon to a noon: open until it starts, open again when it ends', () => {
    const vacations = [vac('2026-12-08 14:00', '2026-12-10 12:00')];
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { vacations });
    expect(open(s)).toMatchObject({ clock: '14:00', days: 0 });
    expect(s.todayChange).toEqual({ hours: '09:00-14:00' });
    expect(opens(openingStateAt(WEEK, IL, wall(IL, '2026-12-08 15:00'), { vacations }))).toMatchObject({ days: 2, weekday: 4, clock: '12:00' });
    const back = openingStateAt(WEEK, IL, wall(IL, '2026-12-10 12:30'), { vacations });
    expect(open(back)).toMatchObject({ clock: '19:00' });
    expect(back.todayChange).toEqual({ hours: '12:00-19:00' });
  });

  it("around the clock until a vacation: open until it, by its day", () => {
    const s = openingStateAt(Array(7).fill('00:00-23:59'), IL, wall(IL, '2026-12-08 10:00'), { vacations: [vac('2026-12-11 00:00', '2026-12-12 00:00')] });
    expect(open(s)).toMatchObject({ days: 3, weekday: 5, clock: '00:00' });
  });

  it("the date of a one-day change is the business's: New York's evening is still its own day", () => {
    const dateOverrides = [{ date: TUESDAY, hours: '09:00-23:00' }];
    // 22:00 on Tuesday in New York is Wednesday 05:00 in Israel.
    const now = wall(NY, '2026-12-08 22:00');
    expect(open(openingStateAt(WEEK, NY, now, { dateOverrides }))).toMatchObject({ clock: '23:00', days: 0 });
    expect(openingStateAt(WEEK, IL, now, { dateOverrides }).todayChange).toBeNull();
  });

  it('what cannot be read is no exception', () => {
    const s = openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), {
      dateOverrides: [{ date: '8.12.2026', hours: null }, null, 'x', { hours: null }],
      vacations: [{ startDate: 'soon', endDate: 'later' }, { startDate: String(wall(IL, '2026-12-08 12:00')), endDate: String(wall(IL, '2026-12-08 11:00')) }, null],
    });
    expect(open(s)).toMatchObject({ clock: '19:00' });
    expect(s.todayChange).toBeNull();
  });
});

describe('the week, as the list shows it', () => {
  it('Sunday first, today marked, a closed or unreadable day closed', () => {
    const rows = weekRows(['09:00-19:00', 'soon', null, '', '20:00-02:00', '09:00-14:00'], 4);
    expect(rows.map((r) => r.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.hours)).toEqual(['09:00-19:00', null, null, null, '20:00-02:00', '09:00-14:00', null]);
    expect(rows.filter((r) => r.today).map((r) => r.weekday)).toEqual([4]);
    expect(rows.some((r) => r.changed)).toBe(false);
  });

  it("keeps the week's hours, today's row showing today's own when they changed", () => {
    const changed = weekRows(WEEK, 2, { hours: '09:00-14:00' });
    expect(changed.map((r) => r.hours)).toEqual(['09:00-19:00', '09:00-19:00', '09:00-14:00', '09:00-19:00', '09:00-19:00', '09:00-14:00', null]);
    expect(changed.filter((r) => r.changed).map((r) => r.weekday)).toEqual([2]);
    expect(weekRows(WEEK, 2, { hours: null })[2]).toEqual({ weekday: 2, hours: null, today: true, changed: true });
  });
});

describe("the pill's words in the five languages", () => {
  let tOf: (lang: string) => TFunction;
  beforeAll(async () => {
    const i18n = await realI18n();
    tOf = (lang) => i18n.getFixedT(lang);
  });
  const words = (lang: string, phone: string, tz: string, days: unknown, when: string) =>
    openingWords(openingStateAt(days, tz, wall(tz, when)), tOf(lang) as never, lang, formatsForPhone(phone, lang));

  it('Hebrew, an Israeli site: the 24-hour clock as the hours write it', () => {
    expect(words('he', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'פתוח עכשיו', detail: 'עד 19:00' });
    expect(words('he', IL_PHONE, IL, WEEK, '2026-12-08 20:00')).toEqual({ state: 'סגור', detail: 'נפתח מחר ב־09:00' });
    expect(words('he', IL_PHONE, IL, WEEK, '2026-12-09 00:30')).toEqual({ state: 'סגור', detail: 'נפתח היום ב־09:00' });
    expect(words('he', IL_PHONE, IL, WEEK, '2026-12-11 15:00')).toEqual({ state: 'סגור', detail: 'נפתח ביום ראשון ב־09:00' });
    expect(words('he', IL_PHONE, IL, NIGHTS, '2026-12-10 23:00')).toEqual({ state: 'פתוח עכשיו', detail: 'עד 02:00' });
    expect(words('he', IL_PHONE, IL, [null, '00:00-23:59', '00:00-18:00', null, null, null, null], '2026-12-07 10:00')).toEqual({ state: 'פתוח עכשיו', detail: 'עד מחר ב־18:00' });
    expect(words('he', IL_PHONE, IL, ['00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-17:00', null, null], '2026-12-06 10:00')).toEqual({ state: 'פתוח עכשיו', detail: 'עד יום חמישי ב־17:00' });
    expect(words('he', IL_PHONE, IL, Array(7).fill('00:00-23:59'), '2026-12-08 10:00')).toEqual({ state: 'פתוח 24 שעות', detail: null });
    expect(words('he', IL_PHONE, IL, [], '2026-12-08 10:00')).toBeNull();
  });

  it('English, an American site: the 12-hour clock (LT-702)', () => {
    expect(words('en', US_PHONE, NY, WEEK, '2026-12-08 10:00')).toEqual({ state: 'Open now', detail: `until 7:00${NB}PM` });
    expect(words('en', US_PHONE, NY, WEEK, '2026-12-08 20:00')).toEqual({ state: 'Closed', detail: `opens tomorrow at 9:00${NB}AM` });
    expect(words('en', US_PHONE, NY, WEEK, '2026-12-11 15:00')).toEqual({ state: 'Closed', detail: `opens Sunday at 9:00${NB}AM` });
    expect(words('en', US_PHONE, NY, Array(7).fill('00:00-23:59'), '2026-12-08 10:00')).toEqual({ state: 'Open 24 hours', detail: null });
    // An Israeli site in English keeps its own clock.
    expect(words('en', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'Open now', detail: 'until 19:00' });
  });

  it('Hebrew on an American site: the 12-hour clock kept in its order inside the right-to-left words, and whole', () => {
    expect(words('he', US_PHONE, NY, WEEK, '2026-12-08 10:00')).toEqual({ state: 'פתוח עכשיו', detail: `עד ${LRI}7:00${NB}PM${PDI}` });
  });

  it('Spanish: "a la 1:00" beside "a las 9:00", the day small', () => {
    const lunch = ['13:00-22:00', '13:00-22:00', '13:00-22:00', '13:00-22:00', '13:00-22:00', '13:00-22:00', '13:00-01:00'];
    expect(words('es', US_PHONE, NY, lunch, '2026-12-08 10:00')).toEqual({ state: 'Cerrado', detail: `abre hoy a la 1:00${NB}PM` });
    expect(words('es', US_PHONE, NY, lunch, '2026-12-12 23:00')).toEqual({ state: 'Abierto ahora', detail: `hasta la 1:00${NB}AM` });
    expect(words('es', US_PHONE, NY, WEEK, '2026-12-08 20:00')).toEqual({ state: 'Cerrado', detail: `abre mañana a las 9:00${NB}AM` });
    expect(words('es', US_PHONE, NY, WEEK, '2026-12-11 15:00')).toEqual({ state: 'Cerrado', detail: `abre el domingo a las 9:00${NB}AM` });
    expect(words('es', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'Abierto ahora', detail: 'hasta las 19:00' });
    expect(words('es', IL_PHONE, IL, [null, null, null, null, null, null, '01:00-05:00'], '2026-12-12 00:30')).toEqual({ state: 'Cerrado', detail: 'abre hoy a la 01:00' });
  });

  it("a week or more away, the opening is named by its date, in the site's own way of writing one", () => {
    const vacations = [vac('2026-12-09 00:00', '2026-12-21 00:00')];
    const usVacations = [{ startDate: String(wall(NY, '2026-12-09 00:00')), endDate: String(wall(NY, '2026-12-21 00:00')) }];
    const words2 = (lang: string, phone: string, tz: string, list: unknown) =>
      openingWords(openingStateAt(WEEK, tz, wall(tz, '2026-12-08 20:00'), { vacations: list }), tOf(lang) as never, lang, formatsForPhone(phone, lang));
    expect(words2('he', IL_PHONE, IL, vacations)).toEqual({ state: 'סגור', detail: 'נפתח ב־21 בדצמבר ב־09:00' });
    expect(words2('en', IL_PHONE, IL, vacations)).toEqual({ state: 'Closed', detail: 'opens 21 December at 09:00' });
    expect(words2('en', US_PHONE, NY, usVacations)).toEqual({ state: 'Closed', detail: `opens December 21 at 9:00${NB}AM` });
    expect(words2('es', IL_PHONE, IL, vacations)).toEqual({ state: 'Cerrado', detail: 'abre el 21 de diciembre a las 09:00' });
    expect(words2('fr', IL_PHONE, IL, vacations)).toEqual({ state: 'Fermé', detail: 'ouvre le 21 décembre à 09:00' });
    expect(words2('ar', IL_PHONE, IL, vacations)).toEqual({ state: 'مغلق', detail: 'يفتح في 21 ديسمبر الساعة 09:00' });
    // Nothing opens in the two months looked at: closed, and no promise.
    expect(words2('he', IL_PHONE, IL, [vac('2026-12-09 00:00', '2027-03-01 00:00')])).toEqual({ state: 'סגור', detail: null });
  });

  it('a vacation and a one-day change in the words', () => {
    expect(words('he', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'פתוח עכשיו', detail: 'עד 19:00' });
    const shortened = openingWords(openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { dateOverrides: [{ date: '2026-12-08', hours: '09:00-14:00' }] }), tOf('he') as never, 'he', formatsForPhone(IL_PHONE, 'he'));
    expect(shortened).toEqual({ state: 'פתוח עכשיו', detail: 'עד 14:00' });
    const away = openingWords(openingStateAt(WEEK, IL, wall(IL, '2026-12-08 10:00'), { vacations: [vac('2026-12-08 00:00', '2026-12-09 00:00')] }), tOf('he') as never, 'he', formatsForPhone(IL_PHONE, 'he'));
    expect(away).toEqual({ state: 'סגור', detail: 'נפתח מחר ב־09:00' });
  });

  it('French and Arabic', () => {
    expect(words('fr', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'Ouvert maintenant', detail: "jusqu'à 19:00" });
    expect(words('fr', IL_PHONE, IL, WEEK, '2026-12-11 15:00')).toEqual({ state: 'Fermé', detail: 'ouvre dimanche à 09:00' });
    expect(words('fr', IL_PHONE, IL, WEEK, '2026-12-08 20:00')).toEqual({ state: 'Fermé', detail: 'ouvre demain à 09:00' });
    expect(words('ar', IL_PHONE, IL, WEEK, '2026-12-08 10:00')).toEqual({ state: 'مفتوح الآن', detail: 'حتى الساعة 19:00' });
    expect(words('ar', IL_PHONE, IL, WEEK, '2026-12-11 15:00')).toEqual({ state: 'مغلق', detail: 'يفتح يوم الأحد الساعة 09:00' });
    expect(words('ar', IL_PHONE, IL, WEEK, '2026-12-08 20:00')).toEqual({ state: 'مغلق', detail: 'يفتح غدًا الساعة 09:00' });
  });
});
