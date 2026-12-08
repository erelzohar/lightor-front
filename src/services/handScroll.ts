/**
 * LT-513 / LT-764: a framed site tells the page around it that a hand is
 * scrolling it.
 *
 * LT-513 needed only the first hand scroll (to end the signup's scroll hint).
 * LT-764 (Erel 2026-12-08): on a phone the signup shows the site full screen
 * with its buttons floating over it, hidden while the visitor scrolls and back
 * two seconds after the scrolling stops. The frame is another origin, so the
 * signup cannot watch the scrolling itself: the site keeps reporting it,
 * throttled, for as long as it goes on.
 *
 * Hands only. A finger moving, a wheel or a scroll key starts a short window;
 * `scroll` events inside it are the same hand's scrolling, including the
 * glide after the finger lifts on an iPhone. A tap or a click closes the
 * window, so the site's own smooth scroll to a section after a menu tap never
 * counts. A page that scrolls with no hand behind it says nothing.
 */

/** How long after the last hand event a `scroll` still belongs to that hand (an iPhone's glide). */
export const HAND_WINDOW_MS = 3000;
/** At most one report per this long while the scrolling goes on. */
export const REPORT_EVERY_MS = 150;

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar']);

const typingIn = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
};

/**
 * Listens on `win` and calls `report` while a hand scrolls it. Returns the
 * clean-up. A page that is not framed gets no listeners at all.
 */
export function reportHandScrolling(win: Window, report: () => void, now: () => number = () => Date.now()): () => void {
  if (win.self === win.top) return () => {};
  let lastHand = -Infinity;
  let lastReport = -Infinity;

  const tell = () => {
    const t = now();
    if (t - lastReport < REPORT_EVERY_MS) return;
    lastReport = t;
    report();
  };
  const hand = () => {
    lastHand = now();
    tell();
  };
  const onKey = (event: KeyboardEvent) => {
    if (!SCROLL_KEYS.has(event.key) || typingIn(event.target)) return;
    hand();
  };
  const onScroll = () => {
    if (now() - lastHand <= HAND_WINDOW_MS) tell();
  };
  // A tap is not a scroll, and it stops a glide: what scrolls after it is the site's own doing.
  const endHand = () => { lastHand = -Infinity; };

  const passive = { passive: true } as const;
  win.addEventListener('touchmove', hand, passive);
  win.addEventListener('wheel', hand, passive);
  win.addEventListener('keydown', onKey, passive);
  win.addEventListener('scroll', onScroll, passive);
  win.addEventListener('click', endHand, { passive: true, capture: true });
  return () => {
    win.removeEventListener('touchmove', hand);
    win.removeEventListener('wheel', hand);
    win.removeEventListener('keydown', onKey);
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('click', endHand, { capture: true });
  };
}
