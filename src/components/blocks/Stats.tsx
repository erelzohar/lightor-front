import React from 'react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useLanguage } from '../../contexts/LanguageContext';
import type { SectionTone } from '../SectionDivider';
import CountNumber from '../ui/CountNumber';
import { TONE_BG, displayFontFor } from './blockUtils';
import { bandCell, bandFigureCss, bandRows, widestFigure, type BandRow, type StatRow, type Width } from './statsFit';

export type StatItem = StatRow;
interface Props { items: StatItem[]; tone?: SectionTone; /** LT-243: `blocks.<id>.props`. */ basePath?: string }

// Each width's classes, written out whole so Tailwind finds them.
const COLS: Record<Width, Record<number, string>> = {
  base: { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' },
  sm: { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' },
  md: { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' },
};
const START: Record<Width, [string, string]> = { base: ['border-s-0', 'border-s'], sm: ['sm:border-s-0', 'sm:border-s'], md: ['md:border-s-0', 'md:border-s'] };
const TOP: Record<Width, [string, string]> = { base: ['border-t-0', 'border-t'], sm: ['sm:border-t-0', 'sm:border-t'], md: ['md:border-t-0', 'md:border-t'] };
const SPAN: Record<Width, [string, string]> = { base: ['col-span-1', 'col-span-2'], sm: ['sm:col-span-1', 'sm:col-span-2'], md: ['md:col-span-1', 'md:col-span-2'] };
const W: Width[] = ['base', 'sm', 'md'];

/** A cell's dividers and span at every width: logical sides, so a Hebrew page draws them mirrored. */
const cellClasses = (i: number, n: number, rows: Record<Width, BandRow>): string => W.map((w) => {
  const at = bandCell(i, n, rows[w]);
  return `${START[w][+at.start]} ${TOP[w][+at.top]} ${SPAN[w][+at.span]}`;
}).join(' ');

/**
 * LT-136: two to four big numbers. The server only emits numbers the owner wrote. LT-529: in the editor
 * the unwritten ones stay, to be clicked and written; a section added empty used to draw nothing at all.
 * LT-759: the numbers count with CountNumber (LT-758 round 4), one a beat after another, ending on the
 * owner's text as written; held still (less motion, the menu's "stop animations"), in the editor, and for
 * a figure that is not one plain number ("24/7") or a year, a figure stands as written.
 *
 * LT-765 (Erel: "a completely new design", after his two pastes: shadcnui-blocks' stats-04 and a stats
 * strip in one card): the figures in ONE card, side by side, split by thin dividers, each centred over its
 * label. The card has the site's card corners (never a pill), a hairline border, the surface the section
 * is not, and a soft shadow; the figures are the site's display face in its readable colour (its own
 * bold, where it has one: a face of one weight, Anton, is not thickened by the browser), the labels
 * muted. Two or three stay in one row on a phone, four make two by two unless every figure is short
 * (about three digits); a figure never wraps and is never cut: the longer the figures, the smaller, and
 * fewer to a row before they get small (statsFit). Still: the counting is its only motion, and it counts
 * centred, under its label.
 */
const Stats: React.FC<Props> = ({ items, tone = 'surface', basePath }) => {
  const { language, t } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  // Each row keeps its index in the stored list, for the editor's paths.
  const rows = items.map((r, at) => ({ ...r, at })).filter((i) => editing || (i?.value && i?.label)).slice(0, 4);
  if (rows.length < (editing ? 1 : 2)) return null;
  const n = rows.length;
  const em = widestFigure(rows.map((r) => r.value));
  const layout = bandRows(n, em);
  const sizes = Object.fromEntries(W.map((w) => [`--lt-band-${w}`, bandFigureCss(n, em, layout[w], w)])) as React.CSSProperties;
  const card = TONE_BG[tone === 'bg' ? 'surface' : 'bg'];
  return (
    <section className={`section-y ${TONE_BG[tone]} transition-colors duration-300`} aria-label={rows.map((r) => `${r.value} ${r.label}`).join(', ')} data-testid="stats-band">
      <div className={`container mx-auto px-4 ${n <= 2 ? 'max-w-3xl' : 'max-w-5xl'}`}>
        <div
          className={`grid ${W.map((w) => COLS[w][layout[w].cols]).join(' ')} rounded-design-card border border-light-text/10 dark:border-dark-text/15 ${card} p-3 sm:p-4 md:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-14px_rgba(0,0,0,0.18)]`}
          style={sizes}
          data-band=""
        >
          {rows.map((r, i) => (
            <div key={i} className={`flex min-w-0 flex-col items-center justify-center border-light-text/10 dark:border-dark-text/15 px-3 py-4 sm:py-5 text-center ${cellClasses(i, n, layout)}`} data-stat="">
              <div
                className={`whitespace-nowrap font-semibold leading-none tabular-nums [font-synthesis:none] text-primary-readable dark:text-primary-dark-readable text-[length:var(--lt-band-base)] sm:text-[length:var(--lt-band-sm)] md:text-[length:var(--lt-band-md)]`}
                style={{ fontFamily: displayFontFor(language) }}
              >
                <span {...ed(basePath && `${basePath}.items.${r.at}.value`)} className={`inline-block ${r.value ? '' : 'opacity-40'}`} data-figure="">
                  {editing ? <span dir="auto">{r.value || '00'}</span> : <CountNumber value={r.value} delay={i * 120} align="center" />}
                </span>
              </div>
              <div {...ed(basePath && `${basePath}.items.${r.at}.label`)} className={`mt-2.5 max-w-full break-words text-sm leading-snug sm:text-base text-light-text/70 dark:text-dark-text/70 ${r.label ? '' : 'opacity-60'}`}>
                {r.label || t('editor.statLabel')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
export default Stats;
