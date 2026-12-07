import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import EditText from '../../EditText';
import ImagesService from '../../../services/ImagesService';
import { useEditAttrs } from '../../../services/editMode';
import { handleWideImageError } from '../../../utils/imageFallback';
import { CUTOUT_CLASS } from '../../../utils/cutout';
import type { HeroConfig } from '../../../models/HeroConfig';
import { HERO_IMAGE, lowEnd } from './common';
import type { FanPicture } from './fan';
import { GUESS, driftOf, easeToward, isWide, maxPictures, placeFloating, pointerOffset, shiftOf, type Rect } from './floating';
import './FloatingHero.css';

interface FloatingHeroProps {
  config: HeroConfig;
  alt: string;
  /** The hero's own buttons (LT-680): the site's main button and the contact one. */
  actions: ReactNode;
  social: ReactNode;
  /** Three or more of the site's pictures, the hero's first (Hero draws the full picture below three). */
  pictures: FanPicture[];
  /** The hero picture is a round logo (see-through corners): shown whole, no frame. */
  cutout: boolean;
  rtl: boolean;
  noTrack: boolean;
  /** Less motion asked, "stop animations" or the editor: the pictures rest in their places. */
  still: boolean;
  /** LT-758: the title's and the subtitle's words as the chosen motion draws them, and the rotating line (none: as always). */
  titleText?: ReactNode;
  subtitleText?: ReactNode;
  rotateLine?: ReactNode;
}

interface Layout { box: { w: number; h: number }; words: Rect; top: number }

const same = (a: Layout | null, b: Layout): boolean => !!a
  && Math.abs(a.box.w - b.box.w) < 1 && Math.abs(a.box.h - b.box.h) < 1 && Math.abs(a.top - b.top) < 1
  && Math.abs(a.words.x0 - b.words.x0) < 1 && Math.abs(a.words.y0 - b.words.y0) < 1
  && Math.abs(a.words.x1 - b.words.x1) < 1 && Math.abs(a.words.y1 - b.words.y1) < 1;

const finePointer = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * LT-758 'floating' (Erel's pick: Fancy Components' "Parallax Floating", MIT,
 * rebuilt for the site): the business's own pictures (the hero's first, then the
 * gallery's or the products', then the services') float at three depths around
 * the centred words. Each depth follows the mouse by its own amount (on a fine
 * pointer only), and as the page scrolls the pictures part away from the words,
 * the near ones fastest; a slow drift on the compositor keeps a phone's alive.
 *
 * The pictures never come over the words: they stand in columns beside them on
 * a wide screen and in bands above and below them on a narrow one, a gap wider
 * than any of their motions away, and the scroll only takes them further.
 * Each keeps its own shape, in the site's corners. The frame loop runs only
 * while the mouse eases or the page scrolls, never off screen or in a hidden
 * tab; the drift pauses off screen. Held still (less motion, the editor) the
 * pictures rest in their places and every word is editable. A paid design
 * (LT-570): the free plan shows the full-picture hero.
 */
const FloatingHero: React.FC<FloatingHeroProps> = ({ config, alt, actions, social, pictures, cutout, rtl, noTrack, still, titleText, subtitleText, rotateLine }) => {
  const ed = useEditAttrs();
  const rootRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [low] = useState(lowEnd);
  // A picture shows once it has arrived (until then its frame and shadow would stand empty); the hero's at once.
  const [arrived, setArrived] = useState<Record<string, true>>({});
  const arrive = useCallback((src: string) => setArrived((prev) => (prev[src] ? prev : { ...prev, [src]: true })), []);

  const at = layout ?? GUESS;
  const wide = isWide(at.box, at.words);
  const slots = useMemo(
    () => placeFloating(Math.min(pictures.length, maxPictures(wide, low)), at.box, at.words, at.top, rtl),
    [pictures.length, wide, low, at.box, at.words, at.top, rtl],
  );

  // Everything the loop reads, so it never restarts.
  const live = useRef({ mouse: [0, 0] as [number, number], target: [0, 0] as [number, number], raf: 0, last: 0, seen: true, written: [] as string[] });
  const slotsRef = useRef(slots);

  /** Each picture's shift: the eased mouse and the page's scroll. */
  const write = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const st = live.current;
    const r = root.getBoundingClientRect();
    const scrolled = Math.min(Math.max(-r.top, 0), r.height);
    // Scrolled, the scroll moves them; the drift waits (the top ones may stand under the bar's blur).
    const away = scrolled > 8;
    if (away !== root.hasAttribute('data-scrolled')) root.toggleAttribute('data-scrolled', away);
    slotsRef.current.forEach((slot, i) => {
      const el = slotRefs.current[i];
      if (!el) return;
      const [x, y] = shiftOf(slot, st.mouse, scrolled);
      const t = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (st.written[i] !== t) {
        st.written[i] = t;
        el.style.transform = t;
      }
    });
  }, []);

  const frame = useCallback((now: number) => {
    const st = live.current;
    st.raf = 0;
    if (!st.seen || document.hidden) return;
    const dt = now - st.last;
    st.last = now;
    st.mouse = [easeToward(st.mouse[0], st.target[0], dt), easeToward(st.mouse[1], st.target[1], dt)];
    write();
    if (st.mouse[0] !== st.target[0] || st.mouse[1] !== st.target[1]) st.raf = requestAnimationFrame(frame);
  }, [write]);

  const wake = useCallback(() => {
    const st = live.current;
    if (still || st.raf || !st.seen) return;
    st.last = performance.now();
    st.raf = requestAnimationFrame(frame);
  }, [frame, still]);

  // Where the words and the bar are: the pictures are placed around them.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const words = wordsRef.current;
    if (!root || !words) return;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const r = root.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const wr = words.getBoundingClientRect();
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-offset')) || 88;
      const next: Layout = {
        box: { w: r.width, h: r.height },
        words: { x0: wr.left - r.left, y0: wr.top - r.top, x1: wr.right - r.left, y1: wr.bottom - r.top },
        top: Math.max(0, nav - (r.top + window.scrollY)),
      };
      setLayout((prev) => (same(prev, next) ? prev : next));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(root);
    ro?.observe(words);
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, []);

  // The pictures stand in their new places at once (a scroll already under way included).
  useLayoutEffect(() => {
    slotsRef.current = slots;
    live.current.written = [];
    if (still) {
      slotRefs.current.forEach((el) => { if (el) el.style.transform = ''; });
      return;
    }
    write();
  }, [slots, still, write]);

  // The motion: the mouse on a fine pointer, the scroll everywhere; nothing off screen or in a hidden tab.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || still) return;
    const st = live.current;
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => {
      st.seen = e.isIntersecting;
      root.toggleAttribute('data-asleep', !st.seen);
      if (st.seen) wake();
    });
    io?.observe(root);
    const onScroll = () => wake();
    const onVisible = () => { if (!document.hidden) wake(); };
    const fine = finePointer();
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      st.target = pointerOffset(e.clientX, e.clientY, root.getBoundingClientRect());
      wake();
    };
    const onLeave = () => {
      st.target = [0, 0];
      wake();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    if (fine) {
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerleave', onLeave);
    }
    wake();
    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisible);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeAttribute('data-asleep');
      root.removeAttribute('data-scrolled');
      cancelAnimationFrame(st.raf);
      st.raf = 0;
      st.mouse = [0, 0];
      st.target = [0, 0];
    };
  }, [still, wake]);

  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-screen w-full flex-col items-center overflow-hidden"
      data-testid="hero-floating"
      data-still={still || undefined}
      data-wide={wide || undefined}
      data-pictures={slots.length}
    >
      {slots.map((slot, i) => {
        const p = pictures[i];
        const whole = !!p.hero && cutout;
        const drift = driftOf(i, slot.depth);
        return (
          <div
            key={`${i}-${p.src}`}
            ref={(el) => { slotRefs.current[i] = el; }}
            className={`lt-fl-pop absolute flex items-center justify-center will-change-transform ${slot.depth === 0 ? 'z-[3]' : slot.depth === 1 ? 'z-[2]' : 'z-[1]'}`}
            style={{
              left: pct(slot.x, at.box.w),
              top: pct(slot.y, at.box.h),
              width: pct(slot.w, at.box.w),
              height: pct(slot.h, at.box.h),
              ['--fl-in' as string]: `${(0.15 + 0.12 * i).toFixed(2)}s`,
            }}
            data-depth={slot.depth}
          >
            <img
              {...ed(p.path, 'image')}
              {...(p.hero ? HERO_IMAGE : {})}
              ref={(el) => { if (el?.complete && el.naturalWidth > 0) arrive(p.src); }}
              decoding="async"
              src={ImagesService.getInstance().getImage(p.src)}
              alt={p.hero ? alt : ''}
              onLoad={() => arrive(p.src)}
              onError={(e) => { handleWideImageError(e); arrive(p.src); }}
              className={`lt-fl-drift block h-auto max-h-full w-auto max-w-full ${whole ? CUTOUT_CLASS : 'rounded-design-card object-cover shadow-xl ring-1 ring-black/10 dark:ring-white/15'} ${p.hero || arrived[p.src] ? '' : 'opacity-0'} ${still ? '' : 'transition-opacity duration-500'}`}
              style={{
                ['--fl-x' as string]: `${drift.x}px`,
                ['--fl-y' as string]: `${drift.y}px`,
                ['--fl-t' as string]: `${drift.t}s`,
                ['--fl-d' as string]: `${drift.delay}s`,
              }}
            />
          </div>
        );
      })}

      {/* Room for the pictures above the words: on a narrow screen a band, on a wide one only the bar's height. */}
      <div className="w-full shrink-0 grow min-h-[calc(var(--nav-offset,5.5rem)_+_max(14rem,28vh))] lg:min-h-[calc(var(--nav-offset,5.5rem)_+_1.5rem)]" aria-hidden="true" />
      <div ref={wordsRef} className="lt-fl-in relative z-10 flex w-full max-w-[36rem] shrink-0 flex-col items-center px-5 text-center xl:max-w-[40rem]">
        <h1
          className={`m-0 w-full font-bold text-light-text dark:text-dark-text break-words [text-wrap:balance] ${noTrack ? '' : 'tracking-tight'}`}
          style={{ fontSize: 'clamp(2.25rem, 1.3rem + 3.4vw, 4.5rem)', lineHeight: 1.06 }}
        >
          <span className="block">{titleText ?? <EditText path="components.hero.title">{config.title}</EditText>}</span>
          {config.subtitle && (
            <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText ?? <EditText path="components.hero.subtitle">{config.subtitle}</EditText>}</span>
          )}
        </h1>
        {rotateLine && <div className="mt-5">{rotateLine}</div>}
        {config.description && (
          <p className="m-0 mt-5 max-w-xl text-lg text-light-text/75 dark:text-dark-text/75 [text-wrap:balance] md:text-xl">
            <EditText path="components.hero.description">{config.description}</EditText>
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{actions}</div>
        {social && <div className="mt-6">{social}</div>}
      </div>
      {/* Room below the words: a band on a narrow screen. */}
      <div className="w-full shrink-0 grow min-h-[max(12rem,24vh)] lg:min-h-[3rem]" aria-hidden="true" />
    </div>
  );
};

export default FloatingHero;
