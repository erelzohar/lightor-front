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
  /**
   * LT-765: where the count stands in the figure's box while it counts, so it stays where its words are.
   * 'end' (as always): its last digit where the figure's last digit will be, the zeros still to come keeping
   * their room unseen, in the figure's own direction. 'center': in the middle, under a centred label.
   * 'start': at the side the page's words start from (the right on a Hebrew page), over a label set there.
   */
  align?: 'end' | 'center' | 'start';
}

/** LT-765: the count's place in its box; 'start' is the page's start (the box takes the page's direction). */
const SELF: Record<NonNullable<CountNumberProps['align']>, string> = { end: 'justify-self-end', center: 'justify-self-center', start: 'justify-self-start' };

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
 * LT-765: centred or at the start (`align`) the count keeps no room for the
 * zeros still to come, so what shows sits in the middle of the figure's box, or
 * at the page's start, the side its label is drawn from; its box is the
 * figure's all the same, so nothing round it moves.
 */
const CountNumber: React.FC<CountNumberProps> = ({ value, editPath, className = '', style, delay = 0, dir = 'auto', align = 'end' }) => {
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
  const own = fig.rtl ? 'rtl' : 'ltr';
  if (align === 'end') {
    return (
      <span ref={rootRef} className={`inline-grid tabular-nums ${className}`} style={style} dir={own} data-count="">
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
  }
  // LT-765: the box takes the page's direction (its start is the label's), its two layers the figure's own.
  return (
    <span ref={rootRef} className={`inline-grid tabular-nums ${className}`} style={style} data-count="" data-count-align={align}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="invisible [grid-area:1/1]" dir={own}>{value}</span>
      {/* The count over it, the zeros still to come taking no room. */}
      <span aria-hidden="true" className={`[grid-area:1/1] ${SELF[align]}`} dir={own} data-count-live="">
        {fig.prefix}
        <span ref={leadRef} className="hidden" />
        <span ref={shownRef} />
        {fig.suffix}
      </span>
    </span>
  );
};

export default CountNumber;
