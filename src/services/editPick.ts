import { elementForSection, elementsForPath, type EditKind, type SiteToEditor } from './editMode';

/**
 * LT-243 / LT-289: what the site editor's overlay (components/EditOverlay)
 * reads off the page: the box an element occupies and the field or section a
 * click picks. LT-764: in a file of its own, so only an edited site (the
 * overlay comes as a part) downloads it; editMode holds what every site uses.
 */

/**
 * The box an element occupies on screen. A section wrapper is
 * `display: contents` (no box of its own, so it cannot disturb the layout),
 * so its box is the union of the boxes it contains. LT-289: the boxes, not a
 * range over the text — a range also counts what a box clips, so the navbar's
 * closed menu (zero height, its links spilling below) stretched the outline
 * far down the page.
 */
export const boxOf = (el: Element): DOMRect | null => {
  const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
  let rect: DOMRect | null;
  if (style?.display === 'contents') {
    const parts: DOMRect[] = [];
    for (const node of Array.from(el.childNodes)) {
      if (node instanceof Element) {
        const box = boxOf(node);
        if (box) parts.push(box);
      } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        if (typeof range.getBoundingClientRect === 'function') parts.push(range.getBoundingClientRect()); // not in jsdom
      }
    }
    if (!parts.length) return null;
    const left = Math.min(...parts.map((r) => r.left));
    const top = Math.min(...parts.map((r) => r.top));
    rect = new DOMRect(left, top, Math.max(...parts.map((r) => r.right)) - left, Math.max(...parts.map((r) => r.bottom)) - top);
  } else {
    rect = el.getBoundingClientRect();
  }
  return rect.width > 0 || rect.height > 0 ? rect : null;
};

// ── What a click picks ───────────────────────────


interface Picked {
  path: string | null;
  kind: EditKind | 'section';
  section: string | null;
  sectionType: string | null;
}

/** The field or section under a DOM node, by its annotations. */
export const pickTarget = (node: EventTarget | null): Picked | null => {
  const el = node instanceof Element ? node : null;
  if (!el) return null;
  const field = el.closest<HTMLElement>('[data-lt-edit]');
  const section = el.closest<HTMLElement>('[data-lt-section]');
  const sectionId = section?.dataset.ltSection ?? null;
  const sectionType = section?.dataset.ltSectionType ?? null;
  if (field?.dataset.ltEdit) {
    return { path: field.dataset.ltEdit, kind: (field.dataset.ltKind as EditKind) || 'text', section: sectionId, sectionType };
  }
  return sectionId ? { path: null, kind: 'section', section: sectionId, sectionType } : null;
};

/**
 * The field under a point, looking through what is drawn on top of it — a
 * gallery caption's gradient, a hero photo's frame — down to the first
 * annotated element of the same section; that section when nothing there is a field. jsdom has
 * no `elementsFromPoint`, so there it reads the event target alone.
 */
export const pickAtPoint = (x: number, y: number, target: EventTarget | null): Picked | null => {
  const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
  // LT-289: only through what belongs to the section on top — the open menu's
  // dark-mode switch is the navbar's, not the hero headline's drawn beneath it.
  const top = stack[0]?.closest('[data-lt-section]') ?? null;
  for (const el of stack) {
    if (top && el.closest('[data-lt-section]') !== top) break;
    const field = el.closest<HTMLElement>('[data-lt-edit]');
    if (field) return pickTarget(field);
  }
  return pickTarget(stack[0] ?? target);
};

/** The message a click on `picked` sends to the editor. */
export const selectMessage = (picked: Picked | null): SiteToEditor => {
  if (!picked) return { type: 'LT_DESELECT' };
  if (picked.kind === 'section' || !picked.path) {
    const el = elementForSection(document, picked.section as string);
    const fields: { path: string; kind: EditKind }[] = [];
    const seen = new Set<string>();
    el?.querySelectorAll<HTMLElement>('[data-lt-edit]').forEach((node) => {
      const path = node.dataset.ltEdit;
      if (!path || seen.has(path)) return;
      seen.add(path);
      fields.push({ path, kind: (node.dataset.ltKind as EditKind) || 'text' });
    });
    return { type: 'LT_SELECT', kind: 'section', path: null, section: picked.section as string, sectionType: picked.sectionType, count: 1, fields };
  }
  return {
    type: 'LT_SELECT',
    kind: picked.kind,
    path: picked.path,
    section: picked.section,
    sectionType: picked.sectionType,
    count: elementsForPath(document, picked.path).length,
  };
};
