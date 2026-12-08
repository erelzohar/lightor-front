// LT-768 (Erel 2026-12-08): the openings that draw an outline or a bare-word main button as the solid
// one, in one declared list, pure and tested, so the editor can mirror it (it stopped offering a pick
// that changed nothing there).
import type { ButtonStyle } from '../../../models/DesignConfig';

/**
 * The openings whose main button keeps a fill of its own: on the parallax and
 * the expanding picture it stands on a photo, where a thin frame or a bare word
 * cannot be read (LT-531); on the pendulum it stands over both faces (LT-744);
 * the fan is drawn with a solid one, as in the design it was made from
 * (LT-667: a bare word beside the outlined contact button read as the lesser).
 *
 * The editor mirrors this list (lightor-dashboard src/utils/editorOptions.ts,
 * OWN_BUTTON_HEROES) and does not offer those two styles there. An opening
 * added later whose main button stands on a photo goes in both lists.
 */
export const PHOTO_BUTTON_HEROES: ReadonlySet<string> = new Set(['parallax', 'expand', 'pendulum', 'fan']);

/** The styles those openings draw as the solid button. */
export const SOLID_ON_PHOTO: readonly ButtonStyle[] = ['outline', 'ghost'];

/** The main button's style as an opening draws it (the opening the site really draws, after its fallbacks). */
export const mainButtonStyle = (heroLayout: string, style: ButtonStyle): ButtonStyle =>
  PHOTO_BUTTON_HEROES.has(heroLayout) && SOLID_ON_PHOTO.includes(style) ? 'solid' : style;
