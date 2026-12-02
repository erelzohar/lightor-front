import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import EditText from '../../EditText';
import ImagesService from '../../../services/ImagesService';
import { useEditAttrs } from '../../../services/editMode';
import { useStill } from '../../../hooks/useA11yPrefs';
import type { HeroConfig } from '../../../models/HeroConfig';
import {
  CHARM_TALL, advance, angleFrom, dropIn, endOfLine, fitHeadline, geometry, grab, initialsOf, pivotAt,
  polygonCss, pumpTarget, settled, spanOf, startMotion, touch, tugDir, type Motion, type Pt,
} from './pendulum';
import './PendulumHero.css';

interface PendulumHeroProps {
  config: HeroConfig;
  businessName?: string;
  logo?: string;
  /** The hero's own buttons (LT-680), each with a fill of its own, so they read on either face. */
  actions: ReactNode;
  /** Less motion asked, "stop animations", the editor or animLevel 'none': the cord rests in the gutter. */
  still: boolean;
  rtl: boolean;
  /** Arabic: no letter spacing (it breaks the joins). */
  noTrack: boolean;
  /** Capitals for a Latin page only. */
  latin: boolean;
  /** The charm's name for a screen reader. */
  label: string;
}

type Fit = { px: number; wrap: boolean } | null;
/** A hand on the charm. `held` once it really drags: a touch on the charm at rest waits for a move, so a tap stays a tap. */
interface Drag { id: number; to: number; hist: [number, number][]; moved: number; x0: number; y0: number; held: boolean }

/** A headline's size: one line as large as the width allows, else wrapped as large as fits; never cut. */
const fitOf = (ruler: HTMLElement, avail: number, maxH: number, w: number): Fit => {
  const max = Math.max(32, Math.min(168, w * 0.125));
  return fitHeadline((px, wrap) => {
    ruler.style.fontSize = `${px}px`;
    ruler.style.whiteSpace = wrap ? 'normal' : 'nowrap';
    ruler.style.width = wrap ? `${avail}px` : 'auto';
    // A word that does not fit must show as too wide here (the headline itself breaks one only as a last resort).
    ruler.style.overflowWrap = 'normal';
    ruler.style.wordBreak = 'normal';
    return { w: ruler.scrollWidth, h: ruler.scrollHeight };
  }, avail, maxH, { max, min: Math.min(30, max), oneLine: Math.min(max * 0.8, 72) });
};

/**
 * LT-744 'pendulum' (from Erel's PendulumWipeHero, for every kind of site): a
 * charm hangs on a cord from a pivot far above the hero, and the cord's line is
 * a hard edge between the hero's two faces: the page's own colours (the
 * subtitle, or the business's name) and their inverse (the title). Each face has
 * one headline fitted to the width and the description under it; the buttons
 * are the hero's own and stand over both faces. The charm is a medallion in the
 * site's colours with its logo, or its initials when it has none.
 *
 * It swings by itself (the reference's double pendulum and energy pump) until a
 * visitor drags it, taps it or uses the arrow keys; then autoplay is over for
 * good, the swing dies down and the cord glides to the start side's gutter,
 * where the title's face shows whole. The frame loop runs only while something
 * moves, sleeps off screen and in a hidden tab. Held still (less motion, the
 * editor), the cord simply rests in that gutter. A paid design (LT-570): on the
 * free plan the site shows the full-picture hero instead.
 */
const PendulumHero: React.FC<PendulumHeroProps> = ({ config, businessName = '', logo, actions, still: held, rtl, noTrack, latin, label }) => {
  const ed = useEditAttrs();
  const reduced = useStill();
  const still = held || reduced;

  const rootRef = useRef<HTMLDivElement>(null);
  const faceBRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const ropeRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const charmRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const wordsA = useRef<HTMLDivElement>(null);
  const wordsB = useRef<HTMLDivElement>(null);
  const rulerA = useRef<HTMLSpanElement>(null);
  const rulerB = useRef<HTMLSpanElement>(null);

  const [fitA, setFitA] = useState<Fit>(null);
  const [fitB, setFitB] = useState<Fit>(null);
  // Both headlines stand in a box as tall as the taller one, so the description under them lines up across the cord.
  const [headH, setHeadH] = useState(0);
  const [charm, setCharm] = useState(72);
  const [logoFailed, setLogoFailed] = useState(false);

  // Everything the loop reads lives here, so the loop never restarts.
  const live = useRef({
    m: startMotion(still) as Motion,
    w: 0,
    h: 0,
    restY: 0,
    target: 0.5,
    drag: null as Drag | null,
    running: false,
    seen: true,
    raf: 0,
    last: 0,
  });

  const subtitle = config.subtitle?.trim() ?? '';
  const headA = subtitle || businessName;
  const headFont = noTrack ? "'Rubik', sans-serif" : rtl ? 'var(--font-heading-rtl)' : 'var(--font-heading)';
  const pad = 'max(1.25rem, 3.4vw)';

  /** Logical x (toward the end side) to the screen's, and back. */
  const toScreen = useCallback((x: number) => (rtl ? live.current.w - x : x), [rtl]);

  const draw = useCallback(() => {
    const st = live.current;
    const { w, h, m } = st;
    if (!w || !h) return;
    const g = geometry(w, h, st.restY || 0.66 * h);
    const p = pivotAt(g, m.park);
    const a = m.s.a1;
    const rl = g.L * (still ? 1 : dropIn(m.t));
    const end: Pt = [p[0] + rl * Math.sin(a), p[1] + rl * Math.cos(a)];
    const turn = (rtl ? a : -a).toFixed(5);
    const face = faceBRef.current;
    if (face) {
      const clip = polygonCss(endOfLine(p, a, w, h), w, rtl);
      face.style.clipPath = clip;
      face.style.setProperty('-webkit-clip-path', clip);
    }
    const rope = ropeRef.current;
    if (rope) {
      rope.style.height = `${rl.toFixed(1)}px`;
      rope.style.transform = `translate(${(toScreen(p[0]) - 1).toFixed(2)}px,${p[1].toFixed(2)}px) rotate(${turn}rad)`;
    }
    const shade = shadeRef.current;
    if (shade) {
      shade.style.height = `${(rl + h * 2).toFixed(0)}px`;
      shade.style.transform = `translate(${toScreen(p[0]).toFixed(2)}px,${p[1].toFixed(2)}px) rotate(${turn}rad)${rtl ? '' : ' translateX(-100%)'}`;
    }
    const box = boxRef.current;
    if (box) box.style.transform = `translate(${(toScreen(end[0]) - g.charm / 2).toFixed(2)}px,${(end[1] - g.charm * 0.012).toFixed(2)}px)`;
    const ch = charmRef.current;
    if (ch) ch.style.transform = `rotate(${(rtl ? m.s.a2 : -m.s.a2).toFixed(5)}rad)`;
  }, [rtl, still, toScreen]);

  const frame = useCallback((now: number) => {
    const st = live.current;
    st.raf = 0;
    if (!st.seen || document.hidden) {
      st.running = false;
      return;
    }
    const dt = (now - st.last) / 1000;
    st.last = now;
    advance(st.m, dt, { drag: st.drag?.held ? st.drag.to : null, target: st.target });
    draw();
    if (!st.drag && st.m.t > 1.4 && settled(st.m)) {
      st.running = false;
      return;
    }
    st.raf = requestAnimationFrame(frame);
  }, [draw]);

  const wake = useCallback(() => {
    const st = live.current;
    if (still || st.running || !st.seen || document.hidden || !st.w) return;
    st.running = true;
    st.last = performance.now();
    st.raf = requestAnimationFrame(frame);
  }, [frame, still]);

  // Held still (or let go of stillness), the swing starts over from that state.
  const firstState = useRef(true);
  useLayoutEffect(() => {
    if (firstState.current) {
      firstState.current = false;
      return;
    }
    live.current.m = startMotion(still);
    live.current.drag = null;
    draw();
  }, [still, draw]);

  /** The charm's place and the words' zone, read off the laid-out faces. */
  const place = useCallback(() => {
    const root = rootRef.current;
    const st = live.current;
    if (!root || !st.w) return;
    const r = root.getBoundingClientRect();
    st.h = r.height;
    const room = roomRef.current?.getBoundingClientRect();
    st.restY = room && room.height ? room.top - r.top + 6 : 0.66 * st.h;
    // The zone the autoplay must clear: both faces' words, seen from the middle pivot.
    const boxes = [wordsA.current, wordsB.current].map((el) => el?.getBoundingClientRect()).filter((b): b is DOMRect => !!b && b.width > 0);
    if (!boxes.length) return;
    const x0 = Math.min(...boxes.map((b) => b.left)) - r.left;
    const x1 = Math.max(...boxes.map((b) => b.right)) - r.left;
    const y0 = Math.min(...boxes.map((b) => b.top)) - r.top;
    const y1 = Math.max(...boxes.map((b) => b.bottom)) - r.top;
    const g = geometry(st.w, st.h, st.restY);
    st.target = pumpTarget(spanOf(g.centre, rtl ? st.w - x1 : x0, y0, rtl ? st.w - x0 : x1, y1));
  }, [rtl]);

  // The faces' sizes: each headline fitted to the width, the charm's place, the words' zone.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const r = root.getBoundingClientRect();
      const w = r.width;
      const h = r.height;
      const st = live.current;
      st.w = w;
      st.h = h;
      const acts = actionsRef.current?.getBoundingClientRect().height ?? 0;
      root.style.setProperty('--pd-actions', `${Math.round(acts)}px`);
      const size = geometry(w, h).charm;
      setCharm((prev) => (prev === size ? prev : size));
      const avail = Math.min(w - 2 * Math.max(20, w * 0.034) - 8, 1180);
      const maxH = Math.max(120, h * 0.36);
      const same = (x: Fit, y: Fit) => !!x && !!y && x.px === y.px && x.wrap === y.wrap;
      /** The headline's height at its fitted size, read off its ruler. */
      const tall = (ruler: HTMLSpanElement, fit: Fit) => {
        if (!fit) return 0;
        ruler.style.fontSize = `${fit.px}px`;
        ruler.style.whiteSpace = fit.wrap ? 'normal' : 'nowrap';
        ruler.style.width = fit.wrap ? `${avail}px` : 'auto';
        return ruler.scrollHeight;
      };
      let most = 0;
      if (rulerA.current && headA) {
        const next = fitOf(rulerA.current, avail, maxH, w);
        most = Math.max(most, tall(rulerA.current, next));
        setFitA((prev) => (same(prev, next) ? prev : next));
      }
      if (rulerB.current && config.title) {
        const next = fitOf(rulerB.current, avail, maxH, w);
        most = Math.max(most, tall(rulerB.current, next));
        setFitB((prev) => (same(prev, next) ? prev : next));
      }
      const box = Math.ceil(most);
      setHeadH((prev) => (prev === box ? prev : box));
      place();
      draw();
      wake();
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    ro?.observe(root);
    if (actionsRef.current) ro?.observe(actionsRef.current);
    document.fonts?.ready.then(() => measure()).catch(() => undefined);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [headA, config.title, config.description, rtl, draw, wake, place]);

  // A second pass once the headlines carry their sizes (the words' zone and the charm's place move with them).
  useLayoutEffect(() => {
    place();
    draw();
  }, [fitA, fitB, headH, charm, place, draw]);

  // Off screen or in a hidden tab, nothing runs.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || still) return;
    const st = live.current;
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => {
      st.seen = e.isIntersecting;
      if (st.seen) wake();
    });
    io?.observe(root);
    const onVisible = () => { if (!document.hidden) wake(); };
    document.addEventListener('visibilitychange', onVisible);
    wake();
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      cancelAnimationFrame(st.raf);
      st.raf = 0;
      st.running = false;
    };
  }, [still, wake]);

  // ── The visitor's hand ─────────────────────────────────────────────────
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = rootRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    return [rtl ? r.width - x : x, e.clientY - r.top];
  };
  const pivotNow = (): Pt => {
    const st = live.current;
    return pivotAt(geometry(st.w, st.h, st.restY || 0.66 * st.h), st.m.park);
  };
  const kick = (dir: number, amount: number) => {
    const st = live.current;
    touch(st.m);
    st.m.s.w1 += dir * amount;
    wake();
  };

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    if (!st.w) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    // Swinging, the hand catches it at once; at rest in the gutter, only once it moves (a tap there tugs it out gently).
    const held = st.m.park <= 0;
    if (held) grab(st.m, geometry(st.w, st.h, st.restY || 0.66 * st.h));
    const q = local(e);
    const a = Math.max(-1.2, Math.min(1.2, angleFrom(pivotNow(), q)));
    st.drag = { id: e.pointerId, to: a, hist: [[performance.now(), a]], moved: 0, x0: q[0], y0: q[1], held };
    wake();
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    const q = local(e);
    d.moved = Math.max(d.moved, Math.hypot(q[0] - d.x0, q[1] - d.y0));
    if (!d.held && d.moved >= 6) {
      // A real drag from the gutter: the pivot is back over the middle, the cord pointing at the ring.
      grab(st.m, geometry(st.w, st.h, st.restY || 0.66 * st.h));
      d.held = true;
      d.hist = [];
    }
    const a = Math.max(-1.2, Math.min(1.2, angleFrom(pivotNow(), q)));
    d.to = a;
    const now = performance.now();
    d.hist.push([now, a]);
    while (d.hist.length > 2 && now - d.hist[0][0] > 90) d.hist.shift();
  };
  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    if (d.moved < 6) {
      // A tap is a tug, the way it already goes.
      kick(tugDir(st.m.s), 0.75);
      return;
    }
    if (d.hist.length >= 2) {
      const [h0, h1] = [d.hist[0], d.hist[d.hist.length - 1]];
      const dt = (h1[0] - h0[0]) / 1000;
      if (dt > 0.008) st.m.s.w1 = Math.max(-3.2, Math.min(3.2, (h1[1] - h0[1]) / dt));
    }
    wake();
  };
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      // Toward the arrow on the screen, whatever the page's direction.
      kick((e.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1), 0.6);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      kick(tugDir(live.current.m.s), 0.75);
    }
  };

  // ── The faces ──────────────────────────────────────────────────────────
  const headStyle = (fit: Fit): React.CSSProperties => ({
    fontFamily: headFont,
    fontSize: fit ? `${fit.px}px` : 'clamp(2.4rem, 1.2rem + 6vw, 7.5rem)',
    whiteSpace: fit && !fit.wrap ? 'nowrap' : undefined,
    minHeight: headH || undefined,
  });
  const headCls = `m-0 max-w-full font-black leading-[0.95] break-words [overflow-wrap:anywhere] ${latin ? 'uppercase' : ''} ${noTrack ? '' : 'tracking-[-0.01em]'}`;
  // The visible headlines centre their words in that shared box (the rulers measure the words alone).
  const boxCls = 'flex flex-col items-center justify-center';
  const room = Math.round(charm * CHARM_TALL + 28);

  const face = (b: boolean) => (
    <div
      ref={b ? faceBRef : undefined}
      aria-hidden={b ? undefined : true}
      data-face={b ? 'b' : 'a'}
      className={`relative flex min-h-screen flex-col items-center text-center [grid-area:1/1] ${b
        ? 'z-[2] bg-light-text text-light-bg dark:bg-dark-text dark:text-dark-bg'
        : 'z-0 bg-light-bg text-light-text dark:bg-dark-bg dark:text-dark-text'}`}
      style={{
        paddingTop: 'calc(var(--nav-offset, 5.5rem) + 1.5rem)',
        paddingBottom: 'calc(var(--pd-actions, 3.5rem) + 2rem)',
        paddingInline: pad,
      }}
    >
      <div className="lt-pd-wash pointer-events-none absolute inset-0" aria-hidden="true" />
      <div ref={b ? wordsB : wordsA} className="lt-pd-in relative flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-5 md:gap-7">
        {b ? (
          <h1 {...ed('components.hero.title')} className={`${headCls} ${boxCls}`} style={headStyle(fitB)}>
            {config.title}
            {subtitle && <span className="sr-only"> {subtitle}</span>}
          </h1>
        ) : (
          <p {...ed(subtitle ? 'components.hero.subtitle' : 'businessName')} className={`${headCls} ${boxCls}`} style={headStyle(fitA)}>{headA}</p>
        )}
        {config.description && (
          <p className={`m-0 max-w-xl text-base leading-relaxed md:text-lg ${b ? 'text-light-bg/80 dark:text-dark-bg/80' : 'text-light-text/80 dark:text-dark-text/80'}`}>
            {b ? <EditText path="components.hero.description">{config.description}</EditText> : config.description}
          </p>
        )}
      </div>
      {/* The charm's place, between the words and the buttons. */}
      <div ref={b ? roomRef : undefined} className="w-full shrink-0" style={{ height: room }} aria-hidden="true" />
      {/* Rulers: the headline measured off screen (each fitted to its own words). */}
      <span ref={b ? rulerB : rulerA} aria-hidden="true" className={`${headCls} pointer-events-none invisible absolute start-0 top-0 inline-block`} style={{ fontFamily: headFont }}>
        {b ? config.title : headA}
      </span>
    </div>
  );

  const initials = initialsOf(businessName || config.title);
  const showLogo = !!logo && !logoFailed;
  const medallion = (
    <>
      <span className="lt-pd-ring absolute left-1/2 top-0 -translate-x-1/2 rounded-full" style={{ width: charm * 0.24, height: charm * 0.24 }} />
      <span className="lt-pd-disc absolute bottom-0 left-0 flex items-center justify-center overflow-hidden rounded-full bg-primary text-on-primary dark:bg-primary-dark dark:text-on-primary-dark" style={{ width: charm, height: charm }}>
        {showLogo ? (
          <img
            src={ImagesService.getInstance().getImage(logo)}
            alt=""
            draggable={false}
            onError={() => setLogoFailed(true)}
            className="pointer-events-none h-full w-full bg-light-surface object-cover p-[3px]"
            style={{ borderRadius: '9999px' }}
          />
        ) : (
          <span className="select-none font-black leading-none" style={{ fontFamily: headFont, fontSize: charm * (initials.length > 1 ? 0.34 : 0.44) }}>{initials}</span>
        )}
        <span className="lt-pd-sheen pointer-events-none absolute inset-0 rounded-full" />
      </span>
    </>
  );

  return (
    <div
      ref={rootRef}
      className={`relative grid min-h-screen w-full overflow-hidden ${still ? 'lt-pd-still' : ''}`}
      data-testid="hero-pendulum"
      data-still={still || undefined}
    >
      {face(false)}
      <div ref={shadeRef} className="lt-pd-shade pointer-events-none absolute left-0 top-0 z-[1]" aria-hidden="true" />
      {face(true)}
      <div ref={ropeRef} className="lt-pd-rope pointer-events-none absolute left-0 top-0 z-[4]" aria-hidden="true" />
      <div ref={boxRef} className="pointer-events-none absolute left-0 top-0 z-[5]" style={{ width: charm, height: charm * CHARM_TALL }}>
        {still ? (
          <span ref={charmRef as React.RefObject<HTMLSpanElement>} className="lt-pd-charm relative block h-full w-full" aria-hidden="true">{medallion}</span>
        ) : (
          <button
            ref={charmRef as React.RefObject<HTMLButtonElement>}
            type="button"
            aria-label={label}
            className="lt-pd-charm pointer-events-auto relative block h-full w-full border-0 bg-transparent p-0"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKey}
          >
            {medallion}
          </button>
        )}
      </div>
      {/* The buttons stand over both faces, the same on either. */}
      <div ref={actionsRef} className="pointer-events-none absolute inset-x-0 bottom-0 z-[6] flex justify-center px-4 pb-8 md:pb-10">
        <div className="lt-pd-in pointer-events-auto flex flex-wrap items-center justify-center gap-4">{actions}</div>
      </div>
    </div>
  );
};

export default PendulumHero;
