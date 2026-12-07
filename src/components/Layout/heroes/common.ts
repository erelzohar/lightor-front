import { useEffect, type RefObject } from 'react';

// LT-445: the hero picture is the page's largest paint (LCP): fetched first,
// never lazily. Lowercase, as React 18 passes an attribute it does not know.
export const HERO_IMAGE = { fetchpriority: 'high', loading: 'eager' } as Record<string, string>;

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** An older device: it gets a lighter version of the same effect, not a broken one. */
export const lowEnd = (): boolean =>
  typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2);

/** Runs `draw` once per frame while the page scrolls (and once at the start); nothing otherwise. */
export const useScrollFrame = (enabled: boolean, draw: () => void): void => {
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; draw(); });
    };
    draw();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [enabled, draw]);
};

/**
 * LT-758 (round 3): a piece that moves by itself (the main button's running light
 * and rings, the notice's shine) waits while it cannot be seen: off screen and in
 * a hidden tab it carries `data-asleep`, which its CSS reads to pause its
 * animations (`animation-play-state`), so they stay on the compositor and stop
 * together. Nothing is set while it does not move.
 */
export const useAwake = (ref: RefObject<Element>, moving: boolean): void => {
  useEffect(() => {
    const el = ref.current;
    if (!el || !moving) return;
    let seen = true;
    const apply = () => el.toggleAttribute('data-asleep', !seen || document.hidden);
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; apply(); })
      : null;
    io?.observe(el);
    document.addEventListener('visibilitychange', apply);
    apply();
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', apply);
      el.removeAttribute('data-asleep');
    };
  }, [ref, moving]);
};
