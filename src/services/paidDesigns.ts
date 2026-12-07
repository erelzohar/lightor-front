/**
 * LT-570 (Erel 2026-11-03/04): designs only the paid plans show - first the
 * ten that really move. On the free plan the server serves `motion: false`
 * and each of them gives way to its section's default design, with nothing
 * said about it: the products' conveyor, clothes rail, coverflow and orbit
 * (LT-583) to the quiet tiles, the clothesline, cascade and curve galleries to the masonry,
 * the parallax and opening heroes to the full image, the sonar and metal
 * backdrops to the hero's own background. LT-744 adds the pendulum hero (to the
 * full image), the dealt highlights (to the tiles) and the curtain footer (to
 * the columns one); LT-758 the floating pictures (to the full image), the
 * flowing lines (to the hero's own background) and the title's rotating line
 * (to the plain title), then the main button's running light and rings (to the
 * solid button) and the notice's shine (to the plain strip). The owner's pick stays stored, so
 * an upgrade brings it straight back. Absent `motion` (the register's preview,
 * older payloads) keeps every design: the wizard builds with all of them.
 */
const PAID: Record<string, { paid: readonly string[]; instead: string }> = {
  // LT-605: the hero over a live field of the site's colours. LT-744: the charm that swings by itself.
  // LT-758: the pictures that float and drift by themselves.
  heroLayout: { paid: ['parallax', 'expand', 'mesh', 'pendulum', 'floating'], instead: 'fullbleed' },
  portfolioLayout: { paid: ['clothesline', 'cascade', 'curve'], instead: 'masonry' },
  productsLayout: { paid: ['belt', 'hanger', 'coverflow', 'orbit'], instead: 'well' },
  // LT-758: the lines that flow by themselves (the still patterns are for everyone).
  decor: { paid: ['sonar', 'metal', 'paths'], instead: 'none' },
  // LT-591: the contact section whose bubbles float by themselves.
  contactLayout: { paid: ['bubbles'], instead: 'split' },
  // LT-605: the product page whose product floats by itself.
  productPageLayout: { paid: ['stage'], instead: 'side' },
  // LT-744: the footer the page slides up off, its glow breathing and its strip rolling by themselves.
  footerLayout: { paid: ['curtain'], instead: 'columns' },
  // LT-758: the line under the title whose items turn by themselves (the marker and the words' entrance play once: free).
  headlineMotion: { paid: ['rotate'], instead: 'none' },
  // LT-758 (round 3): the main button with a light running round its edge, and with rings swelling out of it
  // (the arrow that fills it moves only when pointed at: free).
  buttonStyle: { paid: ['shimmer', 'pulse'], instead: 'solid' },
};

/** The design token a block's own variant stands in for (ComposedPage). */
const BLOCK_TOKEN: Record<string, string> = { hero: 'heroLayout', gallery: 'portfolioLayout', products: 'productsLayout', contact: 'contactLayout', footer: 'footerLayout' };

/**
 * LT-588: paid looks of blocks without a design token (the highlights that
 * switch pictures by themselves), and the look each gives way to.
 */
const BLOCK_PAID: Record<string, { paid: readonly string[]; instead: string }> = {
  // LT-744: the highlights dealt like cards as the page scrolls.
  features: { paid: ['stack', 'deal'], instead: 'tiles' },
  // LT-758 (round 3): the notice whose words a shine sweeps across, by itself (the plain strip is the default).
  announcement: { paid: ['shine'], instead: 'plain' },
};

const freeOf = (token: string, value: unknown): unknown => {
  const rule = PAID[token];
  return rule && typeof value === 'string' && rule.paid.includes(value) ? rule.instead : value;
};

type Served = { design?: unknown; blocks?: unknown };

/** A served config with every paid design in its section's default, for a plan without them. */
export const withoutPaidDesigns = <T extends Served>(json: T): T => {
  const design = json.design && typeof json.design === 'object'
    ? Object.fromEntries(Object.entries(json.design as Record<string, unknown>).map(([key, value]) => [key, freeOf(key, value)]))
    : json.design;
  const blocks = Array.isArray(json.blocks)
    ? json.blocks.map((block) => {
        const type = block && typeof block === 'object' ? String((block as { type?: unknown }).type) : '';
        const token = BLOCK_TOKEN[type];
        if (token) return { ...block, variant: freeOf(token, (block as { variant?: unknown }).variant) };
        const own = BLOCK_PAID[type];
        const variant = (block as { variant?: unknown } | null)?.variant;
        return own && typeof variant === 'string' && own.paid.includes(variant) ? { ...block, variant: own.instead } : block;
      })
    : json.blocks;
  return { ...json, design, blocks };
};
