import React, { Fragment, useEffect, useRef, useState } from 'react';
import EditText from '../../EditText';
import { lowEnd } from './common';
import { MARKER_BOX, ROTATE_HOLD_MS, fadeDelay, markedTail, markerPath, seedOf, splitWords } from './headline';
import './HeadlineMotion.css';

/**
 * LT-758 (round 2, Erel's picks): how the hero's main title moves, one part for
 * every hero (heroes/headline.ts says which hero draws which). Screen readers get
 * the title as plain text: the marker is decoration, the words' entrance an
 * aria-hidden copy beside a plain one, and the rotating line reads its items once
 * and never announces a turn. Held still (less motion, "stop animations", the
 * editor) each shows its final state: the title whole, the marker drawn, the
 * first item. CSS on transform and opacity (the marker's dash aside, drawn once);
 * no frame loop.
 */

interface HeadlineTextProps {
  /** The line's words, as the owner wrote them. */
  text: string;
  /** The field the editor edits. */
  path: string;
  motion: 'highlight' | 'wordfade';
  /** wordfade: this line's first word's place in the headline (a subtitle goes on from its title). */
  from?: number;
  /** wordfade: the headline's words in all, which sets the pace. */
  total?: number;
  /** The marker starts on the reading side. */
  rtl: boolean;
  /** The final state, nothing moving. */
  still: boolean;
}

/**
 * 'highlight' (from Magic UI's "Highlighter", MIT, (c) Magic UI,
 * magicuidesign/magicui; its rough-notation drawing replaced by our own path):
 * a hand-drawn marker stroke in the site's colour under the title's last word
 * (its last two when the last is short), drawn once. 'wordfade' (from Motion
 * Primitives' "Text Effect", MIT, (c) 2024 ibelick, ibelick/motion-primitives):
 * the words enter one by one in reading order, each out of a light blur and a
 * small rise (no blur on a device of 4 cores or fewer). Split by words, never
 * letters: Arabic letters join.
 */
export const HeadlineText: React.FC<HeadlineTextProps> = ({ text, path, motion, from = 0, total, rtl, still }) => {
  const [soft] = useState(() => !lowEnd());

  if (motion === 'highlight') {
    const [head, tail] = markedTail(text);
    if (!tail) return <EditText path={path}>{text}</EditText>;
    const marker = markerPath(rtl, seedOf(tail));
    return (
      <EditText path={path}>
        {head && <>{head} </>}
        <span className="lt-hm-mark" data-hm-still={still || undefined} data-testid="headline-mark">
          {tail}
          <svg className="lt-hm-marker" viewBox={`0 0 ${MARKER_BOX.w} ${MARKER_BOX.h}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path
              d={marker.d}
              // One dash a little longer than the stroke (its length is sampled), and its start just before the
              // stroke's: nothing drawn at first, all of it at the end.
              style={{
                strokeDasharray: `${Math.round(marker.length * 102) / 100}px ${Math.round(marker.length * 300) / 100}px`,
                ['--hm-len' as string]: `${Math.round(marker.length * 105) / 100}px`,
              }}
            />
          </svg>
        </span>
      </EditText>
    );
  }

  const words = splitWords(text);
  // Held still the words simply stand: the plain title, editable as ever.
  if (still || !words.length) return <EditText path={path}>{text}</EditText>;
  const all = Math.max(total ?? 0, from + words.length);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span className={`lt-hm-fade${soft ? ' lt-hm-soft' : ''}`} aria-hidden="true" data-testid="headline-words">
        {words.map((word, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span className="lt-hm-w" style={{ animationDelay: `${fadeDelay(from + i, all)}s` }}>{word}</span>
          </Fragment>
        ))}
      </span>
    </>
  );
};

interface HeadlineRotateProps {
  /** The site's own items (headline.ts headlineItemsOf), two or more. */
  items: string[];
  /** Held still: the first item, no turn. */
  still: boolean;
  /** The line's place in its hero (margins, alignment). */
  className?: string;
}

/**
 * 'rotate' (from Fancy Components' "Text Rotate", MIT, (c) 2024 Daniel Petho,
 * danielpetho/fancy src/fancy/components/text/text-rotate.tsx): a line under the
 * title, in the site's colour, shows the site's own items one at a time, each
 * sliding up into place word by word while the last one leaves upward. Every
 * item stands in one grid cell (LT-583's carousel), so the line holds the widest
 * item's box: a long one wraps, and the page never jumps. A timer, not a frame
 * loop, turns it; it waits off screen and in a hidden tab. A paid design (it
 * moves by itself): the free plan draws the plain title.
 */
export const HeadlineRotate: React.FC<HeadlineRotateProps> = ({ items, still, className = '' }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  const [turn, setTurn] = useState<{ at: number; prev: number | null }>({ at: 0, prev: null });
  const n = items.length;

  useEffect(() => {
    const el = ref.current;
    if (still || n < 2 || !el) return;
    let seen = true;
    let timer = 0;
    const plan = () => {
      window.clearTimeout(timer);
      timer = 0;
      if (seen && !document.hidden) timer = window.setTimeout(next, ROTATE_HOLD_MS);
    };
    const next = () => {
      setTurn((t) => ({ at: (t.at + 1) % n, prev: t.at % n }));
      plan();
    };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      plan();
    }) : null;
    io?.observe(el);
    document.addEventListener('visibilitychange', plan);
    plan();
    return () => {
      window.clearTimeout(timer);
      io?.disconnect();
      document.removeEventListener('visibilitychange', plan);
    };
  }, [still, n]);

  const at = still || !n ? 0 : turn.at % n;
  const prev = still || turn.prev === null || !n ? null : turn.prev % n;
  return (
    <p ref={ref} className={`lt-hm-line ${className}`} aria-live="off" data-testid="headline-rotate" data-hm-still={still || undefined}>
      <span className="sr-only">{items.join(', ')}</span>
      <span className="lt-hm-pill bg-primary text-on-primary dark:bg-primary-dark dark:text-on-primary-dark" aria-hidden="true">
        {items.map((item, i) => (
          <span key={i} className="lt-hm-item" data-state={i === at ? (prev === null ? 'on' : 'in') : i === prev ? 'out' : undefined}>
            {splitWords(item).map((word, k) => (
              <Fragment key={k}>
                {k > 0 && ' '}
                <span className="lt-hm-iw" style={{ animationDelay: `${(0.05 + 0.06 * k).toFixed(2)}s` }}>{word}</span>
              </Fragment>
            ))}
          </span>
        ))}
      </span>
    </p>
  );
};
