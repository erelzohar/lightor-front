import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FeatureStack, { MASKS, scatter } from '../../components/Layout/FeatureStack';

vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language: 'he' }),
}));

// LT-740: the bars mask (it read as a hamburger) and the faded last picture are gone.
const FEATURES = [
  { title: 'Fresh', description: 'Every morning', image: 'one.webp' },
  { title: 'Local', description: 'From the area', image: 'two.webp' },
  { title: 'Fast', description: 'In minutes', image: 'three.webp' },
];
const FIVE = [...FEATURES, { title: 'Kind', description: 'Always', image: 'four.webp' }, { title: 'Near', description: 'Close by', image: 'five.webp' }];

const stack = () => screen.getByTestId('features-stack');
const images = () => Array.from(stack().querySelectorAll('img')) as HTMLImageElement[];
const tileImages = () => Array.from(stack().querySelectorAll('[data-tile] img')) as HTMLImageElement[];
const tileCount = () => stack().querySelectorAll('[data-tile]').length;

describe('the highlights stack masks (LT-740)', () => {
  it('has two masks and none of them is the stacked bars', () => {
    expect(MASKS).toHaveLength(2);
    for (const mask of MASKS) {
      expect(mask.some(([, , w, h]) => w > 95 && h < 7)).toBe(false);
    }
  });

  it('draws the first highlight\'s picture in every tile of the first mask', () => {
    render(<FeatureStack features={FEATURES} pictures={[]} />);
    expect(tileCount()).toBe(MASKS[0].length);
    expect(tileImages()).toHaveLength(MASKS[0].length);
    tileImages().forEach((img) => expect(img.src).toContain('one.webp'));
  });

  it('on a change shows only the new picture through the next mask, at once', () => {
    render(<FeatureStack features={FEATURES} pictures={[]} />);
    const before = tileImages();
    fireEvent.click(screen.getByRole('button', { name: /Local/ }));
    expect(tileCount()).toBe(MASKS[1].length);
    expect(tileImages()).toHaveLength(MASKS[1].length);
    tileImages().forEach((img) => expect(img.src).toContain('two.webp'));
    // No image of the previous picture anywhere in the stack, with no timers advanced.
    expect(images().some((img) => img.src.includes('one.webp'))).toBe(false);
    expect(images()).toHaveLength(MASKS[1].length);
    // The tiles are new elements, not the old ones with a new source.
    tileImages().forEach((img) => expect(before).not.toContain(img));
  });

  it('alternates the two masks over five highlights', () => {
    render(<FeatureStack features={FIVE} pictures={[]} />);
    FIVE.forEach((f, i) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(f.title) }));
      expect(tileCount()).toBe(MASKS[i % 2].length);
    });
  });

  it('scatter keeps returning a permutation', () => {
    for (const count of [6, 9]) {
      for (let seed = 1; seed <= 6; seed++) {
        expect([...scatter(count, seed)].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });
});
