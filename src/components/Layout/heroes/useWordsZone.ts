import { useLayoutEffect, useState, type RefObject } from 'react';
import { sameZone, wordsZone, type Zone } from './backdrop';

/** The hero's words: its headings, paragraphs and buttons (the pictures and the backdrop are not). */
const WORDS = 'h1, h2, p, a, button';

export interface WordsZone {
  /** Where the words stand in the hero, padded; null before the hero is laid out. */
  zone: Zone | null;
  /** The hero's size, px; null before it is laid out. */
  size: { w: number; h: number } | null;
}

/**
 * LT-758: where the hero's words stand, for a backdrop drawn in the same hero
 * (its parent section) to give way there. Measured when the hero or any of its
 * words changes size (a font arriving, the owner typing in the editor), never
 * on scroll or in a frame loop.
 */
export const useWordsZone = (host: RefObject<HTMLElement>): WordsZone => {
  const [state, setState] = useState<WordsZone>({ zone: null, size: null });

  useLayoutEffect(() => {
    const el = host.current;
    const section = el?.parentElement;
    if (!el || !section) return;
    let alive = true;
    const watched = new Set<Element>();
    let ro: ResizeObserver | null = null;
    const measure = () => {
      if (!alive) return;
      const box = section.getBoundingClientRect();
      const words = Array.from(section.querySelectorAll(WORDS)).filter((n) => !el.contains(n));
      for (const n of words) if (!watched.has(n)) { watched.add(n); ro?.observe(n); }
      const zone = wordsZone(words.map((n) => n.getBoundingClientRect()), box);
      const size = box.width > 0 && box.height > 0 ? { w: Math.round(box.width), h: Math.round(box.height) } : null;
      setState((prev) => (sameZone(prev.zone, zone) && prev.size?.w === size?.w && prev.size?.h === size?.h ? prev : { zone, size }));
    };
    ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(section);
    measure();
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [host]);

  return state;
};
