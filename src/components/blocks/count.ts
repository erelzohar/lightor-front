// LT-758 (round 4) 'count', after Magic UI's "Number Ticker" (MIT, (c) Magic UI,
// magicuidesign/magicui): the owner's figures count up from zero once, as they
// come into view. The pure part, tested: read the number in a figure exactly as
// the owner wrote it ("15+", "1,200", "4.9", "מעל 200"), and write any value
// between zero and it the same way - the same digits (Latin, Arabic-Indic or
// Persian), the same thousands mark and decimal mark, the same text around it.
// A figure that is not one plain number ("24/7", "1-2", "3.5/5") is not counted,
// nor a year ("1998", "מאז 1998"): a year counting up from zero reads as nonsense.

/** One figure's number, and how it is written. */
export interface Figure {
  /** The text before the number and after it, exactly as written. */
  prefix: string;
  suffix: string;
  /** The number as written (what the count ends on, character for character). */
  token: string;
  value: number;
  /** Digits after the decimal mark. */
  decimals: number;
  /** Digits of the whole part: the count keeps their room, so the figure never changes width. */
  intDigits: number;
  /** The thousands mark ('' when the owner did not group the thousands). */
  group: string;
  /** The decimal mark ('' when there are no decimals). */
  point: string;
  /** The code point of the digits' zero: '0', '٠' (Arabic-Indic) or '۰' (Persian). */
  zero: number;
  /** The text around the number reads right to left (Hebrew or Arabic words). */
  rtl: boolean;
}

const ZEROS = [0x30, 0x660, 0x6f0];
/** The set a character's digit belongs to (its zero), or -1. */
const zeroOf = (ch: string): number => {
  const c = ch.codePointAt(0) ?? 0;
  for (const z of ZEROS) if (c >= z && c <= z + 9) return z;
  return -1;
};
const isDigit = (ch: string): boolean => zeroOf(ch) !== -1;
/** Marks that group thousands: a comma, a dot, spaces (plain, no-break, narrow), an apostrophe, the Arabic thousands mark. */
const GROUPS = new Set([',', '.', ' ', ' ', ' ', ' ', "'", '’', '٬']);
/** Marks that may stand before decimals: the dot, the comma, the Arabic decimal mark. */
const POINTS = new Set(['.', ',', '٫']);
const SEPARATORS = new Set([...GROUPS, ...POINTS]);
/** Letters that read right to left (Hebrew, Arabic). */
const RTL_LETTER = /[֐-׿؀-ٟٮ-ۯۺ-ۿיִ-﷿ﹰ-﻿]/;

const valueOf = (digits: string, zero: number): number =>
  [...digits].reduce((n, ch) => n * 10 + ((ch.codePointAt(0) ?? zero) - zero), 0);

/**
 * A year, which stands as written: a bare four-digit whole number from 1900 to
 * 2100 (no thousands mark, no decimals) that ends its figure. Words may come
 * before it ("מאז 1998", "since 2024"); anything after it - a sign or a word -
 * makes it a quantity, which counts: "2000+", "2000 לקוחות". Thousands written
 * with their mark ("1,998") count too.
 */
export const isYear = (digits: number, value: number, group: string, point: string, suffix: string): boolean =>
  digits === 4 && !group && !point && value >= 1900 && value <= 2100 && !suffix.trim();

/**
 * The number in a figure, or null when it is not one plain number: none, two
 * ("24/7"), mixed digits, thousands that are not in threes, a leading zero
 * ("007"), or nothing to count (zero).
 */
export function parseFigure(raw: string): Figure | null {
  if (typeof raw !== 'string') return null;
  const chars = [...raw];
  const start = chars.findIndex(isDigit);
  if (start === -1) return null;
  const zero = zeroOf(chars[start]);
  // The number: digits of one set, and single marks between them.
  let end = start;
  while (end + 1 < chars.length) {
    const next = chars[end + 1];
    if (zeroOf(next) === zero) { end += 1; continue; }
    if (SEPARATORS.has(next) && end + 2 < chars.length && zeroOf(chars[end + 2]) === zero) { end += 2; continue; }
    break;
  }
  const prefix = chars.slice(0, start).join('');
  const suffix = chars.slice(end + 1).join('');
  // A second number anywhere ("24/7", "1-2") is not one figure.
  if ([...suffix].some(isDigit)) return null;
  const token = chars.slice(start, end + 1).join('');

  // Digit runs and the marks between them.
  const runs: string[] = [];
  const marks: string[] = [];
  let run = '';
  for (const ch of token) {
    if (zeroOf(ch) === zero) run += ch;
    else { runs.push(run); marks.push(ch); run = ''; }
  }
  runs.push(run);

  let group = '';
  let point = '';
  let intRuns = runs;
  let decimals = '';
  if (marks.length) {
    const last = marks[marks.length - 1];
    const before = marks.slice(0, -1);
    if (before.length && before.some((m) => m !== last)) {
      // "1,234.5" / "1.234,5": the earlier marks group, the last one is the decimal mark.
      if (new Set(before).size !== 1 || !POINTS.has(last) || !GROUPS.has(before[0])) return null;
      group = before[0];
      point = last;
    } else if (marks.length > 1) {
      // The same mark again and again: thousands ("1,200,000", "1 200 000").
      if (!GROUPS.has(last)) return null;
      group = last;
    } else if (last === '٫') {
      point = last;
    } else if (!POINTS.has(last)) {
      group = last; // a space or an apostrophe: thousands
    } else {
      // One dot or comma: thousands when three digits follow it ("1,200", "2.500"), else decimals ("4.9", "4,5").
      const head = runs[0];
      const isThousands = runs[1].length === 3 && head.length <= 3 && valueOf(head, zero) > 0;
      if (isThousands) group = last; else point = last;
    }
    if (point) {
      decimals = runs[runs.length - 1];
      intRuns = runs.slice(0, -1);
    }
    if (group) {
      // Thousands in threes after a first run of one to three digits.
      if (intRuns[0].length < 1 || intRuns[0].length > 3 || intRuns.slice(1).some((r) => r.length !== 3)) return null;
    } else if (intRuns.length !== 1) {
      return null;
    }
  }
  const whole = intRuns.join('');
  if (whole.length > 1 && valueOf(whole[0], zero) === 0) return null; // "007", "05": not a quantity
  if (whole.length > 15) return null;
  const value = valueOf(whole, zero) + (decimals ? valueOf(decimals, zero) / 10 ** decimals.length : 0);
  if (!(value > 0)) return null;
  if (isYear(whole.length, value, group, point, suffix)) return null;
  return {
    prefix,
    suffix,
    token,
    value,
    decimals: decimals.length,
    intDigits: whole.length,
    group,
    point,
    zero,
    rtl: RTL_LETTER.test(prefix + suffix),
  };
}

const inSet = (ascii: string, zero: number): string =>
  zero === 0x30 ? ascii : ascii.replace(/[0-9]/g, (d) => String.fromCodePoint(zero + Number(d)));

/**
 * The number part for `value` (0 to the figure's value), written as the owner
 * wrote the figure, in two pieces: `lead`, the leading zeros and marks that keep
 * the whole part's room (drawn invisible), and `shown`, the digits from the
 * first one that counts. Together they are as wide as the figure's own number,
 * so with even-width digits nothing around it moves while it counts.
 */
export function writeFigure(fig: Figure, value: number): { lead: string; shown: string } {
  const v = Math.min(fig.value, Math.max(0, value));
  const fixed = v.toFixed(fig.decimals);
  const [intAscii, decAscii = ''] = fixed.split('.');
  const padded = intAscii.padStart(fig.intDigits, '0').slice(-fig.intDigits);
  // Group from the right, in threes, with the owner's mark.
  let grouped = '';
  for (let i = 0; i < padded.length; i++) {
    const fromRight = padded.length - i;
    grouped += padded[i];
    if (fig.group && fromRight > 1 && (fromRight - 1) % 3 === 0) grouped += fig.group;
  }
  // The leading zeros (and the marks among them) keep their room unseen; the units digit always shows.
  let cut = 0;
  const lastInt = grouped.length - 1;
  while (cut < lastInt && (grouped[cut] === '0' || grouped[cut] === fig.group)) cut += 1;
  const lead = grouped.slice(0, cut);
  const rest = grouped.slice(cut) + (fig.decimals ? fig.point + decAscii : '');
  return { lead: inSet(lead, fig.zero), shown: inSet(rest, fig.zero) };
}

/** How long a count takes, and its easing: quick at first, settling (the reference's soft spring). */
export const COUNT_MS = 2000;
export const easeCount = (u: number): number => {
  const t = Math.min(1, Math.max(0, u));
  return 1 - (1 - t) ** 4;
};

/** How far through its count a figure is at `elapsed` ms (0 before its delay, 1 at the end). */
export const countAt = (elapsed: number, delay = 0, duration = COUNT_MS): number =>
  easeCount((elapsed - delay) / duration);
