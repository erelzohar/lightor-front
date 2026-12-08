import React from 'react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useLanguage } from '../../contexts/LanguageContext';
import type { SectionTone } from '../SectionDivider';
import CountNumber from '../ui/CountNumber';
import { TONE_BG, displayFontFor } from './blockUtils';
import type { StatItem } from './Stats';
import './StatsCount.css';

interface Props {
  items: StatItem[];
  tone?: SectionTone;
  /** `blocks.<id>.props` (LT-243). */
  basePath?: string;
}

/** Columns from a phone up: one, then two or three, then all of them on a wide screen. */
const COLUMNS: Record<number, [number, number, number]> = { 1: [1, 1, 1], 2: [1, 2, 2], 3: [1, 3, 3], 4: [1, 2, 4] };
const GRID: Record<number, string> = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' };

/**
 * LT-758 (round 4) 'count' (Erel's pick, Magic UI's "Number Ticker"): the
 * stats block's second look. The owner's figures stand large and open, in the
 * site's colour, each over a short rule and its words, and each counts up from
 * zero once as it comes into view, one a beat after another (CountNumber). The
 * ruled band (Stats.tsx) stays the stats' first look, as it always was.
 *
 * A figure is sized so it always fits its column: from the longest figure's
 * length and the columns at each width (no container units on older phones),
 * never above 6.5rem. In the editor the unwritten ones stay, to be clicked and
 * written (LT-529), as in the band.
 */
const StatsCount: React.FC<Props> = ({ items, tone = 'surface', basePath }) => {
  const { language, t } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const rows = items.map((r, at) => ({ ...r, at })).filter((i) => editing || (i?.value && i?.label)).slice(0, 4);
  if (rows.length < (editing ? 1 : 2)) return null;
  const n = rows.length;
  const longest = Math.max(2, ...rows.map((r) => [...(r.value || '00')].length));
  const [base, sm, lg] = COLUMNS[n] ?? [1, 2, 2];
  const vw = (cols: number) => `${(120 / (cols * longest)).toFixed(2)}vw`;
  const sizes = { '--lt-count-base': vw(base), '--lt-count-sm': vw(sm), '--lt-count-lg': vw(lg) } as React.CSSProperties;
  return (
    <section className={`section-y ${TONE_BG[tone]} transition-colors duration-300`} aria-label={rows.map((r) => `${r.value} ${r.label}`).join(', ')} data-testid="stats-count">
      <div className="container mx-auto px-4">
        <ul className={`m-0 grid list-none grid-cols-1 gap-x-8 gap-y-14 p-0 ${GRID[n] ?? 'sm:grid-cols-2'}`} style={sizes}>
          {rows.map((r, i) => (
            <li key={i} className="flex min-w-0 flex-col items-center text-center">
              <CountNumber
                value={r.value || (editing ? '00' : '')}
                editPath={basePath && `${basePath}.items.${r.at}.value`}
                delay={i * 120}
                className={`lt-count-figure font-bold leading-none text-primary-readable dark:text-primary-dark-readable ${r.value ? '' : 'opacity-40'}`}
                style={{ fontFamily: displayFontFor(language) }}
              />
              <span aria-hidden="true" className="mt-5 h-0.5 w-10 rounded-full bg-primary/50 dark:bg-primary-dark/50" />
              <span {...ed(basePath && `${basePath}.items.${r.at}.label`)} className={`mt-4 max-w-xs break-words text-base text-light-text/75 dark:text-dark-text/75 md:text-lg ${r.label ? '' : 'opacity-60'}`}>
                {r.label || t('editor.statLabel')}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default StatsCount;
