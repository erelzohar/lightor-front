import React, { useEffect, useRef, type ComponentType } from 'react';
import { useEdit, useEditAttrs } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import ImagesService from '../../services/ImagesService';
import { tiltOf, tiltTransform } from './tilt';
import './FeatureTilt.css';

export interface TiltFeature {
  title: string;
  description: string;
  Icon: ComponentType<{ className?: string }>;
  /** The numeral or roman figure instead of the icon (the site's feature style). */
  mark?: string;
  /** The highlight's own picture (LT-588), shown in the tile's top panel. */
  image?: string;
}

/** As many columns as fill their rows. */
const GRID: Record<number, string> = {
  1: 'max-w-md mx-auto',
  2: 'sm:grid-cols-2 max-w-4xl mx-auto',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
};

const FINE_POINTER = '(hover: hover) and (pointer: fine)';

/**
 * LT-758 (round 4) 'tilt' (Erel's pick, Motion Primitives' "Tilt", MIT, (c)
 * ibelick, ibelick/motion-primitives), rebuilt for the owner's highlights: a
 * tile each, a panel in the site's colour with its icon (or its own picture)
 * over its title and words, that turns a few degrees toward a mouse moving over
 * it - the edge nearest the pointer comes forward, as the reference's - and
 * settles flat when the mouse leaves.
 *
 * The reference springs two motion values through React on every move; here a
 * move asks for one frame, which writes the tile's transform (on the
 * compositor), and a short CSS transition eases it; leaving, a longer one lays
 * it flat. Nothing runs while the mouse is away. Only a fine pointer that can
 * hover tilts it: on a phone it stands still, as it does held still (less
 * motion, "stop animations") and in the editor, where every word is editable.
 */
const FeatureTilt: React.FC<{ features: TiltFeature[] }> = ({ features }) => {
  const { editing } = useEdit();
  const ed = useEditAttrs();
  const still = useStill();
  const listRef = useRef<HTMLUListElement>(null);
  const moves = !still && !editing;

  useEffect(() => {
    const list = listRef.current;
    if (!moves || !list || typeof window.matchMedia !== 'function') return;
    const fine = window.matchMedia(FINE_POINTER);
    let raf = 0;
    let at: { cell: HTMLElement; x: number; y: number } | null = null;
    let tilted: HTMLElement | null = null;
    const flatten = () => {
      if (!tilted) return;
      tilted.style.transform = '';
      tilted.removeAttribute('data-tilting');
      tilted = null;
    };
    const draw = () => {
      raf = 0;
      const now = at;
      if (!now) return;
      const card = now.cell.querySelector<HTMLElement>('[data-tilt-card]');
      if (!card) return;
      // The cell does not turn: the pointer is measured against it, not the turned card.
      const box = now.cell.getBoundingClientRect();
      if (!box.width || !box.height) return;
      if (tilted !== card) flatten();
      card.setAttribute('data-tilting', '');
      card.style.transform = tiltTransform(tiltOf((now.x - box.left) / box.width - 0.5, (now.y - box.top) / box.height - 0.5));
      tilted = card;
    };
    const rest = () => {
      at = null;
      cancelAnimationFrame(raf);
      raf = 0;
      flatten();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !fine.matches) return;
      const target = e.target instanceof Element ? e.target : null;
      const cell = target ? target.closest<HTMLElement>('[data-tilt]') : null;
      if (!cell || !list.contains(cell)) {
        rest();
        return;
      }
      at = { cell, x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(draw);
    };
    list.addEventListener('pointermove', onMove);
    list.addEventListener('pointerleave', rest);
    return () => {
      list.removeEventListener('pointermove', onMove);
      list.removeEventListener('pointerleave', rest);
      rest();
    };
  }, [moves]);

  const n = features.length;
  if (!n) return null;
  return (
    <ul ref={listRef} className={`m-0 mb-20 grid list-none grid-cols-1 gap-6 p-0 ${GRID[n] ?? 'sm:grid-cols-2 lg:grid-cols-3'}`} data-testid="features-tilt" data-still={moves ? undefined : 'true'}>
      {features.map((f, i) => (
        <li key={i} data-tilt="" className="flex">
          <div data-tilt-card="" className="lt-tilt-card flex w-full flex-col overflow-hidden">
            <div {...ed(`components.about.features.${i}.image`, 'image')} className="lt-tilt-panel relative" aria-hidden="true">
              {f.image ? (
                <img src={ImagesService.getInstance().getImage(f.image)} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center">
                  {f.mark ? <span className="text-4xl font-bold tracking-widest">{f.mark}</span> : <f.Icon className="h-12 w-12" />}
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-6">
              <h3 {...ed(`components.about.features.${i}.title`)} className="m-0 break-words text-xl font-semibold text-light-text dark:text-dark-text">{f.title}</h3>
              <p {...ed(`components.about.features.${i}.description`)} className="m-0 break-words text-light-text/80 dark:text-dark-text/80">{f.description}</p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
};

export default FeatureTilt;
