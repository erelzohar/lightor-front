import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import { useScrollFrame } from './heroes/common';
import { curtainFits, pullOf, revealOf, riseAt, wordSize } from './curtain';
import './FooterCurtain.css';

export interface CurtainAction {
  key: string;
  label: string;
  icon: ReactNode;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
}
export interface CurtainLink {
  key: string;
  label: string;
  href?: string;
  external?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
}

interface FooterCurtainProps {
  businessName: string;
  /** The services (else the products, else the highlights) on the slanted strip; none, no strip. */
  marquee: string[];
  /** The big line: the site's main action in the owner's words, else the default for it. */
  line: string;
  /** Where the editor writes those words (the main button's own: `components.hero.cta`). */
  linePath?: string;
  /** The site's own actions: the main one first (book, ask, see the products), then contact, WhatsApp, phone. */
  actions: CurtainAction[];
  /** The links the footer always carries: privacy, terms, security, the accessibility statement. */
  links: CurtainLink[];
  social: { key: string; label: string; href: string; icon: ReactNode }[];
  rights: string;
  /** Lightor's line ("רוצה גם אתר כזה?", LT-639), where the reference credited its maker. */
  credit: { label: string; href: string };
  backLabel: string;
  onTop: () => void;
}

/** Whether something above the footer makes a fixed box move with it (a transform, a filter...): then no curtain. */
const fixedIsBroken = (el: HTMLElement): boolean => {
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const s = getComputedStyle(p);
    const will = s.willChange || '';
    if ((s.transform && s.transform !== 'none') || (s.filter && s.filter !== 'none') || (s.perspective && s.perspective !== 'none')
      || /transform|filter|perspective/.test(will) || /paint|layout|strict|content/.test(s.contain || '')) return true;
    const backdrop = (s as CSSStyleDeclaration & { backdropFilter?: string; webkitBackdropFilter?: string }).backdropFilter;
    if (backdrop && backdrop !== 'none') return true;
  }
  return false;
};

/** A pill drawn a little toward a mouse (only where there is one: no hover move on a phone). */
const useMagnet = () => {
  const hover = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches;
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!hover || e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const { x, y } = pullOf(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width, r.height);
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(1.04)`;
  };
  const onPointerLeave = (e: React.PointerEvent<HTMLElement>) => { e.currentTarget.style.transform = ''; };
  return hover ? { onPointerMove, onPointerLeave } : {};
};

/**
 * LT-744 'curtain' (Erel's CinematicFooter: "סוג חדש של footer"): the page
 * slides up off the footer, which waits underneath like a stage behind a
 * curtain, in the site's dark colours: a breathing glow of its main colour, a
 * fine grid, the business's name huge and faint, a slanted strip of its
 * services (else its products, else its highlights), a big line (its main
 * action in the owner's words), the site's own actions as pills (book or ask,
 * contact, WhatsApp, phone), the footer's links as smaller pills, the social
 * links, and a bar with the year and name, Lightor's line and back to the top.
 *
 * The curtain only when the footer fits the screen whole and nothing above it
 * moves a fixed box; otherwise, held still (less motion, the editor), it is an
 * ordinary footer in the page's flow and nothing is cut. Rebuilt without gsap,
 * without blur (no backdrop blur over what moves, the glow is a soft gradient):
 * the rise is a passive scroll and a frame per scroll, the glow and the strip
 * CSS loops on the compositor that sleep off screen, the magnetic pull only
 * under a mouse. A paid design (LT-570): on the free plan the site shows its
 * columns footer instead.
 */
const FooterCurtain: React.FC<FooterCurtainProps> = ({ businessName, marquee, line, linePath, actions, links, social, rights, credit, backLabel, onTop }) => {
  const { language } = useLanguage();
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const reduced = useStill();
  const still = reduced || editing;
  const rtl = language === 'he' || language === 'ar';
  const arabic = language === 'ar';
  const font = arabic ? "'Rubik', sans-serif" : rtl ? 'var(--font-heading-rtl)' : 'var(--font-heading)';
  const magnet = useMagnet();

  const wrapRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLHeadingElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);
  const [curtain, setCurtain] = useState<{ on: boolean; h: number; after: number }>({ on: false, h: 0, after: 0 });
  const [word, setWord] = useState<{ px: number; wrap: boolean }>({ px: 0, wrap: false });
  const [asleep, setAsleep] = useState(true);

  // The giant word: the business's name as wide as the footer allows, on one line, never cut.
  useLayoutEffect(() => {
    const ruler = rulerRef.current;
    const foot = footRef.current;
    if (!ruler || !foot) return;
    const fit = () => {
      ruler.style.fontSize = '100px';
      const avail = foot.clientWidth - 48;
      const px = wordSize(ruler.scrollWidth, avail, { min: 40, max: Math.min(320, foot.clientWidth * 0.26) });
      // A name too long for one line even small wraps instead of running off the edge.
      const wrap = (ruler.scrollWidth * px) / 100 > avail + 1;
      setWord((prev) => (prev.px === px && prev.wrap === wrap ? prev : { px, wrap }));
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(foot);
    document.fonts?.ready.then(fit).catch(() => undefined);
    return () => ro?.disconnect();
  }, [businessName]);

  // The curtain: on while the footer fits the screen and the page scrolls it into place.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const foot = footRef.current;
    if (!wrap || !foot || still) {
      setCurtain((prev) => (prev.on ? { on: false, h: 0, after: 0 } : prev));
      return;
    }
    // A phone's bars come and go: the footer must fit with them shown.
    const margin = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches ? 110 : 8;
    let lastW = window.innerWidth;
    let lastH = window.innerHeight;
    const check = () => {
      const h = foot.offsetHeight;
      const screen = window.innerHeight;
      const page = document.documentElement.scrollHeight;
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const on = curtainFits({ footer: h, screen: screen - margin + 8, page }) && !fixedIsBroken(wrap);
      const after = Math.max(0, Math.round(page - (top + h)));
      setCurtain((prev) => (prev.on === on && prev.h === h && prev.after === after ? prev : { on, h, after }));
    };
    check();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(foot);
    ro?.observe(document.body);
    const onResize = () => {
      if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 120) return;
      lastW = window.innerWidth;
      lastH = window.innerHeight;
      check();
    };
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [still]);

  // The rise: the giant word grows into place, then the big line and the pills, as the footer comes into view.
  const draw = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const screen = window.innerHeight;
    const rise = riseAt(revealOf(r.top, r.height, screen), screen);
    const w = wordRef.current;
    if (w) {
      w.style.transform = `translate3d(0,${rise.word.y.toFixed(1)}px,0) scale(${rise.word.scale.toFixed(4)})`;
      w.style.opacity = rise.word.opacity.toFixed(3);
    }
    const l = lineRef.current;
    if (l) {
      l.style.transform = `translate3d(0,${rise.line.y.toFixed(1)}px,0)`;
      l.style.opacity = rise.line.opacity.toFixed(3);
    }
    const p = pillsRef.current;
    if (p) {
      p.style.transform = `translate3d(0,${rise.pills.y.toFixed(1)}px,0)`;
      p.style.opacity = rise.pills.opacity.toFixed(3);
    }
  }, []);
  useScrollFrame(!still, draw);
  useLayoutEffect(() => {
    if (!still) return;
    for (const el of [wordRef.current, lineRef.current, pillsRef.current]) {
      if (!el) continue;
      el.style.transform = '';
      el.style.opacity = '';
    }
  }, [still]);

  // The glow and the strip sleep off screen.
  useEffect(() => {
    const foot = footRef.current;
    if (!foot || still || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAsleep(!e.isIntersecting));
    io.observe(curtain.on ? wrapRef.current ?? foot : foot);
    return () => io.disconnect();
  }, [still, curtain.on]);

  const pill = 'lt-curtain-pill inline-flex items-center justify-center gap-2.5 rounded-full text-center font-semibold';
  const strip = marquee.length ? [...marquee, ...marquee, ...marquee].slice(0, Math.max(marquee.length, 9)) : [];

  return (
    <div
      ref={wrapRef}
      className="relative"
      data-testid="footer-curtain"
      data-curtain={curtain.on || undefined}
      style={curtain.on ? { height: curtain.h, clipPath: 'inset(0)', WebkitClipPath: 'inset(0)' } : undefined}
    >
      <footer
        ref={footRef}
        className={`lt-curtain flex flex-col overflow-hidden bg-dark-bg text-dark-text ${curtain.on ? 'fixed inset-x-0 z-0' : 'relative'} ${still ? 'lt-curtain-still' : ''}`}
        style={curtain.on ? { bottom: curtain.after } : undefined}
        data-asleep={asleep || still || undefined}
      >
        <div className="lt-curtain-glow pointer-events-none absolute" aria-hidden="true" />
        <div className="lt-curtain-grid pointer-events-none absolute inset-0" aria-hidden="true" />

        {/* The business's name, huge and faint, behind everything. */}
        <div ref={wordRef} className="lt-curtain-word pointer-events-none absolute inset-x-0 bottom-3 z-0 text-center" aria-hidden="true">
          <span {...ed('businessName')} className="inline-block max-w-full break-words font-black" style={{ fontFamily: font, fontSize: word.px ? `${word.px}px` : '18vw', whiteSpace: word.wrap ? 'normal' : 'nowrap' }}>{businessName}</span>
          <span ref={rulerRef} className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap font-black" style={{ fontFamily: font }}>{businessName}</span>
        </div>

        {/* The slanted strip of what the business does. */}
        {strip.length > 0 && (
          <div className="lt-curtain-band pointer-events-none absolute inset-x-0 top-10 z-10 overflow-hidden py-3.5 md:top-12 md:py-4" aria-hidden="true">
            <div className={`lt-marquee flex w-max items-center whitespace-nowrap text-xs font-bold uppercase md:text-sm ${arabic ? '' : 'tracking-[0.3em]'}`} style={{ animationDuration: `${Math.max(30, strip.join('').length * 0.5)}s` }}>
              {[0, 1].map((copy) => (
                <span key={copy} className="flex items-center">
                  {strip.map((item, i) => (
                    <span key={i} className="flex items-center gap-10 px-5 md:gap-12 md:px-6">
                      <span>{item}</span>
                      <span className="lt-curtain-star inline-block h-1.5 w-1.5 rotate-45" />
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className={`relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 pb-10 ${strip.length ? 'pt-36 md:pt-44' : 'pt-20 md:pt-28'}`}>
          <h2
            ref={lineRef}
            {...ed(linePath)}
            className={`lt-curtain-line mb-10 max-w-full break-words text-center text-5xl font-black leading-[1.02] md:mb-12 md:text-7xl lg:text-8xl ${arabic ? '' : 'tracking-tight'}`}
            style={{ fontFamily: font }}
          >
            {line}
          </h2>
          <div ref={pillsRef} className="flex w-full flex-col items-center gap-6">
            {actions.length > 0 && (
              <ul className="m-0 flex w-full list-none flex-wrap justify-center gap-3 p-0 md:gap-4">
                {actions.map((a, i) => {
                  const cls = `${pill} ${i === 0 ? 'lt-curtain-main' : ''} px-7 py-4 text-sm md:px-9 md:py-5 md:text-base`;
                  return (
                    <li key={a.key}>
                      {a.href ? (
                        <a href={a.href} onClick={a.onClick} className={cls} {...magnet}>{a.icon}<span>{a.label}</span></a>
                      ) : (
                        <button type="button" onClick={a.onClick} className={cls} {...magnet}>{a.icon}<span>{a.label}</span></button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <ul className="m-0 flex w-full list-none flex-wrap justify-center gap-2.5 p-0 md:gap-4">
              {links.map((l) => (
                <li key={l.key}>
                  {l.href ? (
                    <a href={l.href} onClick={l.onClick} target={l.external ? '_blank' : undefined} rel={l.external ? 'noopener noreferrer' : undefined} className={`${pill} lt-curtain-quiet px-5 py-2.5 text-xs md:px-6 md:py-3 md:text-sm`} {...magnet}>{l.label}</a>
                  ) : (
                    <button type="button" onClick={l.onClick} className={`${pill} lt-curtain-quiet px-5 py-2.5 text-xs md:px-6 md:py-3 md:text-sm`} {...magnet}>{l.label}</button>
                  )}
                </li>
              ))}
            </ul>
            {social.length > 0 && (
              <ul className="m-0 flex list-none gap-3 p-0">
                {social.map((s) => (
                  <li key={s.key}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className={`${pill} lt-curtain-quiet h-11 w-11`} {...magnet}>{s.icon}</a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="relative z-20 flex w-full flex-col items-center justify-between gap-5 px-6 pb-8 md:flex-row md:px-12">
          <p className={`order-2 m-0 text-center text-[11px] font-semibold uppercase text-dark-text/60 md:order-1 md:text-xs ${arabic ? '' : 'tracking-widest'}`}>{rights}</p>
          <a href={credit.href} target="_blank" rel="noopener noreferrer" className={`${pill} lt-curtain-quiet order-1 px-6 py-3 text-xs md:order-2 md:text-sm`} {...magnet}>{credit.label}</a>
          <button type="button" onClick={onTop} aria-label={backLabel} className={`${pill} lt-curtain-quiet lt-curtain-top order-3 h-12 w-12`} {...magnet}>
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
};

export default FooterCurtain;
