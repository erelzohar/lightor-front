import React, { useEffect, useMemo, useRef, useState } from 'react';
import { lowEnd } from './common';
import { OVERSCAN, RIBBON_DRIFT, RIBBON_LAYERS, ribbonPaths, ribbonPlan, zoneVeil } from './backdrop';
import { useWordsZone } from './useWordsZone';
import './HeroPaths.css';

/** Before the hero is laid out (a first paint, a test page): a desktop's. */
const GUESS = { w: 1280, h: 800 };

/**
 * LT-758 'paths' (Erel's pick: Kokonut UI's "Background Paths", MIT, rebuilt
 * for the site): a ribbon of thin lines behind the hero's words, the far depth
 * in the text colour and the two near ones in the site's colour, turning over
 * itself as it crosses the hero. The reference redraws its canvas every frame;
 * here each depth's lines are drawn once (an SVG, from the reference's own
 * curve) and the three layers drift slowly against each other on the
 * compositor (CSS keyframes on transform), so nothing runs on the page's main
 * thread. Off screen they wait; held still (less motion, the editor) they rest.
 * Over the words a still veil of the hero's own background, so the words keep
 * their contrast; an older device draws two depths of fewer lines. A paid design
 * (LT-570): the free plan shows the hero's own background.
 */
const HeroPaths: React.FC<{ still: boolean; rtl: boolean }> = ({ still, rtl }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { zone, size } = useWordsZone(ref);
  const [low] = useState(lowEnd);
  const at = size ?? GUESS;
  const plan = useMemo(() => ribbonPlan(low), [low]);
  const lines = useMemo(() => ribbonPaths(at.w, at.h, { ...plan, rtl }), [at.w, at.h, plan, rtl]);

  // Off screen the drift waits (a hidden tab draws nothing anyway).
  useEffect(() => {
    const el = ref.current;
    if (!el || still || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute('data-asleep', !e.isIntersecting));
    io.observe(el);
    return () => {
      io.disconnect();
      el.removeAttribute('data-asleep');
    };
  }, [still]);

  const ox = at.w * OVERSCAN.x;
  const oy = at.h * OVERSCAN.y;
  return (
    <div
      ref={ref}
      className="lt-paths pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
      data-testid="hero-paths"
      data-still={still || undefined}
      data-layers={plan.layers.length}
    >
      {/* Drawn once the words are found, so no frame shows a line under them. */}
      <div className={`absolute inset-0 ${zone ? 'lt-paths-on' : 'opacity-0'}`}>
        {lines.map((layerLines, n) => {
          const li = plan.layers[n];
          const drift = RIBBON_DRIFT[li];
          return (
            <svg
              key={li}
              className={`lt-paths-layer absolute ${li === 0 ? 'text-light-text dark:text-dark-text' : 'text-primary dark:text-primary-dark'}`}
              style={{
                left: `${-OVERSCAN.x * 100}%`,
                top: `${-OVERSCAN.y * 100}%`,
                width: `${(1 + 2 * OVERSCAN.x) * 100}%`,
                height: `${(1 + 2 * OVERSCAN.y) * 100}%`,
                ['--lp-x' as string]: drift.x,
                ['--lp-y' as string]: drift.y,
                ['--lp-k' as string]: drift.k,
                ['--lp-t' as string]: drift.t,
                ['--lp-d' as string]: drift.d,
              }}
              viewBox={`${(-ox).toFixed(1)} ${(-oy).toFixed(1)} ${(at.w + 2 * ox).toFixed(1)} ${(at.h + 2 * oy).toFixed(1)}`}
              preserveAspectRatio="none"
              fill="none"
              stroke="currentColor"
              strokeWidth={RIBBON_LAYERS[li].width}
              strokeLinecap="round"
              focusable="false"
              data-depth={li}
            >
              {layerLines.map((line, i) => <path key={i} d={line.d} strokeOpacity={line.opacity} />)}
            </svg>
          );
        })}
      </div>
      {/* The hero's own background under the bar and at the foot, and over the words: still boxes above the moving lines. */}
      <div className="lt-paths-veil absolute inset-0" />
      {zone && <div className="absolute" style={zoneVeil(zone)} data-testid="paths-veil" />}
    </div>
  );
};

export default HeroPaths;
