import React, { useEffect, useMemo, useRef, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import ImagesService from '../../services/ImagesService';
import { awaitsPreviewData } from '../../services/previewMode';
import { lowEnd } from './heroes/common';
import { MAX_CARDS, PHONE_W, clamp, columnsFor, dealLayout, lengthFor, poseAt, stripsFor, type DealLayout } from './deal';
import './FeatureDeal.css';

export interface DealFeature {
  title: string;
  description: string;
  Icon: ComponentType<{ className?: string; style?: React.CSSProperties }>;
  image?: string;
}

interface FeatureDealProps {
  /** The owner's highlights (three or more; the section draws its tiles for fewer). */
  features: DealFeature[];
  /** The line in the pinned screen: the block's own title, else the default one. */
  title: string;
  /** Where the editor finds that line (`blocks.<id>.props.title`); none on a page without blocks. */
  titlePath?: string;
}

const CURL = 100;

/** Narrower than the deal's own phone width (`PHONE_W`), live on resize like `useStill`. */
const PHONE_QUERY = `(max-width: ${PHONE_W - 0.02}px)`;
const subscribePhone = (fn: () => void) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener?.('change', fn);
  return () => mq.removeEventListener?.('change', fn);
};
const phoneNow = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches;

const fontOf = (language: string): string =>
  language === 'ar' ? "'Rubik', sans-serif" : language === 'he' ? 'var(--font-heading-rtl)' : 'var(--font-heading)';

/**
 * One card's words: its title and, by it, its icon or picture; its line at the foot. Sized
 * from the card's width (`--cw`, measured: no container units on older phones).
 */
const CardBody: React.FC<{ f: DealFeature; i: number; tint?: boolean; edit?: boolean; font: string; measure?: boolean }> = ({ f, i, tint, edit, font, measure }) => {
  const ed = useEditAttrs();
  const at = (field: string) => (edit ? ed(`components.about.features.${i}.${field}`) : {});
  return (
    <div
      data-body={measure ? '' : undefined}
      className={`lt-deal-body flex h-full w-full flex-col justify-between gap-4 ${tint
        ? 'bg-primary text-on-primary dark:bg-primary-dark dark:text-on-primary-dark'
        : 'lt-deal-plain bg-light-surface text-light-text dark:bg-dark-surface dark:text-dark-text'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span {...at('title')} className="lt-deal-title min-w-0 break-words font-semibold" style={{ fontFamily: font }}>{f.title}</span>
        {f.image ? (
          <img src={ImagesService.getInstance().getImage(f.image)} alt="" draggable={false} className="lt-deal-pic shrink-0 rounded-full object-cover" {...at('image')} />
        ) : (
          <f.Icon className={`lt-deal-icon shrink-0 ${tint ? 'text-on-primary dark:text-on-primary-dark' : 'text-primary-readable dark:text-primary-dark-readable'}`} />
        )}
      </div>
      {f.description && (
        <span {...at('description')} className={`lt-deal-line break-words ${tint ? 'text-on-primary/80 dark:text-on-primary-dark/80' : 'text-light-text/70 dark:text-dark-text/70'}`}>{f.description}</span>
      )}
    </div>
  );
};

/** A card's face: plain, the same face filled with the site's colour, and the shading of its turn. */
const Face: React.FC<{ plain: ReactNode; tint: ReactNode }> = ({ plain, tint }) => (
  <>
    <div className="absolute inset-0">{plain}</div>
    <div className="lt-deal-tint absolute inset-0">{tint}</div>
    <span className="lt-deal-shade pointer-events-none absolute inset-0" />
    <span className="lt-deal-edge-r pointer-events-none absolute inset-0" />
    <span className="lt-deal-edge-l pointer-events-none absolute inset-0" />
  </>
);

/** One strip of a card: its slice of the face, and the next strip hinged on its far edge (the reference's). */
const Strip: React.FC<{ face: ReactNode; side: 1 | -1; k: number; seg: number }> = ({ face, side, k, seg }) => {
  const a = side > 0 ? 0.5 + k / seg : 0.5 - (k + 1) / seg;
  const b = 1 - a - 1 / seg;
  // Each strip overlaps its neighbours by a pixel, so no hairline shows between them.
  const pct = (v: number) => `calc(${(v * 100).toFixed(3)}% - 1px)`;
  const turn = side > 0 ? `rotateY(calc(var(--r) * ${k === 0 ? 0.5 : 1}deg))` : `rotateY(calc(var(--l) * ${k === 0 ? -0.5 : -1}deg))`;
  return (
    <div
      className="absolute top-0 h-full [transform-style:preserve-3d]"
      style={{
        width: k === 0 ? `${100 / seg}%` : '100%',
        ...(side > 0 ? { left: k === 0 ? '50%' : '100%', transformOrigin: '0 50%' } : { right: k === 0 ? '50%' : '100%', transformOrigin: '100% 50%' }),
        transform: turn,
      }}
    >
      <div className="lt-deal-card absolute top-0 h-full overflow-hidden" style={{ left: `${(-a * seg * 100).toFixed(3)}%`, width: `${seg * 100}%`, clipPath: `inset(0 ${pct(b)} 0 ${pct(a)})` }}>
        {face}
      </div>
      {k + 1 < seg / 2 && (
        <div className="absolute inset-0 [transform-style:preserve-3d]">
          <Strip face={face} side={side} k={k + 1} seg={seg} />
        </div>
      )}
    </div>
  );
};

/**
 * LT-744 'deal' (Erel's CardDeal: "זה יכול להיות about מגניב"): the owner's
 * highlights dealt into a grid as the page scrolls. The section pins one
 * screen; its line (the block's own title) stands in the middle and fades as
 * the first card rises from a lower corner, turned nearly edge on and curled on
 * its inner edge like a sheet caught by the wind, filled with the site's colour;
 * it untwists, lands flat in its cell, and the colour drains out of it as the
 * next one lands. The light behind the grid grows as they land and, with a
 * mouse, follows it. A phone deals one column and the stack scrolls up as the
 * cards land. Nothing traps the scroll: the page scrolls as ever, the section
 * is only taller (in vh: no small-viewport units on older phones).
 *
 * Rebuilt without container units or colour mixing: the card's type is sized
 * from its measured width, the colours are the site's tokens (the light its
 * main colour, the shade its dark background). A card grows to its words,
 * never cuts them. Held still (less motion, the editor), it is a plain grid of
 * the same cards at its normal height. LT-755: so is it on a phone and in a
 * preview frame (the register's, the dashboard's), where a pinned screen of
 * background with only its line read as a blank gap between sections. A paid design (LT-570): on the free plan
 * the highlights are the plain tiles.
 */
const FeatureDeal: React.FC<FeatureDealProps> = ({ features, title, titlePath }) => {
  const { language } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const reduced = useStill();
  const phone = useSyncExternalStore(subscribePhone, phoneNow, () => false);
  const framed = useMemo(() => awaitsPreviewData(), []);
  const still = reduced || editing || phone || framed;
  const rtl = language === 'he' || language === 'ar';
  const font = fontOf(language);
  const cards = features.slice(0, MAX_CARDS);
  const n = cards.length;
  const seg = useMemo(() => stripsFor(lowEnd()), []);

  const sectionRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const lightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (still || !n) return;
    const sec = sectionRef.current;
    const pane = paneRef.current;
    if (!sec || !pane) return;
    const els = Array.from(pane.querySelectorAll<HTMLDivElement>('[data-card]'));
    const head = headRef.current;
    const light = lightRef.current;
    let raf = 0;
    let running = false;
    let visible = true;
    let then = performance.now();
    let P = -1;
    let W = 0;
    let H = 0;
    let L: DealLayout | null = null;
    const glow = { x: 0, y: 0, tx: 0, ty: 0 };
    let lastForm = '';

    const layout = () => {
      W = pane.clientWidth;
      H = pane.clientHeight;
      if (!W || !H) return;
      // How tall a card must be for its words at width w: the tallest of their faces laid out at that width.
      const need = (w: number) => {
        let most = 0;
        for (const el of els) {
          el.style.width = `${w}px`;
          el.style.setProperty('--cw', `${w}px`);
          const body = el.querySelector<HTMLElement>('[data-flat] [data-body]');
          if (!body) continue;
          body.style.height = 'auto';
          most = Math.max(most, body.scrollHeight);
          body.style.height = '';
        }
        return most;
      };
      L = dealLayout(n, W, H, need);
      for (const el of els) {
        el.style.width = `${L.w}px`;
        el.style.height = `${L.h}px`;
        el.style.margin = `${-L.h / 2}px 0 0 ${-L.w / 2}px`;
        el.style.setProperty('--cw', `${L.w}px`);
      }
      pane.style.perspective = `${Math.max(900, W * 1.1)}px`;
      sec.style.height = `calc(${lengthFor(n)} * 100vh + ${Math.round(L.overflow * 1.6)}px)`;
      if (light) {
        const r = Math.max(W, H) * 0.34;
        light.style.width = `${2 * r}px`;
        light.style.height = `${2 * r}px`;
        light.style.margin = `${-r}px 0 0 ${-r}px`;
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      if (!L) layout();
      const lay = L;
      if (!lay) {
        running = false;
        return;
      }
      const rect = sec.getBoundingClientRect();
      const target = clamp(-rect.top / Math.max(1, rect.height - H));
      P = P < 0 ? target : P + (target - P) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - P) < 1e-4) P = target;
      // The line in the middle lifts and fades as the first card starts to rise.
      if (head) {
        head.style.opacity = clamp(1 - (P - 0.01) * 11).toFixed(3);
        head.style.transform = `translate3d(0,${(-clamp(P - 0.01, 0, 0.1) * 0.6 * H).toFixed(1)}px,0)`;
      }
      let landed = 0;
      els.forEach((el, i) => {
        const pose = poseAt(i, n, P, lay, W, H, CURL);
        landed += pose.landed / n;
        el.style.visibility = pose.hidden ? 'hidden' : 'visible';
        if (pose.hidden) return;
        // A right-to-left page deals the mirror image.
        const m = rtl ? -1 : 1;
        el.style.transform = `translate3d(${(m * pose.x).toFixed(1)}px,${pose.y.toFixed(1)}px,${pose.z.toFixed(1)}px) rotateX(${pose.rx.toFixed(2)}deg) rotateY(${(m * pose.ry).toFixed(2)}deg) rotateZ(${(m * pose.rz).toFixed(2)}deg)`;
        const flat = pose.bend < 0.25;
        (el.children[0] as HTMLElement).style.visibility = flat ? 'hidden' : '';
        (el.children[1] as HTMLElement).style.visibility = flat ? '' : 'hidden';
        // Curled on its inner edge (the one facing the middle of the grid).
        const side = m * lay.side[i];
        const half = seg / 2;
        const inner = (pose.bend / half).toFixed(3);
        const outer = ((pose.bend * 0.08) / half).toFixed(3);
        el.style.setProperty('--r', side < 0 ? inner : outer);
        el.style.setProperty('--l', side < 0 ? outer : inner);
        const face = Math.cos((pose.ry * Math.PI) / 180) * Math.cos((pose.rx * Math.PI) / 180);
        el.style.setProperty('--sh', (0.35 * (1 - face * face)).toFixed(3));
        const edge = Math.min(0.32, pose.bend / 320).toFixed(3);
        el.style.setProperty('--edge-r', side < 0 ? edge : '0');
        el.style.setProperty('--edge-l', side < 0 ? '0' : edge);
        el.style.setProperty('--fill', pose.fill.toFixed(3));
      });
      const form = landed.toFixed(3);
      if (form !== lastForm) {
        pane.style.setProperty('--form', form);
        lastForm = form;
      }
      // The light behind the grid follows a mouse once the cards are down, and rests in the middle without one.
      const k = 1 - Math.exp(-dt * 6);
      glow.x += (glow.tx - glow.x) * k;
      glow.y += (glow.ty - glow.y) * k;
      if (light) light.style.transform = `translate3d(${(W / 2 + glow.x).toFixed(1)}px,${(H / 2 + glow.y).toFixed(1)}px,0)`;
      const moving = Math.abs(target - P) > 1e-4 || Math.abs(glow.tx - glow.x) + Math.abs(glow.ty - glow.y) > 0.5;
      if (visible && moving) raf = requestAnimationFrame(frame);
      else running = false;
    };

    const wake = () => {
      if (running || !visible) return;
      running = true;
      then = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    }, { rootMargin: '100px' });
    io?.observe(sec);
    window.addEventListener('scroll', wake, { passive: true });
    layout();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      layout();
      wake();
    });
    ro?.observe(pane);
    document.fonts?.ready.then(() => { layout(); wake(); }).catch(() => undefined);

    const mouse = typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches;
    const rest = () => {
      glow.tx = 0;
      glow.ty = L && L.grid.length ? (L.grid[0].y + L.grid[L.grid.length - 1].y) / 2 : 0;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const b = pane.getBoundingClientRect();
      glow.tx = e.clientX - b.left - b.width / 2;
      glow.ty = e.clientY - b.top - b.height / 2;
      wake();
    };
    rest();
    if (mouse) {
      pane.addEventListener('pointermove', onMove);
      pane.addEventListener('pointerleave', rest);
    }
    wake();
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('scroll', wake);
      pane.removeEventListener('pointermove', onMove);
      pane.removeEventListener('pointerleave', rest);
    };
  }, [still, n, rtl, seg]);

  if (!n) return null;

  if (still) {
    // A plain grid of the same cards, at the section's normal height (less motion asked, the editor, a phone, a preview).
    const cols = columnsFor(n);
    return (
      <div className="mb-20" data-testid="features-deal" data-still="true">
        <h2 {...ed(titlePath)} className="mb-10 text-center text-3xl font-bold text-light-text dark:text-dark-text md:mb-14 md:text-5xl" style={{ fontFamily: font }}>{title}</h2>
        <ul className={`m-0 mx-auto grid list-none grid-cols-1 gap-4 p-0 ${cols === 2 ? 'max-w-4xl sm:grid-cols-2' : 'max-w-6xl sm:grid-cols-2 lg:grid-cols-3'}`}>
          {cards.map((f, i) => (
            // No overflow clip: a box with a ratio grows to its words only when nothing clips it.
            <li key={i} className="lt-deal-card lt-deal-still aspect-[5/3]">
              <CardBody f={f} i={i} edit font={font} />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div ref={sectionRef} className="lt-deal relative mb-10" style={{ height: `calc(${lengthFor(n)} * 100vh)`, marginInline: 'calc(50% - 50vw)' }} data-testid="features-deal">
      <div ref={paneRef} className="sticky top-0 h-screen overflow-hidden">
        {/* The site's colour rising from below as the cards land, and the light that follows a mouse. */}
        <div className="lt-deal-bloom pointer-events-none absolute inset-x-0 bottom-0 h-full" aria-hidden="true" />
        <div ref={lightRef} className="lt-deal-light pointer-events-none absolute left-0 top-0 rounded-full" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 pb-[6vh] text-center">
          <h2 ref={headRef} className="m-0 max-w-4xl break-words text-5xl font-semibold leading-[1.05] text-light-text dark:text-dark-text md:text-7xl" style={{ fontFamily: font }}>{title}</h2>
        </div>
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 [transform-style:preserve-3d]" aria-hidden="true">
          {cards.map((f, i) => {
            const face = <Face plain={<CardBody f={f} i={i} font={font} />} tint={<CardBody f={f} i={i} tint font={font} />} />;
            return (
              <div key={i} data-card className="absolute left-0 top-0 will-change-transform [transform-style:preserve-3d]" style={{ visibility: 'hidden' }}>
                {/* Bent, the card is a chain of strips; flat, it is one face, so no seam shows along its edges. */}
                <div data-strips className="absolute inset-0 [transform-style:preserve-3d]">
                  <Strip face={face} side={1} k={0} seg={seg} />
                  <Strip face={face} side={-1} k={0} seg={seg} />
                </div>
                <div data-flat className="lt-deal-card absolute inset-0 overflow-hidden" style={{ visibility: 'hidden' }}>
                  <div className="absolute inset-0"><CardBody f={f} i={i} font={font} measure /></div>
                  {/* Flat, the colour drains back into its top corner with a soft curved edge. */}
                  <div className={`lt-deal-drain absolute inset-0 ${rtl ? 'lt-deal-drain-rtl' : ''}`}><CardBody f={f} i={i} tint font={font} /></div>
                </div>
              </div>
            );
          })}
        </div>
        <ul className="sr-only">
          {cards.map((f, i) => <li key={i}>{f.description ? `${f.title}: ${f.description}` : f.title}</li>)}
        </ul>
      </div>
    </div>
  );
};

export default FeatureDeal;
