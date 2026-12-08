import React, { useMemo, useState } from 'react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useLanguage } from '../../contexts/LanguageContext';
import ImagesService from '../../services/ImagesService';
import type { SectionTone } from '../SectionDivider';
import CountNumber from '../ui/CountNumber';
import { TONE_BG, displayFontFor } from './blockUtils';
import { CARDS_CAP, CARD_AREAS, cardsFigureCss, cardsShapeOf, cardsStack, figureEm, type StatRow } from './statsFit';
import { statTints, type TintPalette } from './statTints';
import { STAT_ICONS, statIconKeys } from './statIcons';
import './StatsCards.css';

interface Props {
  items: StatRow[];
  /** The site's palette (`pallete`): the cards' colours come from its own. */
  palette?: TintPalette | null;
  /** The site's own picture (its gallery's first, else its hero's, its products', its services'), at the foot of one card. */
  picture?: string;
  tone?: SectionTone;
  /** `blocks.<id>.props` (LT-243). */
  basePath?: string;
}

const WIDTHS = ['base', 'sm', 'md', 'lg'] as const;
const CONTAINER: Record<string, string> = { 768: 'max-w-3xl', 896: 'max-w-4xl', 1024: 'max-w-5xl' };

/** The default palette (index.css), for a config that has none. */
const PLAIN: TintPalette = {
  colorPrimary: '#8b5cf6', colorPrimaryDark: '#06b6d4', colorLightBg: '#f9fafb', colorLightSurface: '#ffffff',
  colorLightText: '#374151', colorDarkBg: '#111827', colorDarkSurface: '#1f2937', colorDarkText: '#f9fafb',
};

/**
 * LT-765 'cards' (Erel's pick: shadcnui-blocks' stats-06, "Numbers that matter"): the stats block's
 * figures as colour cards. Each card is tinted with a colour worked out from the site's own (the first in
 * the site's hue, the others its neighbours; statTints), carries an icon its words call for (statIcons:
 * customers, a rating, years and more, in five languages), the figure in the site's display face in the card's
 * deep shade (never thickened by the browser, as the band's), and its words. When the site has a picture of its own, one card carries it at its foot
 * (the reference's illustration), standing tall beside the others; without one, no tall card. Two,
 * three and four lay out with no holes (StatsCards.css); a figure never wraps and is never cut: the
 * longer the figures, the smaller, and on a phone too long for two side by side they stand one under
 * another. Still (a free design): it counts once as it comes into view, from the card's start, where
 * its words start.
 */
const StatsCards: React.FC<Props> = ({ items, palette, picture, tone = 'surface', basePath }) => {
  const { language, t } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const [broken, setBroken] = useState<string | null>(null);
  const rows = items.map((r, at) => ({ ...r, at })).filter((i) => editing || (i?.value && i?.label)).slice(0, 4);
  const n = rows.length;
  const pal = palette?.colorPrimary ? palette : PLAIN;
  const tints = useMemo(() => statTints(pal, n, tone), [pal, n, tone]);
  if (n < (editing ? 1 : 2)) return null;
  const shown = picture && picture !== broken ? picture : undefined;
  // Each figure fits its own card (an unwritten one is the editor's '00').
  const ems = rows.map((r) => figureEm(r.value));
  const shape = cardsShapeOf(n, !!shown);
  const long = cardsStack(shape, ems);
  const areas = CARD_AREAS[shape];
  const icons = statIconKeys(rows.map((r) => ({ label: r.label, value: r.value })));
  const sizes = Object.fromEntries(WIDTHS.map((w) => [`--lt-fig-${w}`, cardsFigureCss(shape, w, ems, long)])) as React.CSSProperties;
  const src = shown ? ImagesService.getInstance().getImage(shown) : '';
  return (
    <section className={`section-y ${TONE_BG[tone]} transition-colors duration-300`} aria-label={rows.map((r) => `${r.value} ${r.label}`).join(', ')} data-testid="stats-cards">
      <div className={`container mx-auto px-4 ${CONTAINER[CARDS_CAP[shape]]}`}>
        <ul className="lt-cards m-0 list-none p-0" data-shape={shape} data-long={long ? '' : undefined} style={sizes}>
          {rows.map((r, i) => {
            const tint = tints[i];
            const Icon = STAT_ICONS[icons[i]];
            const area = areas[i];
            const colours = {
              '--lt-c-bg': tint.light.bg, '--lt-c-line': tint.light.line, '--lt-c-icon': tint.light.icon, '--lt-c-ink': tint.light.ink, '--lt-c-label': tint.light.label,
              '--lt-d-bg': tint.dark.bg, '--lt-d-line': tint.dark.line, '--lt-d-icon': tint.dark.icon, '--lt-d-ink': tint.dark.ink, '--lt-d-label': tint.dark.label,
            } as React.CSSProperties;
            return (
              <li key={i} className="lt-stat-card rounded-design-card" data-area={area} data-icon={icons[i]} style={colours}>
                <div className="lt-stat-body">
                  <Icon aria-hidden="true" className="lt-stat-icon h-8 w-8 sm:h-10 sm:w-10" strokeWidth={1.75} />
                  <div className="lt-stat-words">
                    <div
                      className={`lt-stat-ink whitespace-nowrap font-semibold leading-none tabular-nums [font-synthesis:none] text-[length:var(--lt-fig-base)] sm:text-[length:var(--lt-fig-sm)] md:text-[length:var(--lt-fig-md)] lg:text-[length:var(--lt-fig-lg)]`}
                      style={{ fontFamily: displayFontFor(language) }}
                    >
                      <span {...ed(basePath && `${basePath}.items.${r.at}.value`)} className={`inline-block ${r.value ? '' : 'opacity-40'}`} data-figure="">
                        {editing ? <span dir="auto">{r.value || '00'}</span> : <CountNumber value={r.value} delay={i * 120} align="start" />}
                      </span>
                    </div>
                    <div {...ed(basePath && `${basePath}.items.${r.at}.label`)} className={`lt-stat-label mt-3 break-words text-base leading-snug sm:text-lg ${r.label ? '' : 'opacity-60'}`}>
                      {r.label || t('editor.statLabel')}
                    </div>
                  </div>
                </div>
                {area === 't' && (
                  <div className="lt-stat-picture" aria-hidden="true">
                    <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" onError={() => setBroken(shown ?? null)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default StatsCards;
