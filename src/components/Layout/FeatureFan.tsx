import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type KeyboardEvent } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import ImagesService from '../../services/ImagesService';
import { FAN_MAX, fanLayout, fanPictureOf } from './fanned';
import './FeatureFan.css';

export interface FanFeature {
  title: string;
  description: string;
  Icon: ComponentType<{ className?: string }>;
  /** The highlight's own picture; else the site's pictures in turn. */
  image?: string;
}

/** Narrower than this, the cards overlap a little more (live on resize, as useStill). */
const NARROW = '(max-width: 639.98px)';
const subscribeNarrow = (fn: () => void) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(NARROW);
  mq.addEventListener?.('change', fn);
  return () => mq.removeEventListener?.('change', fn);
};
const narrowNow = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;

type Stage = 'waiting' | 'entering' | 'settled';

/**
 * LT-758 (round 4) 'fan' (Erel's pick, Animata's "Images Reveal", MIT, (c)
 * codse, codse/animata), rebuilt for the owner's highlights: their pictures
 * (each one's own, else the site's in turn, as the stack's, LT-588) pop in once
 * as a fanned stack when the section comes into view, one a tenth of a second
 * after another, each landing at its tilt as the reference's. The chosen one
 * stands straight and forward, and its title and words show beside the stack
 * (under it on a phone): the first at first, then the one a mouse points at
 * (the card nearest it across the stack, so cards that overlap never flicker
 * between them), or a tap, or the keyboard - each card is a button, Tab and
 * the arrow keys move along them, a card in focus is chosen.
 *
 * What moves is each card's transform and opacity, CSS transitions on the
 * compositor; nothing runs once they land, and nothing before the section is
 * in view. The first card on the reading side (the right on a right-to-left
 * page, where the tilts mirror too). Held still (less motion, "stop
 * animations") and in the editor, the pictures lie flat in a grid, each over
 * its title and words, every one editable.
 */
const FeatureFan: React.FC<{ features: FanFeature[]; pictures: string[] }> = ({ features, pictures }) => {
  const { language } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const still = useStill();
  const narrow = useSyncExternalStore(subscribeNarrow, narrowNow, () => false);
  const rtl = language === 'he' || language === 'ar';
  const cards = features.slice(0, FAN_MAX).map((f, i) => ({ ...f, picture: fanPictureOf(f.image, pictures, i) }));
  const n = cards.length;
  const layout = useMemo(() => fanLayout(n, narrow, rtl), [n, narrow, rtl]);
  const moves = !still && !editing;
  const [active, setActive] = useState(0);
  const [stage, setStage] = useState<Stage>('waiting');
  const boxRef = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const uid = useId();
  const at = Math.min(active, Math.max(0, n - 1));

  // The pop-in, once, when the stack comes into view.
  useEffect(() => {
    if (!moves) return;
    const box = boxRef.current;
    if (!box) return;
    if (typeof IntersectionObserver !== 'function') {
      setStage('settled');
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setStage((s) => (s === 'waiting' ? 'entering' : s));
      io.disconnect();
    }, { threshold: 0.35 });
    io.observe(box);
    return () => io.disconnect();
  }, [moves]);

  // Landed: the cards' delays go, so a choice moves at once.
  useEffect(() => {
    if (stage !== 'entering') return;
    const id = window.setTimeout(() => setStage('settled'), n * 100 + 700);
    return () => window.clearTimeout(id);
  }, [stage, n]);

  // A mouse chooses the card whose middle is nearest it across the stack: one frame per move, nothing else.
  useEffect(() => {
    const box = boxRef.current;
    if (!moves || !box) return;
    let raf = 0;
    let x = 0;
    const pick = () => {
      raf = 0;
      const r = box.getBoundingClientRect();
      if (!r.width) return;
      const k = ((x - r.left) / r.width - 0.5) * (100 / layout.size);
      let best = 0;
      layout.poses.forEach((p, i) => { if (Math.abs(p.k - k) < Math.abs(layout.poses[best].k - k)) best = i; });
      setActive(best);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      if (!raf) raf = requestAnimationFrame(pick);
    };
    box.addEventListener('pointermove', onMove);
    return () => {
      box.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [moves, layout]);

  if (!n) return null;

  if (!moves) {
    // Laid flat: each picture over its title and words.
    return (
      <ul className="m-0 mb-20 grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="features-fan" data-still="true">
        {cards.map((c, i) => (
          <li key={i} className="flex flex-col gap-4">
            <div {...ed(`components.about.features.${i}.image`, 'image')} className="lt-fan-flat relative overflow-hidden" aria-hidden="true">
              <FanFace card={c} />
            </div>
            <h3 {...ed(`components.about.features.${i}.title`)} className="m-0 break-words text-xl font-semibold text-light-text dark:text-dark-text">{c.title}</h3>
            <p {...ed(`components.about.features.${i}.description`)} className="m-0 break-words text-light-text/80 dark:text-dark-text/80">{c.description}</p>
          </li>
        ))}
      </ul>
    );
  }

  const go = (i: number) => {
    const next = (i + n) % n;
    setActive(next);
    buttons.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    // The next card is the one further along the reading direction (to the left on a right-to-left page).
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === forward) go(i + 1);
    else if (e.key === back) go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(n - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div className="mb-20 grid items-center gap-10 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-14" data-testid="features-fan">
      <div ref={boxRef} className="lt-fan relative w-full" data-stage={stage} style={{ paddingTop: `${(layout.height * 100).toFixed(2)}%` }}>
        {cards.map((c, i) => {
          const pose = layout.poses[i];
          const style = {
            '--k': pose.k,
            '--r': pose.r,
            '--i': i,
            width: `${layout.size}%`,
            height: `${((layout.size / layout.height)).toFixed(2)}%`,
            zIndex: i === at ? 20 : i + 1,
          } as CSSProperties;
          return (
            <button
              key={i}
              ref={(el) => { buttons.current[i] = el; }}
              type="button"
              aria-pressed={i === at}
              aria-labelledby={`${uid}-t${i}`}
              aria-describedby={c.description ? `${uid}-d${i}` : undefined}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={`lt-fan-card ${i === at ? 'lt-fan-on' : ''}`}
              style={style}
            >
              <FanFace card={c} />
              {/* Named by its title, described by its words (the words beside the stack are the eyes' copy). */}
              <span id={`${uid}-t${i}`} className="sr-only">{c.title}</span>
              {c.description && <span id={`${uid}-d${i}`} className="sr-only">{c.description}</span>}
            </button>
          );
        })}
      </div>
      {/* The chosen one's words (its card carries them for screen readers). All in one cell: the column never jumps. */}
      <div className="grid" aria-hidden="true">
        {cards.map((c, i) => (
          <div key={i} className={`lt-fan-words [grid-area:1/1] ${i === at ? 'lt-fan-words-on' : ''}`}>
            <span className="text-sm font-semibold tabular-nums text-primary-readable dark:text-primary-dark-readable">{String(i + 1).padStart(2, '0')}</span>
            <span className="mt-3 block break-words text-3xl font-semibold leading-tight text-light-text dark:text-dark-text md:text-4xl">{c.title}</span>
            <span className="mt-4 block break-words text-lg leading-relaxed text-light-text/80 dark:text-dark-text/80">{c.description}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/** A card's face: its picture, else its icon on the site's colour. */
const FanFace: React.FC<{ card: FanFeature & { picture?: string } }> = ({ card }) => (card.picture ? (
  <img src={ImagesService.getInstance().getImage(card.picture)} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
) : (
  <span className="lt-fan-tint absolute inset-0 flex items-center justify-center">
    <card.Icon className="h-1/3 w-1/3" />
  </span>
));

export default FeatureFan;
