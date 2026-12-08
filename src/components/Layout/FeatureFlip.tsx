import React, { useId, useState, type ComponentType } from 'react';
import { RotateCw } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import './FeatureFlip.css';

export interface FlipFeature {
  title: string;
  description: string;
  Icon: ComponentType<{ className?: string }>;
  /** The numeral or roman figure instead of the icon (the site's feature style). */
  mark?: string;
}

/** As many columns as fill their rows, and never wider than the cards read well. */
const GRID: Record<number, string> = {
  1: 'max-w-sm mx-auto',
  2: 'sm:grid-cols-2 max-w-3xl mx-auto',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
};

/**
 * LT-758 (round 4) 'flip' (Erel's pick, Animata's "Flip Card", MIT, (c) codse,
 * codse/animata), rebuilt for the owner's highlights: each one a card, its icon
 * and title on the front and its words on the back. A tap or a click turns it
 * over and back (a real button, `aria-pressed`, so Enter and Space do too);
 * with a mouse, pointing at it turns it while it is pointed at (only under
 * `(hover: hover)`: on a phone a hover would take the first tap, LT-605). The
 * turn is one 3D transform on the compositor; each face hides its back
 * (`backface-visibility`). Both faces stand in one grid cell, so the card is as
 * tall as its taller face and no word is ever cut; the hover sits on the card's
 * box, which does not turn, so a card edge-on never loses it and flickers. A
 * right-to-left page turns the other way. Screen readers read the title and the
 * words on either face, once.
 *
 * Held still (less motion, "stop animations") and in the editor, each card
 * stands open, its title and words together, every word editable.
 */
const FeatureFlip: React.FC<{ features: FlipFeature[] }> = ({ features }) => {
  const { language } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const still = useStill();
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const uid = useId();
  const rtl = language === 'he' || language === 'ar';
  const n = features.length;
  if (!n) return null;
  const grid = `m-0 mb-20 grid list-none grid-cols-1 gap-5 p-0 ${GRID[n] ?? 'sm:grid-cols-2 lg:grid-cols-3'}`;
  const markOf = (f: FlipFeature, size: string) => (f.mark
    ? <span className={`font-bold tracking-widest ${size}`}>{f.mark}</span>
    : <f.Icon className="h-7 w-7" />);

  if (still || editing) {
    return (
      <ul className={grid} data-testid="features-flip" data-still="true">
        {features.map((f, i) => (
          <li key={i} className="lt-flip-face lt-flip-front lt-flip-open flex flex-col gap-5">
            <span className="lt-flip-badge" aria-hidden="true">{markOf(f, 'text-lg')}</span>
            <h3 {...ed(`components.about.features.${i}.title`)} className="lt-flip-title m-0 break-words">{f.title}</h3>
            <p {...ed(`components.about.features.${i}.description`)} className="m-0 break-words text-light-text/80 dark:text-dark-text/80">{f.description}</p>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className={grid} data-testid="features-flip">
      {features.map((f, i) => {
        const on = !!open[i];
        // Named by its title, described by its words: read the same on either face.
        const title = `${uid}-t${i}`;
        const words = `${uid}-d${i}`;
        return (
          <li key={i} className="flex">
            <button
              type="button"
              aria-pressed={on}
              aria-labelledby={title}
              aria-describedby={f.description ? words : undefined}
              onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
              className={`lt-flip-card w-full text-start ${rtl ? 'lt-flip-rtl' : ''}`}
            >
              <span className="lt-flip-inner">
                <span className="lt-flip-face lt-flip-front">
                  <span className="lt-flip-badge" aria-hidden="true">{markOf(f, 'text-lg')}</span>
                  <span id={title} className="lt-flip-title break-words">{f.title}</span>
                  <RotateCw className={`lt-flip-hint ${rtl ? '-scale-x-100' : ''}`} aria-hidden="true" />
                </span>
                <span className="lt-flip-face lt-flip-back">
                  <span className="lt-flip-back-title break-words" aria-hidden="true">{f.title}</span>
                  <span id={words} className="lt-flip-words break-words">{f.description}</span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

export default FeatureFlip;
