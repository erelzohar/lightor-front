import { describe, expect, it } from 'vitest';
import { curtainFits, marqueeOf, pullOf, revealOf, riseAt, wordSize } from '../../components/Layout/curtain';

/** LT-744 'curtain' (Erel's CinematicFooter): when the page slides up off it, and how its parts rise. */

describe('the curtain', () => {
  it('only when the footer fits the screen whole and the page scrolls it into place', () => {
    expect(curtainFits({ footer: 700, screen: 800, page: 3000 })).toBe(true);
    expect(curtainFits({ footer: 795, screen: 800, page: 3000 })).toBe(false);
    expect(curtainFits({ footer: 900, screen: 800, page: 3000 })).toBe(false);
    expect(curtainFits({ footer: 500, screen: 800, page: 800 })).toBe(false);
    expect(curtainFits({ footer: 0, screen: 800, page: 3000 })).toBe(false);
  });

  it('reads how much of the footer is in view, whole once all of it (or a screenful) is', () => {
    expect(revealOf(800, 600, 800)).toBe(0);
    expect(revealOf(500, 600, 800)).toBeCloseTo(0.5);
    expect(revealOf(200, 600, 800)).toBe(1);
    expect(revealOf(0, 2000, 800)).toBe(1);
    expect(revealOf(0, 0, 0)).toBe(1);
  });

  it('raises the word first, then the line and the buttons, all in place once in view', () => {
    const start = riseAt(0, 800);
    expect(start.word).toEqual({ y: 80, scale: 0.8, opacity: 0 });
    expect(start.line.opacity).toBe(0);
    expect(start.pills.opacity).toBe(0);
    const mid = riseAt(0.5, 800);
    expect(mid.word.opacity).toBeGreaterThan(mid.line.opacity);
    expect(mid.line.opacity).toBeGreaterThan(mid.pills.opacity);
    expect(riseAt(1, 800)).toEqual({ word: { y: 0, scale: 1, opacity: 1 }, line: { y: 0, opacity: 1 }, pills: { y: 0, opacity: 1 } });
  });
});

describe('its words', () => {
  it('fits the giant name to the width, within its bounds', () => {
    expect(wordSize(500, 1000, { min: 40, max: 320 })).toBe(200);
    expect(wordSize(100, 1000, { min: 40, max: 320 })).toBe(320);
    expect(wordSize(5000, 300, { min: 40, max: 320 })).toBe(40);
    expect(wordSize(0, 300, { min: 40, max: 320 })).toBe(40);
  });

  it('rolls the services, else the products, else the highlights; none, nothing', () => {
    expect(marqueeOf(['Cut', ' Cut ', 'Beard'], ['Mug'], ['Fast'])).toEqual(['Cut', 'Beard']);
    expect(marqueeOf([undefined, ' '], ['Mug', 'Bowl'], ['Fast'])).toEqual(['Mug', 'Bowl']);
    expect(marqueeOf([], [], ['Fast', ''])).toEqual(['Fast']);
    expect(marqueeOf([], [], [])).toEqual([]);
    expect(marqueeOf(Array.from({ length: 20 }, (_, i) => `s${i}`), [], [])).toHaveLength(12);
  });

  it('pulls a pill a little toward the mouse, never far', () => {
    expect(pullOf(10, -10, 200, 60)).toEqual({ x: 3, y: -3 });
    expect(pullOf(1000, 1000, 200, 60)).toEqual({ x: 50, y: 21 });
  });
});
