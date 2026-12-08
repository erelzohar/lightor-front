import { withBlogBlock } from './blogLooks';
import { takesBookings, type Conversion } from './siteMode';

/**
 * LT-763: which sections are really on the home page right now. A button or a
 * menu link only ever points at one of these: the owner may remove the contact
 * section, and a products section with nothing to show is not drawn. One
 * resolver for every component, never re-derived inline.
 */
export interface PageSections {
  /** The calendar's section is on the home page (a booking site with something to book, the section not removed). */
  schedule: boolean;
  /** The contact section (its form) is on the home page. */
  contact: boolean;
  /** The products section is on the home page (at least one product to show). */
  products: boolean;
}

type BlockLike = { type: string; id: string; mod?: { hidden?: boolean } | null };

/** The little of a site's config this reads; every component's own config type fits it. */
type ConfigLike = {
  conversion?: Conversion;
  appointmentTypes?: ReadonlyArray<{ name?: string | null; durationMS?: string | number | null } | null> | null;
  products?: { total?: number; items?: unknown[] } | null;
  blocks?: BlockLike[] | null;
  components?: {
    about?: unknown;
    portfolio?: { items?: unknown[] } | null;
    faq?: { items?: unknown[] } | null;
    schedule?: unknown;
    contact?: { visible?: boolean } | null;
  } | null;
  blog?: unknown;
};

/**
 * Whether a composed page's block draws anything on the live page: the same
 * conditions ComposedPage (and the section it renders) checks before drawing
 * the blocks a link or a button can point at. A hidden block never does; any
 * other block counts as drawn.
 */
export const blockShows = (b: BlockLike, config: ConfigLike): boolean => {
  if (b.mod?.hidden) return false;
  const c = config.components;
  switch (b.type) {
    case 'intro':
    case 'features':
    case 'visit':
      return !!c?.about;
    // An empty gallery is not drawn (LT-320).
    case 'gallery':
      return !!c?.portfolio && (c.portfolio.items?.length ?? 0) > 0;
    // The products section draws the products the summary holds; none, no section.
    case 'products':
      return (config.products?.items?.length ?? 0) > 0;
    case 'blog':
      return !!config.blog;
    case 'faq':
      return (c?.faq?.items?.length ?? 0) > 0;
    case 'ledger':
    case 'priceCards':
      return (config.appointmentTypes ?? []).some((a) => a?.name);
    case 'schedule':
      return !!c?.schedule && takesBookings(config.conversion, config.appointmentTypes);
    case 'contact':
      return !!c?.contact;
    default:
      return true;
  }
};

/** A composed page's blocks that are drawn live, in page order (the blog's section added as the page adds it). */
export const shownBlocks = <T extends BlockLike>(config: ConfigLike & { blocks?: T[] | null }): T[] =>
  withBlogBlock(config.blocks ?? [], !!config.blog).filter((b) => blockShows(b, config));

/** What the home page holds: a composed page by its blocks, a page from before blocks by its section flags. */
export const sectionsOnPage = (config: ConfigLike): PageSections => {
  if (config.blocks?.length) {
    const shown = shownBlocks(config);
    return {
      schedule: shown.some((b) => b.type === 'schedule'),
      contact: shown.some((b) => b.type === 'contact'),
      products: shown.some((b) => b.type === 'products'),
    };
  }
  return {
    // A page from before blocks draws its calendar whenever there is something to book.
    schedule: !!config.components?.schedule && takesBookings(config.conversion, config.appointmentTypes),
    contact: !!config.components?.contact?.visible,
    // LT-540: a page from before blocks shows its products where the gallery stands.
    products: !!config.products?.total && (config.products.items?.length ?? 0) > 0,
  };
};
