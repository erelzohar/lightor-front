import { createContext, useContext } from 'react';

/**
 * LT-243 — the site editor's view of the page (`lightor-ai-split-plan.md` §4).
 *
 * While the dashboard's editor is on (it posts `LT_EDIT {on: true}`), every
 * owner-authored text and image carries the config path it is drawn from
 * (`data-lt-edit`) and every section its block id or legacy key
 * (`data-lt-section`). The overlay turns a click into that path; the editor
 * looks the path up in its registry. Nothing is annotated otherwise — public
 * pages and the register's preview never carry these attributes.
 *
 * Paths are dotted config paths with numeric indices:
 *   components.hero.title · components.about.features.1.title ·
 *   components.portfolio.items.2.url · blocks.<blockId>.props.text ·
 *   services.<appointmentTypeId>.name (saved through the services API) ·
 *   businessName · logoImageName
 */
export type EditKind = 'text' | 'image';

export interface EditState {
  /** The editor is on: elements annotated, overlay drawn, clicks held, motion paused. */
  editing: boolean;
}

export const EditContext = createContext<EditState>({ editing: false });

export const useEdit = (): EditState => useContext(EditContext);

/** The attributes marking one editable element; nothing outside the editor. */
export const editAttrs = (editing: boolean, path: string | undefined | null, kind: EditKind = 'text'): Record<string, string> =>
  editing && path ? { 'data-lt-edit': path, 'data-lt-kind': kind } : {};

/** `const ed = useEditAttrs(); <h1 {...ed('components.hero.title')}>` */
export const useEditAttrs = () => {
  const { editing } = useEdit();
  return (path: string | undefined | null, kind: EditKind = 'text') => editAttrs(editing, path, kind);
};

/** The path of a service field (services live in their own collection). */
export const servicePath = (id: string | undefined, field: 'name' | 'price' | 'image'): string | undefined =>
  id ? `services.${id}.${field}` : undefined;

// ── The bridge with the editor (postMessage) ────────────────────────────

/** Editor → site. */
export type EditorToSite =
  | { type: 'LT_EDIT'; on: boolean }
  | { type: 'LT_SELECT_PATH'; path?: string | null; section?: string | null }
  | { type: 'LT_SCROLL_TO'; path?: string | null; section?: string | null; /** 'start' when the editor's panel covers the lower screen (a phone). */ block?: 'start' | 'center' }
  /** LT-545: show another page of the site (the products, a product). */
  | { type: 'LT_GO'; path: string };

/** Site → editor. */
/**
 * LT-252: a legacy page (one without blocks) as the blocks it would be —
 * what the editor turns it into when the owner adds or moves a section.
 * `key` is the legacy section a block comes from (its EditSection id).
 */
export interface LayoutBlock {
  key: string;
  type: string;
  variant?: string;
  source?: string;
  mod?: {
    invert?: boolean;
    backdrop?: 'tinted' | 'photo' | 'pattern';
    spacing?: 'tight' | 'huge';
    scale?: 'giant' | 'micro';
    hidden?: boolean;
  };
}

export type SiteToEditor =
  | { type: 'LT_READY' }
  /**
   * LT-513: the visitor scrolled in the frame, by hand: the signup's scroll hint can go.
   * LT-764: sent again about every 150 ms while the hand scrolling goes on (`services/handScroll`).
   */
  | { type: 'LT_USER_SCROLL' }
  | { type: 'LT_LAYOUT'; blocks: LayoutBlock[] }
  | { type: 'LT_SELECT'; kind: EditKind; path: string; section: string | null; sectionType: string | null; count: number }
  | {
      type: 'LT_SELECT'; kind: 'section'; path: null; section: string; sectionType: string | null; count: 1;
      /** LT-249: every field the section shows, once each, so the editor can hand all its texts to the AI. */
      fields: { path: string; kind: EditKind }[];
    }
  | { type: 'LT_DESELECT' }
  /** LT-545: the page the site shows now, so the editor's page switcher follows. */
  | { type: 'LT_PAGE'; path: string };

const cssEscape = (value: string): string =>
  typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(value) : value.replace(/["\\]/g, '\\$&');

/** Every element drawn from `path` (a field can show in several places). */
export const elementsForPath = (root: ParentNode, path: string): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(`[data-lt-edit="${cssEscape(path)}"]`));

export const elementForSection = (root: ParentNode, section: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(`[data-lt-section="${cssEscape(section)}"]`);

/** What the owner points at: one field (by path) or a whole section. */
export interface EditTarget {
  path?: string | null;
  section?: string | null;
}
