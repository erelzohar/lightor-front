import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus } from 'lucide-react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useLanguage } from '../../contexts/LanguageContext';
import { useStill } from '../../hooks/useA11yPrefs';
import ImagesService from '../../services/ImagesService';
import SectionHeading from '../Layout/SectionHeading';
import type { SectionTone } from '../SectionDivider';
import type { SectionHeader } from '../../models/DesignConfig';
import type { HeadingScale } from '../../services/artDirection';
import { TONE_BG } from './blockUtils';
import { REST, SLOP, chipNear, keyStep, pairsToDraw, percentAt, type DrawnPair } from './comparison';
import './BeforeAfter.css';

interface Props {
  /** The block's own props: `title`, `pairs` [{ before, after, caption }]. */
  props?: Record<string, unknown>;
  /** The gallery, for a block made before its own pairs (its first two pictures). */
  gallery?: { url?: string; title?: string }[];
  /** A block made before its own pairs (its source is the gallery). */
  legacy?: boolean;
  /** `blocks.<id>.props` (LT-243). */
  basePath?: string;
  tone?: SectionTone;
  header?: SectionHeader;
  headerScale?: HeadingScale;
}

/** Side by side from a tablet up, one under the other on a phone. */
const GRID: Record<number, string> = { 1: 'max-w-4xl mx-auto', 2: 'sm:grid-cols-2 max-w-6xl mx-auto', 3: 'md:grid-cols-3' };

const picture = (url: string): string => ImagesService.getInstance().getImage(url);

interface FrameProps {
  pair: DrawnPair;
  n: number;
  count: number;
  rtl: boolean;
  editing: boolean;
  still: boolean;
  labels: { before: string; after: string; handle: string; pick: string; caption: string };
  basePath?: string;
}

/**
 * One pair: "after" under "before", the line between them. A mouse takes the
 * line where it presses and drags it; a finger takes it with a sideways move
 * (the frame is `touch-action: pan-y`, so an up-and-down swipe still scrolls
 * the page) and a tap jumps it there; the knob is a slider for the keyboard,
 * the arrows 5% a press. A move writes one custom property (the clip and the
 * rail both read it), no frame loop; the slider's value is kept when the
 * gesture ends. In the editor the line rests in the middle and each half is
 * its picture, to be picked.
 */
const Frame: React.FC<FrameProps> = ({ pair, n, count, rtl, editing, still, labels, basePath }) => {
  const ed = useEditAttrs();
  const frameRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(REST);
  const live = useRef(REST);
  const gesture = useRef<{ id: number; x: number; dragging: boolean; box: { left: number; width: number } } | null>(null);
  const shown = editing ? REST : value;
  const own = pair.at !== null && basePath ? `${basePath}.pairs.${pair.at}` : null;

  /** One write per move: the line's place, and which chip it has reached. */
  const paint = (next: number) => {
    live.current = next;
    const frame = frameRef.current;
    if (!frame) return;
    frame.style.setProperty('--ba', String(next));
    const near = chipNear(next);
    if (frame.getAttribute('data-near') !== near) frame.setAttribute('data-near', near);
  };
  const place = (clientX: number) => {
    const box = gesture.current?.box;
    const next = box ? percentAt(clientX, box, rtl) : null;
    if (next !== null) paint(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editing || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const touch = e.pointerType !== 'mouse';
    gesture.current = { id: e.pointerId, x: e.clientX, dragging: !touch, box: { left: rect.left, width: rect.width } };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (!touch) {
      // A mouse takes the line where it presses (and drags no picture, selects no text).
      e.preventDefault();
      place(e.clientX);
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    if (!g.dragging) {
      // A finger takes the line once it moves sideways; up and down the page scrolls (and cancels this).
      if (Math.abs(e.clientX - g.x) < SLOP) return;
      g.dragging = true;
    }
    place(e.clientX);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>, tap: boolean) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    if (tap && !g.dragging) place(e.clientX);
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setValue(live.current);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editing) return;
    const next = keyStep(e.key, live.current, rtl);
    if (next === null) return;
    e.preventDefault();
    paint(next);
    setValue(next);
  };

  // "Before" on the reading side: the left, or the right in Hebrew and Arabic.
  const beforeAt = rtl ? 'right' : 'left';
  const afterAt = rtl ? 'left' : 'right';
  const alt = (side: 'before' | 'after') => {
    const title = pair.titles?.[side === 'before' ? 0 : 1];
    return title ? `${labels[side]}: ${title}` : labels[side];
  };
  const slot = (side: 'before' | 'after', url: string) => {
    const path = own ? `${own}.${side}` : undefined;
    if (url) {
      return <img {...ed(path, 'image')} src={picture(url)} alt={alt(side)} loading="lazy" decoding="async" draggable={false} />;
    }
    // Only in the editor: the empty half, to be picked.
    return (
      <div {...ed(path, 'image')} className="lt-ba-empty bg-light-surface text-primary-readable dark:bg-dark-surface dark:text-primary-dark-readable">
        <span className="lt-ba-empty-inner text-sm font-medium" style={(side === 'before') !== rtl ? { left: 0 } : { right: 0 }}>
          <ImagePlus className="h-7 w-7" aria-hidden="true" />
          {labels.pick}
        </span>
      </div>
    );
  };
  const chip = (side: 'before' | 'after') => (
    <span aria-hidden="true" data-at={side === 'before' ? beforeAt : afterAt} className="lt-ba-chip bg-light-bg/90 text-light-text dark:bg-dark-bg/90 dark:text-dark-text">
      {labels[side]}
    </span>
  );
  const name = pair.caption ? `${labels.handle}: ${pair.caption}` : count > 1 ? `${labels.handle} ${n}` : labels.handle;
  const rounded = Math.round(shown);

  return (
    <figure className="m-0 flex flex-col gap-3" data-testid="before-after-pair">
      <div
        ref={frameRef}
        className="lt-ba-frame rounded-design-card bg-light-surface dark:bg-dark-surface"
        style={{ '--ba': String(shown) } as React.CSSProperties}
        data-near={chipNear(shown)}
        data-rtl={rtl ? '' : undefined}
        data-still={still ? '' : undefined}
        data-editing={editing ? '' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
      >
        <div className="lt-ba-after">
          {slot('after', pair.after)}
          {chip('after')}
        </div>
        <div className="lt-ba-before">
          {slot('before', pair.before)}
          {chip('before')}
        </div>
        <div className="lt-ba-rail">
          <span className="lt-ba-line" aria-hidden="true" />
          <div
            className="lt-ba-knob"
            role="slider"
            tabIndex={editing ? -1 : 0}
            aria-label={name}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rounded}
            aria-valuetext={`${labels.before} ${rounded}%, ${labels.after} ${100 - rounded}%`}
            onKeyDown={onKeyDown}
            data-testid="before-after-handle"
          >
            <ChevronLeft className="h-4 w-4 -mr-1" aria-hidden="true" />
            <ChevronRight className="h-4 w-4 -ml-1" aria-hidden="true" />
          </div>
        </div>
      </div>
      {pair.caption ? (
        <figcaption {...ed(own && `${own}.caption`)} className="m-0 break-words text-center text-light-text/80 dark:text-dark-text/80">{pair.caption}</figcaption>
      ) : editing && own ? (
        <figcaption {...ed(`${own}.caption`)} className="m-0 break-words text-center text-light-text/50 dark:text-dark-text/50">{labels.caption}</figcaption>
      ) : null}
    </figure>
  );
};

/**
 * LT-758 (round 5) 'beforeAfter' (Erel's pick, "לפני ואחרי"; rebuilt from
 * Motion Primitives' "Image Comparison", MIT, (c) ibelick,
 * ibelick/motion-primitives, and the dashboard's own Diff, LT-581): pairs of
 * the owner's pictures of the same thing, a line the visitor drags between
 * "before" and "after". Free: nothing moves until it is touched - no hint, no
 * motion of its own (held still, the same; the visitor may still move the
 * line). One to three pairs, side by side from a tablet up and one under the
 * other on a phone, each in its "before" picture's shape with both pictures
 * cropped to fill it, with its caption; the heading is the owner's, else
 * "לפני ואחרי" in the site's language. "Before" sits on the reading side: the
 * left, the right in Hebrew and Arabic. A block made before its own pairs shows
 * the gallery's first two pictures, the pair it always showed.
 */
const BeforeAfter: React.FC<Props> = ({ props, gallery, legacy = false, basePath, tone = 'bg', header, headerScale }) => {
  const { t, language } = useLanguage();
  const { editing } = useEdit();
  const still = useStill();
  const pairs = pairsToDraw(props, gallery, legacy, editing);
  if (!pairs.length) return null;
  const rtl = language === 'he' || language === 'ar';
  const own = typeof props?.title === 'string' ? props.title.trim() : '';
  const title = own || t('blocks.beforeAfterTitle');
  const labels = {
    before: t('blocks.before'),
    after: t('blocks.after'),
    handle: t('blocks.beforeAfterHandle'),
    pick: t('editor.pickPicture'),
    caption: t('editor.pairCaption'),
  };
  return (
    <section className={`section-y ${TONE_BG[tone]} transition-colors duration-300`} aria-label={title} data-testid="before-after">
      <div className="container mx-auto px-4">
        <SectionHeading title={title} variant={header} scale={headerScale} mb="mb-12" titlePath={basePath && `${basePath}.title`} />
        <ul className={`m-0 grid list-none grid-cols-1 items-start gap-8 p-0 ${GRID[pairs.length] ?? GRID[3]}`}>
          {pairs.map((pair, i) => (
            <li key={pair.at ?? `gallery-${i}`} className="min-w-0">
              <Frame pair={pair} n={i + 1} count={pairs.length} rtl={rtl} editing={editing} still={still} labels={labels} basePath={basePath} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default BeforeAfter;
