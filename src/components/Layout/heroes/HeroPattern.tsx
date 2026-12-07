import React, { useRef } from 'react';
import { PATTERN_CLASS, clearMask, glowAt, maskStyle, ovalMask, type PatternKind } from './backdrop';
import { useWordsZone } from './useWordsZone';
import './HeroPattern.css';

/**
 * LT-758: Pattern Craft's still backdrops behind the hero's words (MIT,
 * megh-bari/pattern-craft, rebuilt in the site's tokens): 'dots', 'grid',
 * 'glow' (a soft light in the site's colour) and 'diagonal' (fine lines). Pure
 * CSS, nothing moves, so they are free designs. The pattern gives way where the
 * words stand (a mask clear over them, measured: a box for the lines and dots,
 * an oval for the glow, which shines from the side away from the words), so
 * the words keep the contrast of the plain background, and it fades under the
 * bar and at the hero's foot (the glow shines from the top, so it keeps it).
 */
const HeroPattern: React.FC<{ kind: PatternKind }> = ({ kind }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { zone, size } = useWordsZone(ref);
  return (
    <div
      ref={ref}
      className={`pointer-events-none absolute inset-0 ${kind === 'glow' ? 'lt-pat-foot' : 'lt-pat-edges'}`}
      aria-hidden="true"
      data-testid="hero-pattern"
      data-pattern={kind}
    >
      {/* Drawn once the words are found, so no frame shows the pattern under them. */}
      {zone && (
        <div
          className={`absolute inset-0 ${PATTERN_CLASS[kind]}`}
          style={kind === 'glow'
            // The glow's light parts round the words in an oval, and shines from the side away from them.
            ? { ...maskStyle(ovalMask(zone)), ['--lt-glow-x' as string]: glowAt(zone, size?.w ?? 0) }
            : maskStyle(clearMask(zone))}
        />
      )}
    </div>
  );
};

export default HeroPattern;
