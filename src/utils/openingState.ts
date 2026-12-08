import { resolveTimeZone, zonedParts, zonedTimeToMs } from './businessTime';
import type { SiteFormats } from './siteFormats';

/**
 * LT-758 (round 6): whether a business is open right now and until when, or
 * when it opens next - the maths behind the "open now" pill (Erel's pick, from
 * Cult UI's Dynamic Island, MIT, nolly-studio/cult-ui).
 *
 * The hours are the site's weekly opening hours, `workingDays` (seven strings
 * or nulls, Sunday first, each "HH:MM-HH:MM" ranges joined by commas), the
 * ones its visit card and hours block show, with the booking calendar's own
 * exceptions: a date's one-day change replaces its hours (closed included),
 * and nothing is open inside a vacation, so the pill never sends a customer
 * to a closed door; the next opening is the first one neither of them takes
 * away. "Now" and its date are the business's own clock, in the zone the
 * site carries (LT-318, set from its address, LT-692), never the visitor's
 * device clock.
 *
 * Read on the wall clock, in minutes from the business's midnight today:
 * - a range whose end is not after its start runs past midnight
 *   ("22:00-02:00" is open until two the next morning);
 * - "23:59" ends a day at midnight (the store cannot write "24:00", which is
 *   read too), so a day that ends then and a next day that starts at "00:00"
 *   are one stretch: "open until Tuesday 18:00", never "until 23:59";
 * - a week with no gap at all is open around the clock;
 * - a day with nothing in it (null, empty, unreadable) is closed.
 *
 * Nothing here draws or waits: the pill asks again at `nextChange`, the first
 * moment its words or the list's "today" would change (a single timer, never a
 * loop).
 */

const DAY = 24 * 60;
const RANGE = /^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*$/;

/** One opening, in wall-clock minutes from its own day's midnight. */
export interface Opening {
  start: number;
  /** When it closes; past 1440 when it runs over midnight. */
  end: number;
  /** The clock as the hours write it. */
  startClock: string;
  endClock: string;
  /** The minute `endClock` names ("23:59" is 1439 while `end` is midnight, 1440); a day on when it runs past midnight. */
  endShown: number;
}

/** A day's openings as its hours write them; a range that cannot be a clock is skipped. */
export const openingsOf = (hours: unknown): Opening[] => {
  if (typeof hours !== 'string') return [];
  const out: Opening[] = [];
  for (const part of hours.split(',')) {
    const m = RANGE.exec(part);
    if (!m) continue;
    const [sh, sm, eh, em] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    if (sm > 59 || em > 59 || sh > 23 || eh > 24 || (eh === 24 && em > 0)) continue;
    const start = sh * 60 + sm;
    const written = eh * 60 + em;
    // "23:59" is how the store writes midnight; a range that ends at or before
    // its start runs into the next day.
    let end = written === DAY - 1 ? DAY : written;
    let endShown = written;
    if (end <= start) {
      end += DAY;
      endShown += DAY;
    }
    out.push({ start, end, startClock: `${m[1]}:${m[2]}`, endClock: `${m[3]}:${m[4]}`, endShown });
  }
  return out;
};

/** True when some day of the week has a readable opening: the pill shows only then. */
export const hasOpeningHours = (workingDays: unknown): boolean =>
  Array.isArray(workingDays) && workingDays.slice(0, 7).some((day) => openingsOf(day).length > 0);

/** A moment the pill names: when the business closes, or when it opens. */
export interface OpeningMoment {
  /** Business days from today: 0 today, 1 tomorrow. */
  days: number;
  /** Its weekday, 0 = Sunday. */
  weekday: number;
  /** Its business date, "YYYY-MM-DD" (named a week or more away). */
  date: string;
  /** As the hours write it ("09:00"). */
  clock: string;
  hour: number;
  minute: number;
  /** Wall-clock minutes from now. */
  inMinutes: number;
}

/**
 * Today's hours when they are not the week's: a one-day change, or a vacation
 * over some of them. `hours` is what is left ("10:00-14:00"), null = closed
 * today.
 */
export interface TodayChange {
  hours: string | null;
}

interface Days {
  today: number;
  todayChange: TodayChange | null;
}

export type OpeningState =
  | ({ kind: 'none'; nextChange: null } & Days)
  /** Open around the clock, every day. */
  | ({ kind: 'always'; nextChange: number } & Days)
  | ({ kind: 'open'; until: OpeningMoment; nextChange: number } & Days)
  /** `opens` null: nothing opens in the next two months (a long vacation). */
  | ({ kind: 'closed'; opens: OpeningMoment | null; nextChange: number } & Days);

/**
 * What else decides an opening (the booking calendar's rules, LT-057 and its
 * vacations): `dateOverrides` [{ date: "YYYY-MM-DD", hours }] replace a date's
 * hours (null = closed that date); `vacations` [{ startDate, endDate }] in epoch
 * ms close everything between them.
 */
export interface OpeningExceptions {
  dateOverrides?: unknown;
  vacations?: unknown;
}

const mod7 = (n: number): number => ((n % 7) + 7) % 7;
const pad = (n: number): string => String(n).padStart(2, '0');
/** How far ahead the next opening is looked for (past a long vacation). */
const HORIZON_DAYS = 62;

/** One-day changes by date; the first for a date wins, as the booking calendar reads them (`getHoursForDate`). */
const overridesOf = (raw: unknown): Map<string, string | null> => {
  const byDate = new Map<string, string | null>();
  if (!Array.isArray(raw)) return byDate;
  for (const o of raw) {
    if (!o || typeof o !== 'object') continue;
    const { date, hours } = o as { date?: unknown; hours?: unknown };
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!byDate.has(date)) byDate.set(date, typeof hours === 'string' ? hours : null);
  }
  return byDate;
};

/** Vacations as [start, end) in epoch ms; one that cannot be read is no vacation. */
const vacationsOf = (raw: unknown): [number, number][] => {
  if (!Array.isArray(raw)) return [];
  const out: [number, number][] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const start = Number((v as { startDate?: unknown }).startDate);
    const end = Number((v as { endDate?: unknown }).endDate);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) out.push([start, end]);
  }
  return out;
};

/** "HH:MM" of a wall-clock minute. */
const clockOf = (wall: number): string => {
  const m = ((wall % DAY) + DAY) % DAY;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

/** The openings with the vacations taken out of them (a vacation's edge becomes an opening's). */
const withoutVacations = (openings: Opening[], vacations: [number, number][]): Opening[] => {
  let out = openings;
  for (const [from, to] of vacations) {
    const next: Opening[] = [];
    for (const o of out) {
      if (to <= o.start || from >= o.end) {
        next.push(o);
        continue;
      }
      if (from > o.start) next.push({ ...o, end: from, endClock: clockOf(from), endShown: from });
      if (to < o.end) next.push({ ...o, start: to, startClock: clockOf(to) });
    }
    out = next;
  }
  return out;
};

const sameOpenings = (a: Opening[], b: Opening[]): boolean =>
  a.length === b.length && a.every((o, i) => o.start === b[i].start && o.end === b[i].end);
const minutesOf = (openings: Opening[]): number => openings.reduce((n, o) => n + o.end - o.start, 0);

/**
 * The business's state at `now` (ms), on its own clock: its weekly hours, a
 * date's one-day change in their place, and no opening inside a vacation.
 */
export const openingStateAt = (workingDays: unknown, timeZone: unknown, now: number, exceptions: OpeningExceptions = {}): OpeningState => {
  const tz = resolveTimeZone(timeZone);
  const p = zonedParts(now, tz);
  const today = new Date(Date.UTC(p.year, p.month, p.day)).getUTCDay();
  const nowMin = p.hour * 60 + p.minute;
  const days = Array.isArray(workingDays) ? workingDays.slice(0, 7) : [];
  const overrides = overridesOf(exceptions.dateOverrides);
  /** The business date `d` days from today. */
  const dateOf = (d: number): string => new Date(Date.UTC(p.year, p.month, p.day + d)).toISOString().slice(0, 10);
  const hoursOn = (d: number): unknown => {
    const key = dateOf(d);
    return overrides.has(key) ? overrides.get(key) : days[mod7(today + d)];
  };
  /** A moment as wall-clock minutes from today's midnight. */
  const wallOf = (ms: number): number => {
    const q = zonedParts(ms, tz);
    const dayOffset = Math.round((Date.UTC(q.year, q.month, q.day) - Date.UTC(p.year, p.month, p.day)) / 86_400_000);
    return dayOffset * DAY + q.hour * 60 + q.minute;
  };
  // A vacation that ends at 23:59 ends at midnight, as a day's hours do.
  const vacations = vacationsOf(exceptions.vacations)
    .map(([from, to]): [number, number] => {
      const end = wallOf(to);
      return [wallOf(from), ((end % DAY) + DAY) % DAY === DAY - 1 ? end + 1 : end];
    })
    .filter(([from, to]) => to > from && to > -DAY && from < (HORIZON_DAYS + 2) * DAY);

  // Today's own hours, as the list's row for today shows them.
  const regular = openingsOf(days[today]);
  const own = openingsOf(hoursOn(0));
  const left = withoutVacations(own, vacations);
  const todayChange: TodayChange | null = !sameOpenings(own, regular) || minutesOf(left) < minutesOf(own)
    ? { hours: left.length ? left.map((o) => `${o.startClock}-${o.endClock}`).join(', ') : null }
    : null;

  // From yesterday (a night that runs past midnight) to two months on (past a
  // long vacation; a business open one day a week opens again within one).
  const spans: Opening[] = [];
  for (let d = -1; d <= HORIZON_DAYS; d++) {
    for (const o of openingsOf(hoursOn(d))) {
      spans.push({ ...o, start: o.start + d * DAY, end: o.end + d * DAY, endShown: o.endShown + d * DAY });
    }
  }
  if (!spans.length) return { kind: 'none', today, todayChange, nextChange: null };
  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Opening[] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end) {
      if (s.end > last.end) Object.assign(last, { end: s.end, endClock: s.endClock, endShown: s.endShown });
    } else {
      merged.push({ ...s });
    }
  }
  const stretches = withoutVacations(merged, vacations);

  const moment = (wall: number, clock: string): OpeningMoment => {
    const d = Math.floor(wall / DAY);
    const [hour, minute] = clock.split(':').map(Number);
    return { days: d, weekday: mod7(today + d), date: dateOf(d), clock, hour, minute, inMinutes: wall - nowMin };
  };
  /** The real moment a wall-clock minute (from today's midnight) comes, daylight saving included. */
  const at = (wall: number): number => {
    const d = Math.floor(wall / DAY);
    const minuteOfDay = wall - d * DAY;
    return zonedTimeToMs(p.year, p.month, p.day + d, Math.floor(minuteOfDay / 60), minuteOfDay % 60, tz);
  };
  // At midnight "today" moves on in the list, and "tomorrow" becomes "today".
  const midnight = DAY;

  const current = stretches.find((s) => s.start <= nowMin && nowMin < s.end);
  if (current) {
    if (current.end - nowMin >= 7 * DAY) return { kind: 'always', today, todayChange, nextChange: at(midnight) };
    const until = moment(current.endShown, current.endClock);
    const changes = [current.end, midnight];
    // A day or more away, the closing names its day; from a minute under
    // a day away the clock alone says it ("until 18:00", tomorrow's).
    if (until.inMinutes >= DAY) changes.push(current.endShown - DAY + 1);
    return { kind: 'open', today, todayChange, until, nextChange: at(Math.min(...changes)) };
  }
  const next = stretches.find((s) => s.start > nowMin);
  return {
    kind: 'closed',
    today,
    todayChange,
    opens: next ? moment(next.start, next.startClock) : null,
    nextChange: at(next ? Math.min(next.start, midnight) : midnight),
  };
};

/**
 * The week as the list shows it, Sunday first (Israel's and America's week):
 * the regular hours, and today's row with today's own when they changed.
 */
export const weekRows = (
  workingDays: unknown,
  today: number,
  todayChange: TodayChange | null = null,
): { weekday: number; hours: string | null; today: boolean; changed: boolean }[] => {
  const days = Array.isArray(workingDays) ? workingDays : [];
  return Array.from({ length: 7 }, (_, weekday) => {
    const hours = days[weekday];
    const regular = typeof hours === 'string' && openingsOf(hours).length ? hours : null;
    const changed = weekday === today && !!todayChange;
    return { weekday, hours: changed ? todayChange!.hours : regular, today: weekday === today, changed };
  });
};

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** A date's words per language, as the blog dates its posts (the American swap by `dateLocale`, LT-702). */
const DATE_LOCALES: Record<string, string> = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn', es: 'es-ES', fr: 'fr-FR' };

/**
 * The pill's two parts: the state ("פתוח עכשיו") and what comes next
 * ("עד 19:00", "נפתח מחר ב־09:00"; a week or more away by its date, "נפתח
 * ב־21 בדצמבר ב־09:00"). Times are the site's own (LT-702): as the hours
 * write them, or the 12-hour clock on an American site. The count is the hour
 * as read, for Spanish's "a la 1:00" beside "a las 9:00".
 */
export const openingWords = (
  state: OpeningState,
  t: Translate,
  language: string,
  formats: Pick<SiteFormats, 'clock' | 'hour12' | 'dateLocale'>,
): { state: string; detail: string | null } | null => {
  if (state.kind === 'none') return null;
  if (state.kind === 'always') return { state: t('openNow.always'), detail: null };
  const dayName = (weekday: number): string => {
    const name = t(`day.${weekday}`);
    // Inside a sentence French and Spanish write the day small.
    return language === 'es' || language === 'fr' ? name.toLocaleLowerCase(language) : name;
  };
  const dateName = (m: OpeningMoment): string => {
    const [y, mo, d] = m.date.split('-').map(Number);
    const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', timeZone: 'UTC' };
    const day = new Date(Date.UTC(y, mo - 1, d));
    try {
      return new Intl.DateTimeFormat(formats.dateLocale(DATE_LOCALES[language] ?? 'he-IL'), options).format(day);
    } catch {
      return new Intl.DateTimeFormat('he-IL', options).format(day);
    }
  };
  // "9:00 AM" never parts at a line's end (a no-break space inside the time).
  const timeOf = (m: OpeningMoment, key: 'openNow.at' | 'openNow.till'): string =>
    t(key, { time: formats.clock(m.clock).replace(/ /g, ' '), count: formats.hour12 ? m.hour % 12 || 12 : m.hour });
  if (state.kind === 'open') {
    const m = state.until;
    const detail = m.inMinutes < DAY
      ? timeOf(m, 'openNow.till')
      : m.days === 1
        ? t('openNow.untilTomorrow', { at: timeOf(m, 'openNow.at') })
        : m.days < 7
          ? t('openNow.untilDay', { day: dayName(m.weekday), at: timeOf(m, 'openNow.at') })
          : t('openNow.untilDate', { date: dateName(m), at: timeOf(m, 'openNow.at') });
    return { state: t('openNow.open'), detail };
  }
  const m = state.opens;
  if (!m) return { state: t('openNow.closed'), detail: null };
  const at = timeOf(m, 'openNow.at');
  const detail = m.days === 0
    ? t('openNow.opensToday', { at })
    : m.days === 1
      ? t('openNow.opensTomorrow', { at })
      : m.days < 7
        ? t('openNow.opensDay', { day: dayName(m.weekday), at })
        : t('openNow.opensDate', { date: dateName(m), at });
  return { state: t('openNow.closed'), detail };
};
