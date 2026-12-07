import React, { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useAwake } from '../Layout/heroes/common';
import './HeroButtons.css';

/**
 * LT-758 (round 3, Erel's picks): three more looks of the hero's main button
 * (`design.buttonStyle`), rebuilt from Magic UI (MIT, (c) Magic UI,
 * magicuidesign/magicui) for the site: its colours, its words, its corner.
 * Hero hands each its link, words and icon (LT-680: a hero never draws its own
 * main button). Every move is a transform or an opacity; held still (less motion,
 * "stop animations") and in the editor each is its plain still look.
 */
interface HeroButtonProps {
  href: string;
  label: string;
  /** The button's icon (the calendar, the form, the bag): the arrow button has its arrow instead. */
  icon?: ReactNode;
  /** The site's corner and the width, from the hero (rounded-full, w-full...). */
  className?: string;
  /** The editor's handle on the words (data-lt-edit), when the owner can change them. */
  labelAttrs?: Record<string, unknown>;
  /** Less motion asked for, or the owner editing: the still look. */
  still?: boolean;
  /** The arrow points the way the page reads. */
  rtl?: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

/**
 * 'arrow' (from Magic UI's "Interactive Hover Button" by Aayush Bharti): a pill
 * of the page's own surface with a dot in the site's colour before the words.
 * Pointed at (a mouse; never a finger, whose first tap must follow the link),
 * the dot grows until the site's colour fills the button, the words slide away,
 * and the words come back in with an arrow. On a phone, held still and in the
 * editor it stands filled, the arrow showing. Moves only when pointed at: free.
 */
export const ArrowButton: React.FC<HeroButtonProps> = ({ href, label, className = '', labelAttrs, still = false, rtl = false, onClick }) => {
  const Arrow = rtl ? ArrowLeft : ArrowRight;
  const go = (attrs?: Record<string, unknown>) => (
    <span className="lt-arrow-go">
      <span {...attrs} className="lt-arrow-label">{label}</span>
      <Arrow className="lt-arrow-icon" aria-hidden="true" />
    </span>
  );
  return (
    <a href={href} onClick={onClick} className={`lt-arrow ${className}`} data-still={still || undefined} aria-label={label} data-testid="arrow-button">
      {still ? go(labelAttrs) : (
        // Both rows in one grid cell: the button holds the wider of the two, so nothing moves around it.
        <span className="lt-arrow-stack" aria-hidden="true">
          <span className="lt-arrow-rest">
            <span className="lt-arrow-dot" />
            <span className="lt-arrow-text">{label}</span>
          </span>
          {go()}
        </span>
      )}
    </a>
  );
};

/**
 * 'shimmer' (from Magic UI's "Shimmer Button"): the button in the site's colour,
 * a light running round its edge for good. The light is a turning sweep seen
 * through a thin ring (a masked layer whose inside turns: no painting while it
 * runs); it waits off screen and in a hidden tab. Moves by itself: a paid design
 * (the free plan shows the solid button).
 */
export const ShimmerButton: React.FC<HeroButtonProps> = ({ href, label, icon, className = '', labelAttrs, still = false, onClick }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  useAwake(ref, !still);
  return (
    <a ref={ref} href={href} onClick={onClick} className={`lt-shimmer ${className}`} data-still={still || undefined} aria-label={label} data-testid="shimmer-button">
      {!still && <span className="lt-shimmer-ring" aria-hidden="true" />}
      <span className="lt-shimmer-face">
        <span {...labelAttrs} className="lt-shimmer-label">{label}</span>
        {icon && <span className="lt-shimmer-icon" aria-hidden="true">{icon}</span>}
      </span>
    </a>
  );
};

/** How far the pulse's rings swell past the button, on every side (px). */
export const PULSE_REACH = 10;

/** The scale that takes a box of w x h to (w + 2 reach) x (h + 2 reach): the same ring on every side. */
export const pulseScale = (w: number, h: number, reach = PULSE_REACH): { x: number; y: number } | null =>
  w > 0 && h > 0 ? { x: 1 + (2 * reach) / w, y: 1 + (2 * reach) / h } : null;

/**
 * 'pulse' (from Magic UI's "Pulsating Button"): soft rings in the site's colour
 * swell out of the button and fade, one after another. Each ring is a copy of
 * the button's shape grown by a scale per side (measured from the button, so the
 * ring is as wide above it as beside it) and faded out: no animated shadow,
 * nothing painted while they run; they wait off screen and in a hidden tab.
 * Moves by itself: a paid design (the free plan shows the solid button).
 */
export const PulseButton: React.FC<HeroButtonProps> = ({ href, label, icon, className = '', labelAttrs, still = false, onClick }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  useAwake(ref, !still);
  useEffect(() => {
    const el = ref.current;
    if (!el || still) return;
    const fit = () => {
      const s = pulseScale(el.offsetWidth, el.offsetHeight);
      if (!s) return;
      el.style.setProperty('--lt-pulse-x', s.x.toFixed(4));
      el.style.setProperty('--lt-pulse-y', s.y.toFixed(4));
    };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [still]);
  return (
    <a ref={ref} href={href} onClick={onClick} className={`lt-pulse ${className}`} data-still={still || undefined} aria-label={label} data-testid="pulse-button">
      {!still && (
        <>
          <span className="lt-pulse-ring" aria-hidden="true" />
          <span className="lt-pulse-ring lt-pulse-late" aria-hidden="true" />
        </>
      )}
      <span className="lt-pulse-face">
        <span {...labelAttrs} className="lt-pulse-label">{label}</span>
        {icon && <span className="lt-pulse-icon" aria-hidden="true">{icon}</span>}
      </span>
    </a>
  );
};
