import React, { useRef } from 'react';
import { Sparkles } from 'lucide-react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import { useAwake } from '../Layout/heroes/common';
import './Announcement.css';

interface Props {
  text: string;
  /** LT-243: `blocks.<id>.props`, for the site editor. */
  basePath?: string;
  /** LT-758 (round 3): the block's look: 'shine', else the plain strip ('plain', absent or unknown). */
  look?: string;
  /** The page's tone here (ComposedPage): the shining notice stands on it. */
  tone?: 'bg' | 'surface';
}

/**
 * LT-136: one-line bar - a note the business wants seen first.
 * LT-758 (round 3, Erel's pick, Magic UI's "Animated Shiny Text", MIT, (c) Magic
 * UI, magicuidesign/magicui): 'shine', the note in a soft pill on the page's own
 * colours, and every few seconds a shine sweeps across its words in the reading
 * direction. The reference moves a gradient's position through the letters
 * (painted every frame); here the bright copy of the words is still and a
 * window that shows it slides across (a masked layer moving one way, its
 * words the other: transforms only). The words stand dimmed between sweeps,
 * never under 4.5:1 (the muted text's floor, LT-356); held still and in the
 * editor they stand whole and nothing sweeps; off screen and in a hidden tab
 * it waits. Moves by itself: a paid design (the free plan shows the plain strip).
 */
const Announcement: React.FC<Props> = ({ text, basePath, look, tone }) => {
  const ed = useEditAttrs();
  const { editing } = useEdit();
  const reduced = useStill();
  const ref = useRef<HTMLElement>(null);
  const shine = look === 'shine';
  const still = reduced || editing;
  useAwake(ref, shine && !still);

  if (!shine) {
    return (
      <section className="bg-light-text text-light-bg dark:bg-dark-text dark:text-dark-bg text-sm md:text-base font-semibold text-center py-3 px-4 transition-colors duration-300">
        <p {...ed(basePath && `${basePath}.text`)} className="m-0">{text}</p>
      </section>
    );
  }

  const ground = tone === 'surface' ? 'bg-light-surface dark:bg-dark-surface' : 'bg-light-bg dark:bg-dark-bg';
  const pill = tone === 'surface' ? 'bg-light-bg dark:bg-dark-bg' : 'bg-light-surface dark:bg-dark-surface';
  return (
    <section ref={ref} className={`lt-shine flex justify-center py-4 px-4 ${ground} transition-colors duration-300`} data-still={still || undefined} data-testid="announcement-shine">
      <div className={`inline-flex max-w-full items-center gap-2 rounded-2xl border border-light-text/15 dark:border-dark-text/20 px-4 py-1.5 text-sm md:text-base font-semibold text-center ${pill}`}>
        <Sparkles className="h-4 w-4 shrink-0 text-primary-readable dark:text-primary-dark-readable" aria-hidden="true" />
        <span className="lt-shine-stack">
          <p {...ed(basePath && `${basePath}.text`)} className={`m-0 ${still ? 'text-light-text dark:text-dark-text' : 'text-light-text/70 dark:text-dark-text/70'}`}>{text}</p>
          {!still && (
            <span className="lt-shine-win" aria-hidden="true">
              <span className="lt-shine-words text-light-text dark:text-dark-text">{text}</span>
            </span>
          )}
        </span>
      </div>
    </section>
  );
};
export default Announcement;
