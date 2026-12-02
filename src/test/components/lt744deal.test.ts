import { describe, expect, it } from 'vitest';
import { ASPECT, MAX_CARDS, MIN_CARDS, PHONE_W, columnsFor, dealLayout, lengthFor, panAt, poseAt, stripsFor, timing } from '../../components/Layout/deal';

/** LT-744 'deal' (Erel's CardDeal): where the cards land and how they fly there, by the scroll. */

describe('where the cards land', () => {
  it('deals three to six, in threes and pairs', () => {
    expect([MIN_CARDS, MAX_CARDS]).toEqual([3, 6]);
    expect([3, 4, 5, 6].map(columnsFor)).toEqual([3, 2, 3, 3]);
  });

  it.each([3, 4, 5, 6])('%i cards on a wide screen sit inside it, the grid centred, a short last row in the middle', (n) => {
    const L = dealLayout(n, 1280, 800);
    expect(L.phone).toBe(false);
    expect(L.h).toBeCloseTo(L.w * ASPECT);
    for (const g of L.grid) {
      expect(Math.abs(g.x) + L.w / 2).toBeLessThanOrEqual(1280 * 0.45 + 0.5);
      expect(g.y + L.h / 2).toBeLessThanOrEqual(400);
      expect(g.y - L.h / 2).toBeGreaterThanOrEqual(-400);
    }
    const lastRow = L.grid.slice(Math.floor((n - 1) / L.cols) * L.cols);
    const mid = lastRow.reduce((a, g) => a + g.x, 0) / lastRow.length;
    expect(Math.abs(mid)).toBeLessThan(0.5);
    expect(L.overflow).toBe(0);
  });

  it('on a phone stands one column and lets the stack overflow, to scroll it up as they land', () => {
    const L = dealLayout(6, 390, 844);
    expect(L.phone).toBe(true);
    expect(L.cols).toBe(1);
    expect(L.w).toBeLessThanOrEqual(390 * 0.9);
    expect(L.overflow).toBeGreaterThan(0);
    expect(L.side.slice(0, 4)).toEqual([-1, 1, -1, 1]);
    expect(PHONE_W).toBe(640);
  });

  it('grows a card to its words, never shorter than its shape', () => {
    const tall = dealLayout(4, 1280, 800, () => 400);
    expect(tall.h).toBe(400);
    const short = dealLayout(4, 1280, 800, () => 10);
    expect(short.h).toBeCloseTo(short.w * ASPECT);
  });

  it('rises each card from its own lower corner: the start half from the start side', () => {
    const L = dealLayout(6, 1280, 800);
    expect(L.side).toEqual([-1, -1, 1, -1, -1, 1]);
  });
});

describe('how they fly, by the scroll', () => {
  const W = 1280;
  const H = 800;
  const L = dealLayout(4, W, H);

  it('has every card hidden before it starts, and all down and flat at the end', () => {
    for (let i = 0; i < 4; i++) {
      expect(poseAt(i, 4, 0, L, W, H).hidden).toBe(true);
      const end = poseAt(i, 4, 1, L, W, H);
      expect(end).toMatchObject({ hidden: false, z: expect.closeTo(0, 6), rx: 0, bend: 0, landed: 1 });
      expect(Math.abs(end.ry)).toBeLessThan(1e-9);
      expect(Math.abs(end.rz)).toBeLessThan(1e-9);
      expect(end.x).toBeCloseTo(L.grid[i].x);
      expect(end.y).toBeCloseTo(L.grid[i].y);
      // The site's colour has drained out of each by the end.
      expect(end.fill).toBe(0);
    }
  });

  it('deals one after another, two in the air at a time at most', () => {
    const { start, flight, step } = timing(4);
    expect(step).toBeCloseTo(flight * 0.32);
    const P = start + step * 1.5;
    const flying = [0, 1, 2, 3].filter((i) => { const p = poseAt(i, 4, P, L, W, H); return !p.hidden && p.landed < 1; });
    expect(flying.length).toBeGreaterThanOrEqual(1);
    expect(flying.length).toBeLessThanOrEqual(3);
    expect(poseAt(3, 4, P, L, W, H).hidden).toBe(true);
  });

  it('comes in turned, curled and filled with colour, from below the screen on its own side', () => {
    const { start, flight } = timing(4);
    const p = poseAt(0, 4, start + flight * 0.05, L, W, H);
    expect(p.y).toBeGreaterThan(H / 2 - 40);
    expect(Math.sign(p.x - L.grid[0].x)).toBe(L.side[0]);
    expect(Math.abs(p.ry)).toBeGreaterThan(30);
    expect(p.bend).toBeGreaterThan(50);
    expect(p.fill).toBeGreaterThan(0);
  });

  it('scrolls a phone\'s stack up only once most cards are down', () => {
    expect(panAt(0.1, 6, 300)).toBe(0);
    expect(panAt(1, 6, 300)).toBeCloseTo(300);
    expect(panAt(1, 6, 0)).toBe(0);
  });

  it('takes longer to scroll through for more cards, and fewer strips on an older device', () => {
    expect(lengthFor(3)).toBeLessThan(lengthFor(6));
    expect(lengthFor(4)).toBeCloseTo(2.7);
    expect(stripsFor(false)).toBeGreaterThan(stripsFor(true));
    expect(stripsFor(true) % 2).toBe(0);
  });
});
