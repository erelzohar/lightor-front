import { resolveTimeZone, zonedParts, zonedTimeToMs } from './businessTime';
import type { SiteFormats } from './siteFormats';

/**
 * LT-758 (round 6): whether a business is open right now and until when, or
 * when it opens next - the maths behind the "open now" pill (Erel's pick, from
 * Cult UI's Dynamic Island, MIT, nolly-studio/cult-ui).
 *
 * The hours are the site's weekly opening hours, `workingDays` (seven strings
 * or nulls, Sunday first, each "HH:MM-HH:MM" ranges joined by commas): the
 * same ones its visit card and hours block show, so the pill never says
 * something the page does not. "Now" is the business's own clock, in the zone
 * the site carries (LT-318, set from its address, LT-692), never the
 * visitor's device clock.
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
  /** As the hours write it ("09:00"). */
  clock: string;
  hour: number;
  minute: number;
  /** Wall-clock minutes from now. */
  inMinutes: number;
}

export type OpeningState =
  | { kind: 'none'; today: number; nextChange: null }
  /** Open around the clock, every day. */
  | { kind: 'always'; today: number; nextChange: number }
  | { kind: 'open'; today: number; until: OpeningMoment; nextChange: number }
  | { kind: 'closed'; today: number; opens: OpeningMoment; nextChange: number };

const mod7 = (n: number): number => ((n % 7) + 7) % 7;

/** The business's state at `now` (ms), by its weekly hours on its own clock. */
export const openingStateAt = (workingDays: unknown, timeZone: unknown, now: number): OpeningState => {
  const tz = resolveTimeZone(timeZone);
  const p = zonedParts(now, tz);
  const today = new Date(Date.UTC(p.year, p.month, p.day)).getUTCDay();
  const nowMin = p.hour * 60 + p.minute;
  const days = Array.isArray(workingDays) ? workingDays.slice(0, 7) : [];

  // From yesterday (a night that runs past midnight) to the same weekday a
  // week on (a business open one day a week opens again then).
  const spans: Opening[] = [];
  for (let d = -1; d <= 7; d++) {
    for (const o of openingsOf(days[mod7(today + d)])) {
      spans.push({ ...o, start: o.start + d * DAY, end: o.end + d * DAY, endShown: o.endShown + d * DAY });
    }
  }
  if (!spans.length) return { kind: 'none', today, nextChange: null };
  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  const stretches: Opening[] = [];
  for (const s of spans) {
    const last = stretches[stretches.length - 1];
    if (last && s.start <= last.end) {
      if (s.end > last.end) Object.assign(last, { end: s.end, endClock: s.endClock, endShown: s.endShown });
    } else {
      stretches.push({ ...s });
    }
  }

  const moment = (wall: number, clock: string): OpeningMoment => {
    const d = Math.floor(wall / DAY);
    const [hour, minute] = clock.split(':').map(Number);
    return { days: d, weekday: mod7(today + d), clock, hour, minute, inMinutes: wall - nowMin };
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
    if (current.end - nowMin >= 7 * DAY) return { kind: 'always', today, nextChange: at(midnight) };
    const until = moment(current.endShown, current.endClock);
    const changes = [current.end, midnight];
    // A day or more away, the closing names its day; from a minute under
    // a day away the clock alone says it ("until 18:00", tomorrow's).
    if (until.inMinutes >= DAY) changes.push(current.endShown - DAY + 1);
    return { kind: 'open', today, until, nextChange: at(Math.min(...changes)) };
  }
  const next = stretches.find((s) => s.start > nowMin);
  if (!next) return { kind: 'none', today, nextChange: null };
  return { kind: 'closed', today, opens: moment(next.start, next.startClock), nextChange: at(Math.min(next.start, midnight)) };
};

/** The week as the list shows it, Sunday first (Israel's and America's week). */
export const weekRows = (workingDays: unknown, today: number): { weekday: number; hours: string | null; today: boolean }[] => {
  const days = Array.isArray(workingDays) ? workingDays : [];
  return Array.from({ length: 7 }, (_, weekday) => {
    const hours = days[weekday];
    return { weekday, hours: typeof hours === 'string' && openingsOf(hours).length ? hours : null, today: weekday === today };
  });
};

type Translate = (key: string, params?: Record<string, string | number>) => string;

/**
 * The pill's two parts: the state ("פתוח עכשיו") and what comes next
 * ("עד 19:00", "נפתח מחר ב־09:00"). Times are the site's own (LT-702): as the
 * hours write them, or the 12-hour clock on an American site. The count is the
 * hour as read, for Spanish's "a la 1:00" beside "a las 9:00".
 */
export const openingWords = (
  state: OpeningState,
  t: Translate,
  language: string,
  formats: Pick<SiteFormats, 'clock' | 'hour12'>,
): { state: string; detail: string | null } | null => {
  if (state.kind === 'none') return null;
  if (state.kind === 'always') return { state: t('openNow.always'), detail: null };
  const dayName = (weekday: number): string => {
    const name = t(`day.${weekday}`);
    // Inside a sentence French and Spanish write the day small.
    return language === 'es' || language === 'fr' ? name.toLocaleLowerCase(language) : name;
  };
  // "9:00 AM" never parts at a line's end (a no-break space inside the time).
  const timeOf = (m: OpeningMoment, key: 'openNow.at' | 'openNow.till'): string =>
    t(key, { time: formats.clock(m.clock).replace(/ /g, '\u00a0'), count: formats.hour12 ? m.hour % 12 || 12 : m.hour });
  if (state.kind === 'open') {
    const m = state.until;
    const detail = m.inMinutes < DAY
      ? timeOf(m, 'openNow.till')
      : m.days === 1
        ? t('openNow.untilTomorrow', { at: timeOf(m, 'openNow.at') })
        : t('openNow.untilDay', { day: dayName(m.weekday), at: timeOf(m, 'openNow.at') });
    return { state: t('openNow.open'), detail };
  }
  const m = state.opens;
  const at = timeOf(m, 'openNow.at');
  const detail = m.days === 0
    ? t('openNow.opensToday', { at })
    : m.days === 1
      ? t('openNow.opensTomorrow', { at })
      : t('openNow.opensDay', { day: dayName(m.weekday), at });
  return { state: t('openNow.closed'), detail };
};
