import React, { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import { countAt, parseFigure, writeFigure } from '../blocks/count';

interface CountNumberProps {
  /** The figure as the owner wrote it ("15+", "1,200", "4.9", "מעל 200"). */
  value: string;
  /** Where the editor finds it (`blocks.<id>.props.items.<n>.value`). */
  editPath?: string;
  className?: string;
  style?: CSSProperties;
  /** Waits this long after coming into view (figures in a row start one after another). */
  delay?: number;
  /** The direction of a figure that does not count (the caller's own; a counting one takes its words'). */
  dir?: 'ltr' | 'rtl' | 'auto';
}

/**
 * LT-758 (round 4) 'count', after Magic UI's "Number Ticker" (MIT, (c) Magic UI,
 * magicuidesign/magicui), rebuilt: a figure counts up from zero once when it
 * comes into view, quick at first and settling, and ends on the owner's own text
 * character for character (count.ts reads and writes the number as written).
 * The box never changes size: the figure itself stands unseen in the same cell,
 * and the count's leading zeros keep their room unseen, with even-width digits.
 * The reference springs a motion value through React; here one frame writes two
 * text nodes and nothing else, only while it counts (about two seconds, once).
 * Off screen it does not wait: leaving the screen mid-count ends it on the
 * figure. Held still (less motion, "stop animations") and in the editor, the
 * figure stands as written; a figure that is not one plain number ("24/7")
 * always does. Screen readers read the figure once, as written.
 */
const CountNumber: React.FC<CountNumberProps> = ({ value, editPath, className = '', style, delay = 0, dir = 'auto' }) => {
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const still = useStill();
  const fig = useMemo(() => parseFigure(value), [value]);
  const counts = !!fig && !still && !editing;
  const rootRef = useRef<HTMLSpanElement>(null);
  const leadRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const lead = leadRef.current;
    const shown = shownRef.current;
    if (!counts || !fig || !root || !lead || !shown) return;
    const write = (v: number) => {
      const w = writeFigure(fig, v);
      lead.textContent = w.lead;
      shown.textContent = w.shown;
    };
    const end = () => {
      lead.textContent = '';
      shown.textContent = fig.token;
    };
    if (typeof IntersectionObserver !== 'function' || typeof requestAnimationFrame !== 'function') {
      end();
      return;
    }
    write(0);
    let raf = 0;
    let from = 0;
    let state: 'waiting' | 'counting' | 'done' = 'waiting';
    // Called only from the observer's and the frame's callbacks, once `io` below exists.
    const stop = () => {
      state = 'done';
      cancelAnimationFrame(raf);
      io.disconnect();
      end();
    };
    const frame = (now: number) => {
      raf = 0;
      const p = countAt(now - from, delay);
      if (p >= 1) {
        stop();
        return;
      }
      write(fig.value * p);
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (state === 'waiting' && entry.isIntersecting) {
        state = 'counting';
        from = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (state === 'counting' && !entry.isIntersecting) {
        stop();
      }
    }, { threshold: 0.5 });
    io.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [counts, fig, delay]);

  if (!counts || !fig) {
    return <span {...ed(editPath)} className={className} style={style} dir={dir}>{value}</span>;
  }
  return (
    <span ref={rootRef} className={`inline-grid tabular-nums ${className}`} style={style} dir={fig.rtl ? 'rtl' : 'ltr'} data-count="">
      <span className="sr-only">{value}</span>
      {/* The figure, unseen: the box's size from the start, and for good. */}
      <span aria-hidden="true" className="invisible [grid-area:1/1]">{value}</span>
      {/* The count over it, ending where the figure ends. */}
      <span aria-hidden="true" className="[grid-area:1/1] justify-self-end" data-count-live="">
        {fig.prefix}
        <span ref={leadRef} className="invisible" />
        <span ref={shownRef} />
        {fig.suffix}
      </span>
    </span>
  );
};

export default CountNumber;
