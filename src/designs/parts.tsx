import { createElement, useSyncExternalStore, type ComponentType } from 'react';
import type { WebsiteConfig } from '../models/WebsiteConfig';
import { sitePageOf } from '../services/sitePages';
import { takesBookings } from '../services/siteMode';
import { blogLooksOf, blogSectionLayoutOf, withBlogBlock } from '../services/blogLooks';
import { PATTERN_DECORS } from '../components/Layout/heroes/decors';
import { headlineMotionOf } from '../components/Layout/heroes/headline';

/**
 * LT-603: the designs a site can draw, each in its own file ("part"), so a
 * site downloads only the ones its config uses. Before this every site's main
 * script carried every design (1 MB), and each new design made every site
 * slower; now a new design adds nothing to the sites that do not use it.
 *
 * A NEW DESIGN GOES IN ITS OWN FILE AND IS LISTED HERE, then reached through
 * `part()` (or `optionalPart()`), never imported straight into a section.
 * `partsFor()` names the parts a config draws; the page waits for them before
 * it shows (App), so nothing pops in, and the editor's and the wizard's
 * previews keep the last page on screen until a newly chosen design arrives.
 * A part a config needs that `partsFor()` forgot still works: its section
 * waits for it on its own (a Suspense boundary), it just shows a moment later.
 */
export const PARTS = {
  // The products section, its moving layouts and its pages (LT-540, LT-545, LT-588).
  products: () => import('../components/products/Products'),
  productBelt: () => import('../components/products/ProductBelt'),
  productRail: () => import('../components/products/ProductRail'),
  productCoverflow: () => import('../components/products/ProductCoverflow'),
  productOrbit: () => import('../components/products/ProductOrbit'),
  productShelves: () => import('../components/products/ProductShelves'),
  productFeature: () => import('../components/products/ProductFeature'),
  // LT-605: the wall of shelves, and the product pages it and electric lead to.
  productWall: () => import('../components/products/ProductWall'),
  productStand: () => import('../components/products/ProductStand'),
  productStage: () => import('../components/products/ProductStage'),
  productsPage: () => import('../components/products/ProductsPage'),
  productPage: () => import('../components/products/ProductPage'),
  // LT-610: the blog - its page and each look of its list, a post's page, and
  // the home page's section with its two moving looks (Erel's pastes).
  blogPage: () => import('../components/blog/BlogPage'),
  blogGrid: () => import('../components/blog/BlogGrid'),
  blogTagged: () => import('../components/blog/BlogTagged'),
  blogGlass: () => import('../components/blog/BlogGlass'),
  postPage: () => import('../components/blog/PostPage'),
  blogSection: () => import('../components/blog/BlogSection'),
  blogArticles: () => import('../components/blog/BlogArticles'),
  blogCarousel: () => import('../components/blog/BlogCarousel'),
  // The gallery and its moving layouts (LT-525).
  gallery: () => import('../components/Portfolio'),
  galleryClothesline: () => import('../components/gallery/Clothesline'),
  galleryCurve: () => import('../components/gallery/CurveReel'),
  galleryCascade: () => import('../components/gallery/TiltCascade'),
  // The heroes in their own files (LT-531) and the sonar field behind one.
  heroParallax: () => import('../components/Layout/heroes/ParallaxHero'),
  heroExpand: () => import('../components/Layout/heroes/ExpandHero'),
  heroAero: () => import('../components/Layout/heroes/AeroHero'),
  heroSlant: () => import('../components/Layout/heroes/SlantHero'),
  heroCollage: () => import('../components/Layout/heroes/CollageHero'),
  // LT-667: gallery's three fanned pictures under centred words (Erel's Hero10).
  heroFan: () => import('../components/Layout/heroes/FanHero'),
  heroMesh: () => import('../components/Layout/heroes/MeshHero'),
  // LT-744: the charm on a cord that wipes between two faces (Erel's pendulum hero).
  heroPendulum: () => import('../components/Layout/heroes/PendulumHero'),
  // LT-758: the site's pictures floating round the words (Erel's pick, Fancy's parallax floating).
  heroFloating: () => import('../components/Layout/heroes/FloatingHero'),
  heroSonar: () => import('../components/Layout/heroes/SonarField'),
  // LT-758: the flowing lines behind the words (Kokonut's background paths), and the still patterns (Pattern Craft's).
  heroPaths: () => import('../components/Layout/heroes/HeroPaths'),
  heroPattern: () => import('../components/Layout/heroes/HeroPattern'),
  // LT-758 (round 2): how the hero's title moves (the rotating line, the marker, the words' entrance).
  headlineMotion: () => import('../components/Layout/heroes/HeadlineMotion'),
  // LT-605: festive's raised button with the splash (the hero's main button).
  splashButton: () => import('../components/ui/SplashButton'),
  // LT-758 (round 3): the main button as an arrow that fills in, a light round its edge, rings swelling out.
  heroButtons: () => import('../components/ui/HeroButtons'),
  // Sections only some sites have.
  schedule: () => import('../components/Layout/Schedule/Schedule'),
  ledger: () => import('../components/Layout/ServicesLedger'),
  bookingBand: () => import('../components/Layout/BookingBand'),
  interlude: () => import('../components/Layout/Interlude'),
  featureStack: () => import('../components/Layout/FeatureStack'),
  // LT-744: the highlights dealt like cards as the page scrolls (Erel's card deal).
  featureDeal: () => import('../components/Layout/FeatureDeal'),
  // LT-758 (round 4): the highlights as cards that turn over, tiles that tilt toward a mouse, pictures fanned.
  featureFlip: () => import('../components/Layout/FeatureFlip'),
  featureTilt: () => import('../components/Layout/FeatureTilt'),
  featureFan: () => import('../components/Layout/FeatureFan'),
  editorialQuotes: () => import('../components/Layout/EditorialQuotes'),
  // LT-744: the footer the page slides up off (Erel's cinematic footer).
  footerCurtain: () => import('../components/Layout/FooterCurtain'),
  // The composer's blocks (LT-136).
  ticker: () => import('../components/blocks/TickerBlock'),
  announcement: () => import('../components/blocks/Announcement'),
  manifesto: () => import('../components/blocks/Manifesto'),
  stats: () => import('../components/blocks/Stats'),
  // LT-758 (round 4): the stats' second look, the figures counting up (Erel's number ticker).
  statsCount: () => import('../components/blocks/StatsCount'),
  // LT-765: the stats as colour cards, one with the site's picture (Erel's pick, shadcnui-blocks' stats-06).
  statsCards: () => import('../components/blocks/StatsCards'),
  pullQuote: () => import('../components/blocks/PullQuote'),
  process: () => import('../components/blocks/Process'),
  priceCards: () => import('../components/blocks/PriceCards'),
  hours: () => import('../components/blocks/Hours'),
  photoPair: () => import('../components/blocks/PhotoPair'),
  beforeAfter: () => import('../components/blocks/BeforeAfter'),
  mapStrip: () => import('../components/blocks/MapStrip'),
  logoMark: () => import('../components/blocks/LogoMark'),
  social: () => import('../components/blocks/SocialTiles'),
  // LT-758 (round 6): the "open now" pill beside the business name, the owner's choice (Erel's pick).
  openNow: () => import('../components/Layout/OpenNowPill'),
  // Pages and windows a visitor reaches by a link or a tap.
  manage: () => import('../components/ManageAppointment'),
  contactModal: () => import('../components/ContactModalView'),
  // LT-764: the site editor's layer over the page, drawn only while the editor is on.
  editOverlay: () => import('../components/EditOverlay'),
} as const;

export type PartKey = keyof typeof PARTS;
type ModuleOf<K extends PartKey> = Awaited<ReturnType<(typeof PARTS)[K]>>;

const modules = new Map<PartKey, unknown>();
const pending = new Map<PartKey, Promise<unknown>>();
const listeners = new Set<() => void>();
let version = 0;
let suspended = 0;

const notify = () => {
  version += 1;
  listeners.forEach((fn) => fn());
};

// A part that cannot arrive is almost always a deploy that replaced the
// build's files under a page opened before it (or a broken connection): load
// the page again, once per ten minutes, so it asks for the new names.
const RELOAD_KEY = 'lightor.partReload';
const recoverFromMissingPart = (err: unknown) => {
  console.warn('[lightor] a design part failed to load', err);
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 10 * 60_000) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return; // no storage: no way to tell a loop from a first try
  }
  window.location.reload();
};

/** Starts loading one part (once); resolves when it is ready. */
export const loadPart = (key: PartKey): Promise<unknown> => {
  if (modules.has(key)) return Promise.resolve(modules.get(key));
  let p = pending.get(key);
  if (!p) {
    p = PARTS[key]().then(
      (mod) => {
        modules.set(key, mod);
        pending.delete(key);
        notify();
        return mod;
      },
      (err: unknown) => {
        pending.delete(key);
        recoverFromMissingPart(err);
        throw err;
      },
    );
    pending.set(key, p);
  }
  return p;
};

export const partLoaded = (key: PartKey): boolean => modules.has(key);

/** Loads every part named; never rejects (a failed part shows nothing, see above). */
export const preloadParts = (keys: Iterable<PartKey>): Promise<void> =>
  Promise.all([...new Set(keys)].map((k) => loadPart(k).catch(() => undefined))).then(() => undefined);

/** Every part (tests, so components render at once as before LT-603). */
export const preloadAllParts = (): Promise<void> => preloadParts(Object.keys(PARTS) as PartKey[]);

/** How many times a part made its section wait (a test reads it to prove `partsFor` named all). */
export const partWaits = (): number => suspended;

/** Tests only: forget what is loaded. */
export const resetPartsForTest = (): void => {
  modules.clear();
  pending.clear();
  suspended = 0;
  notify();
};

/**
 * A component from a part, drawn at once when the part is loaded; otherwise
 * its section waits (Suspense) while it arrives.
 */
export function part<K extends PartKey, P extends object>(key: K, pick: (mod: ModuleOf<K>) => ComponentType<P>): ComponentType<P> {
  const Part = (props: P) => {
    const mod = modules.get(key) as ModuleOf<K> | undefined;
    if (mod) return createElement(pick(mod), props);
    suspended += 1;
    throw loadPart(key);
  };
  Part.displayName = `Part(${key})`;
  return Part;
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/**
 * A component from a part that nothing has to wait for (a window opened by a
 * tap): nothing is drawn until it is loaded, and loading starts the first
 * time it is drawn wanted.
 */
export function optionalPart<K extends PartKey, P extends object>(
  key: K,
  pick: (mod: ModuleOf<K>) => ComponentType<P>,
  /** Load only once this holds (a window: when it opens); always by default. */
  wanted: (props: P) => boolean = () => true,
): ComponentType<P> {
  const Part = (props: P) => {
    useSyncExternalStore(subscribe, () => version, () => version);
    const mod = modules.get(key) as ModuleOf<K> | undefined;
    if (!mod) {
      if (wanted(props)) void loadPart(key).catch(() => undefined);
      return null;
    }
    return createElement(pick(mod), props);
  };
  Part.displayName = `OptionalPart(${key})`;
  return Part;
}

// The values a design names, and the part that draws each (the rest are drawn
// by their section's own file).
const HERO_PARTS: Record<string, PartKey> = { parallax: 'heroParallax', expand: 'heroExpand', aero: 'heroAero', slant: 'heroSlant', collage: 'heroCollage', mesh: 'heroMesh', fan: 'heroFan', pendulum: 'heroPendulum', floating: 'heroFloating' };
const GALLERY_PARTS: Record<string, PartKey> = { clothesline: 'galleryClothesline', curve: 'galleryCurve', cascade: 'galleryCascade' };
const PRODUCT_PARTS: Record<string, PartKey> = { belt: 'productBelt', hanger: 'productRail', coverflow: 'productCoverflow', orbit: 'productOrbit', drops: 'productShelves', wall: 'productWall' };
const PAGE_PARTS: Record<string, PartKey> = { rows: 'productShelves', shelves: 'productShelves', wall: 'productWall' };
const PRODUCT_PAGE_PARTS: Record<string, PartKey> = { stand: 'productStand', stage: 'productStage' };
const BLOG_PAGE_PARTS: Record<string, PartKey> = { grid: 'blogGrid', tagged: 'blogTagged', glass: 'blogGlass' };
const BLOG_SECTION_PARTS: Record<string, PartKey> = { article: 'blogArticles', carousel: 'blogCarousel' };
// LT-758 (round 3): the main button's looks drawn by HeroButtons.
const HERO_BUTTONS = new Set(['arrow', 'shimmer', 'pulse']);
// The highlights' looks in their own parts (the rest are About's own).
const FEATURE_PARTS: Record<string, PartKey> = { stack: 'featureStack', deal: 'featureDeal', flip: 'featureFlip', tilt: 'featureTilt', fan: 'featureFan' };
const BLOCK_PARTS: Record<string, PartKey> = {
  ticker: 'ticker', announcement: 'announcement', manifesto: 'manifesto', stats: 'stats', pullQuote: 'pullQuote',
  process: 'process', priceCards: 'priceCards', hours: 'hours', photoPair: 'photoPair', beforeAfter: 'beforeAfter',
  mapStrip: 'mapStrip', logoMark: 'logoMark', social: 'social', ledger: 'ledger', bookingBand: 'bookingBand', interlude: 'interlude',
};

export interface SiteParts {
  /** Drawn by the first page shown: the page waits for these. */
  now: PartKey[];
  /** Likely next (the products' pages, the contact window): loaded after the page shows. */
  soon: PartKey[];
}

/**
 * The parts a config draws on `pathname`. Generous by design: a part named
 * here and not drawn costs a few kilobytes; one drawn and not named shows a
 * moment late.
 */
export const partsFor = (config: WebsiteConfig | null | undefined, pathname = '/'): SiteParts => {
  const now = new Set<PartKey>();
  const soon = new Set<PartKey>(['contactModal']);
  const path = pathname.replace(/\/+$/, '') || '/';
  if (/^\/manage\//.test(path) || /^\/m\//.test(path)) {
    now.add('manage');
    now.add('schedule');
  }
  if (!config) return { now: [...now], soon: [...soon] };

  const design = (config.design ?? {}) as unknown as Record<string, string | undefined>;
  // LT-610: a page with a blog draws its section even when its blocks predate it.
  const blocks = Array.isArray(config.blocks) && config.blocks.length ? withBlogBlock(config.blocks, !!config.blog) : null;
  const shown = (blocks ?? []).filter((b) => !b.mod?.hidden);
  const variantsOf = (type: string, token?: string): Set<string> => {
    const out = new Set<string>();
    if (token) out.add(token);
    for (const b of shown) if (b.type === type && b.variant) out.add(String(b.variant));
    return out;
  };
  const has = (type: string): boolean => (blocks ? shown.some((b) => b.type === type) : true);

  // Heroes, and the backdrop one can carry (the sonar field; LT-758: the flowing lines, the still patterns).
  for (const v of variantsOf('hero', design.heroLayout)) if (HERO_PARTS[v]) now.add(HERO_PARTS[v]);
  if (design.decor === 'sonar') now.add('heroSonar');
  if (design.decor === 'paths') now.add('heroPaths');
  if (design.decor && PATTERN_DECORS.has(design.decor)) now.add('heroPattern');
  // LT-758: the title's motion, whichever hero draws it (one that draws the plain title costs the few kilobytes).
  if (headlineMotionOf(design.headlineMotion) !== 'none') now.add('headlineMotion');
  if (design.buttonStyle === 'splash') now.add('splashButton');
  if (design.buttonStyle && HERO_BUTTONS.has(design.buttonStyle)) now.add('heroButtons');

  // The gallery (a products site has none unless it holds pictures).
  const pictures = (config.components?.portfolio?.items?.length ?? 0) > 0;
  if (config.components?.portfolio && (blocks ? has('gallery') : pictures || !config.products?.total)) {
    now.add('gallery');
    for (const v of variantsOf('gallery', design.portfolioLayout)) if (GALLERY_PARTS[v]) now.add(GALLERY_PARTS[v]);
  }

  // Products: the section, its layout, the single product drawn in full.
  const total = config.products?.total ?? config.products?.items?.length ?? 0;
  if (total > 0 && (blocks ? has('products') : true)) {
    now.add('products');
    if (total === 1) now.add('productFeature');
    for (const v of variantsOf('products', design.productsLayout)) if (PRODUCT_PARTS[v]) now.add(PRODUCT_PARTS[v]);
  }
  // A product's card and the "all products" button lead to these pages
  // whenever the products have pages (LT-539).
  if (config.products?.pages) {
    const page = sitePageOf(path).kind;
    // The shop (LT-588) comes with the products' page itself.
    const pages: PartKey[] = ['productsPage', 'productPage', 'products'];
    // Absent, the products page follows the home section's look (LT-545), as App draws it.
    const homeLook = blocks?.find((b) => b.type === 'products')?.variant;
    const pageLayout = design.productsPageLayout ?? (homeLook ? String(homeLook) : undefined) ?? design.productsLayout;
    if (pageLayout && PAGE_PARTS[pageLayout]) pages.push(PAGE_PARTS[pageLayout]);
    const productPage = design.productPageLayout;
    if (productPage && PRODUCT_PAGE_PARTS[productPage]) pages.push(PRODUCT_PAGE_PARTS[productPage]);
    for (const k of pages) (page === 'products' || page === 'product' ? now : soon).add(k);
  }

  // LT-610: the blog's section on the home page, its page and a post's; a carousel
  // of fewer than three posts is drawn as articles, so both are named.
  if (config.blog) {
    const looks = blogLooksOf(config.design);
    if (blocks ? has('blog') : true) {
      now.add('blogSection');
      const variants: (string | undefined)[] = blocks ? shown.filter((x) => x.type === 'blog').map((x) => x.variant) : [undefined];
      for (const variant of variants) {
        const look = blogSectionLayoutOf(variant, config.design);
        if (BLOG_SECTION_PARTS[look]) now.add(BLOG_SECTION_PARTS[look]);
        if (look === 'carousel') now.add('blogArticles');
      }
    }
    const page = sitePageOf(path).kind;
    const pages: PartKey[] = ['blogPage', BLOG_PAGE_PARTS[looks.page], 'postPage'];
    for (const k of pages) (page === 'blog' || page === 'post' ? now : soon).add(k);
  }

  // Features as a stack of pictures (LT-588), dealt cards (LT-744), cards that turn over, tilting tiles or
  // fanned pictures (LT-758), quotes as an editorial spread.
  for (const v of variantsOf('features', design.aboutLayout)) if (FEATURE_PARTS[v]) now.add(FEATURE_PARTS[v]);
  if (variantsOf('quote', design.testimonialsLayout).has('editorial')) now.add('editorialQuotes');

  // LT-758 (round 6): the "open now" pill, in the bar on every page, when the owner turned it on.
  if (config.components?.navbar?.openNow) now.add('openNow');

  // LT-744: the curtain footer, drawn under every page of the site (its own look, else the design's).
  const footerLook = blocks?.find((b) => b.type === 'footer')?.variant ?? design.footerLayout;
  if (footerLook === 'curtain' && (blocks ? has('footer') : true)) now.add('footerCurtain');

  // The booking flow, on a site that takes bookings.
  if (takesBookings(config.conversion, config.appointmentTypes) && (blocks ? has('schedule') : !!config.components?.schedule)) now.add('schedule');

  if (blocks) {
    // LT-758 (round 4): the stats counting up are their own part, the band the stats' first;
    // LT-765: the colour cards theirs.
    for (const b of shown) {
      if (b.type === 'stats' && b.variant === 'count') now.add('statsCount');
      else if (b.type === 'stats' && b.variant === 'cards') now.add('statsCards');
      else if (BLOCK_PARTS[b.type]) now.add(BLOCK_PARTS[b.type]);
    }
  } else {
    // A legacy page (no blocks) draws these from its design tokens.
    if (design.servicesLayout && design.servicesLayout !== 'none') now.add('ledger');
    if (design.bookingBand && design.bookingBand !== 'none') now.add('bookingBand');
    now.add('interlude');
  }

  for (const k of now) soon.delete(k);
  return { now: [...now], soon: [...soon] };
};
