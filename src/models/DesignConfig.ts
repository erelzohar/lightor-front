export type BorderRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
export type CardStyle = 'flat' | 'elevated' | 'glass' | 'bordered';
// LT-605: 'splash' (festive's own, Erel's 3D button): a raised button whose letters roll
// over and whose lines splash out when it is pointed at.
// LT-758 (round 3, Erel's picks from Magic UI): 'arrow' (a pill with a dot in the site's colour
// that fills it when pointed at, the words coming back with an arrow; filled on a phone), and two
// that move by themselves, paid: 'shimmer' (a light running round the edge) and 'pulse' (soft
// rings swelling out of it).
export type ButtonStyle = 'solid' | 'gradient' | 'outline' | 'ghost' | 'splash' | 'arrow' | 'shimmer' | 'pulse';
export type FontFamily =
  | 'inter' | 'raleway' | 'playfair' | 'montserrat' | 'poppins'
  // LT-093 vibe families. Each has a Hebrew-capable RTL counterpart in
  // useTheme; bellefair/secularone/varela cover Hebrew natively.
  | 'anton' | 'archivo' | 'cormorant' | 'bellefair' | 'secularone'
  | 'varela' | 'sora'
  // LT-755: retired, kept only so stored sites still parse; useTheme draws a sans for it.
  | 'spacemono';
export type AnimLevel = 'none' | 'minimal' | 'full';
// LT-137: 'minimal' (logo + book button), 'centered' (logo over a links row), 'pill' (floating compact pill), 'split' (links · logo · book).
export type NavbarStyle = 'floating' | 'solid' | 'transparent' | 'minimal' | 'centered' | 'pill' | 'split';
// 'text-first' (LT-093): centered copy block with a large image below it —
// the editorial-stack composition from the vibe mockups.
// 'poster-split' (LT-109): the Barber-artboard hero — poster headline column
// beside a tall image block; the vibe-template composition, not a variant.
// 'poster-statement' (LT-113): the Ink-artboard hero — text-only stacked
// poster with an outline-stroke second line, no image. 'fullbleed' (LT-113):
// the Lens-artboard hero — edge-to-edge image with the title overlaid.
// LT-531, each one style's own: 'parallax' (earthy, a layered scroll over the photo),
// 'expand' (atelier, the photo opens to the whole screen as the page scrolls),
// 'aero' (crisp, half photo, half tight type), 'collage' (serene, three framed pictures).
// LT-591: 'slant' (electric's own): the words beside a photo that opens on a slant.
// LT-605: 'mesh' (festive's own, paid): the words over a live field of the site's colours.
// LT-667: 'fan' (gallery's own): centred words over three of the site's pictures fanned like cards.
// LT-744: 'pendulum' (paid): a charm on a cord swings and wipes the hero between the page's colours and their inverse.
// LT-758: 'floating' (paid): the site's own pictures float at three depths round the centred words.
export type HeroLayout = 'image-right' | 'centered' | 'split' | 'text-first' | 'poster-split' | 'poster-statement' | 'fullbleed' | 'parallax' | 'expand' | 'aero' | 'collage' | 'slant' | 'mesh' | 'fan' | 'pendulum' | 'floating';
export type SectionDivider = 'none' | 'wave' | 'diagonal' | 'curve' | 'scallop' | 'zigzag';
export type Density = 'compact' | 'comfortable' | 'spacious';
// 'poster' (LT-108): the vibe-canvas hero manner — enormous condensed
// display type; only sane with condensed heading faces (anton).
export type TypeScale = 'modest' | 'balanced' | 'dramatic' | 'poster';
export type HeadingAccent = 'bar' | 'rule' | 'dot' | 'none';
// 'framed' was retired in LT-080/081 (its offset border read as a stray
// line); stored configs may still carry the string — fromJSON passes it
// through untyped and Hero renders it as 'rounded'.
export type ImageTreatment = 'rounded' | 'circle' | 'arch' | 'blob';
// Per-section skeletons (LT-051). The first value of each is the pre-LT-051
// layout, and DEFAULT_TOKENS picks it, so unpresetted sites don't move.
// 'manifesto' (LT-109): big display pull-quote beside the paragraphs — the
// artboard's statement composition.
// LT-126 structural layouts: 'wall' (typographic feature wall), 'timeline' (numbered rail), 'sticky' (pinned intro beside stacked rows).
// LT-583: 'orbs' (atelier's own highlights): each one under a round medallion with a ring.
// LT-588: 'stack' (electric's own, paid): a list of the highlights, each showing its picture through a shaped mask.
// LT-744: 'deal' (paid): the highlights dealt like cards into a grid as the page scrolls.
// LT-758 (round 4, Erel's picks, all free): 'flip' (cards that turn over to their words), 'tilt' (tiles that
// turn toward a mouse), 'fan' (their pictures popping in as a fanned stack, the chosen one's words beside it).
export type AboutLayout = 'cards' | 'split' | 'band' | 'manifesto' | 'wall' | 'timeline' | 'sticky' | 'bento' | 'orbs' | 'stack' | 'deal' | 'flip' | 'tilt' | 'fan';
// LT-126: 'bento' (mosaic of mixed tile sizes), 'scroller' (auto-scrolling cinematic strip), 'spotlight' (one featured tile + thumbs).
// LT-169: 'carousel' is the one-frame-at-a-time slideshow (arrows, dots,
// swipe) — once the legacy `isGrid: false` mode, now a layout like the rest.
// LT-525: three stages, each one style's own: 'clothesline' (earthy, prints pegged
// to a sagging string), 'curve' (gallery, a row round the inside of a cylinder),
// 'cascade' (electric, square photos on a slanted line).
export type PortfolioLayout = 'grid' | 'masonry' | 'filmstrip' | 'polaroid' | 'flash' | 'bento' | 'scroller' | 'spotlight' | 'carousel' | 'clothesline' | 'curve' | 'cascade';
// LT-124: the canvas lower halves — 'poster' (giant phone, ruled columns),
// 'editorial' (plain lines beside the form), 'statement' (inverted block, the
// form in a card under it on every site since LT-769 (Erel 2026-12-10); before,
// only a leads site's had one), 'band' (primary-painted with a card form), 'cards' (form + info
// cards with a map tile). 'split'/'stacked' are the legacy pair.
// LT-540: how a site lays out its products. 'well' calm tiles, 'swap' a second
// picture on hover, 'bento' mixed sizes, 'list' names beside prices (a menu),
// and three that move: 'belt' a conveyor, 'hanger' a clothes rail, 'coverflow'.
// LT-583: 'orbit' (serene's own), a round plate that swings round a wide orbit.
// LT-588: 'drops' (industrial's own), a card of products side by side, moved with arrows.
// LT-605: 'wall' (gallery's own, Erel's product shelf): the products standing on floating shelves.
export type ProductsLayout = 'well' | 'swap' | 'bento' | 'list' | 'belt' | 'hanger' | 'coverflow' | 'orbit' | 'drops' | 'wall';
// LT-545: a product's card where products are tiles: 'plain' the picture with
// the words under it, 'framed' all of it in the site's card, 'overlay' the words
// on the picture, 'button' an inquiry button under it. The products page has a
// still layout of its own, and the product page three: 'side' the pictures
// beside the words, 'hero' one large picture above them, 'gallery' every
// picture with the words kept in view.
// LT-588: 'reveal' (the details slide up over the card) and 'options' (its pictures, colours and sizes);
// the products page by category in 'rows' (a sideways row each), 'shelves' (a card each) or 'shop'
// (filters beside the grid); a product's 'detail' page (a shop's).
export type ProductCardStyle = 'plain' | 'framed' | 'overlay' | 'button' | 'reveal' | 'options';
// LT-605: the products page as a 'wall' of shelves; a product's page 'stand' (gallery's own: the
// product standing on a white ledge beside its words) and 'stage' (electric's own, paid: the product
// floating between its words and its options, its colour washing the stage).
export type ProductsPageLayout = 'well' | 'swap' | 'bento' | 'list' | 'rows' | 'shelves' | 'shop' | 'wall';
export type ProductPageLayout = 'side' | 'hero' | 'gallery' | 'detail' | 'stand' | 'stage';
// LT-610 (Erel's blog pastes): the blog's page as a 'grid' of cards in a soft light, cards 'tagged'
// with the post's topic in the corner, or 'glass' cards; a post's page 'classic' (its picture above a
// column of text) or 'wide' (the picture wide behind the title); the home page's section (a block's
// variant) as the 'latest' few, wide 'article' cards, or a 'carousel'.
export type BlogLayout = 'grid' | 'tagged' | 'glass';
export type PostLayout = 'classic' | 'wide';
export type BlogSectionLayout = 'latest' | 'article' | 'carousel';
// LT-591: 'bubbles' (festive's own, paid): the form in a card over a picture with floating bubbles.
export type ContactLayout = 'split' | 'stacked' | 'poster' | 'editorial' | 'statement' | 'band' | 'cards' | 'bubbles';
// LT-124: 'line' (one light ruled row) and 'ticker' (repeating strip) from the canvas.
// LT-744: 'curtain' (paid): the page slides up off a footer waiting under it, the business's name huge behind its actions.
export type FooterLayout = 'columns' | 'minimal' | 'line' | 'ticker' | 'curtain';
// LT-093 axes. First value = the pre-LT-093 rendering, picked by
// DEFAULT_TOKENS and by every pre-existing preset, so live sites don't move.
// LT-126: 'marquee' (auto-scrolling row) and 'spotlight' (one rotating quote).
// LT-535: 'editorial' (heritage): one voice beside a large thin number, ruled lines to turn it.
export type TestimonialsLayout = 'cards' | 'quote' | 'bubbles' | 'marquee' | 'spotlight' | 'editorial';
export type FaqStyle = 'cards' | 'lines' | 'numbered' | 'pills' | 'split';
// A site's out-of-the-box theme. The visitor's own choice (localStorage)
// always wins; this only decides what a first-time visitor sees.
export type DefaultTheme = 'light' | 'dark';
// LT-107 vibe signatures (from the LT-092 canvas): a hero decoration —
// repeating text strips (ticker/marquee), a rotated stamp badge, confetti
// dots, or a line-drawn sun. 'none' = pre-LT-107 rendering.
// LT-531: two backdrops for the fold: 'sonar' (underground, a dot field that answers a
// tap with rings) and 'metal' (industrial, liquid metal ribbons in the site's colour).
// LT-758: 'paths' (paid: thin lines flowing behind the words) and four still patterns,
// free: 'dots', 'grid', 'glow' (a soft light in the site's colour) and 'diagonal' (fine lines).
export type Decor = 'none' | 'ticker' | 'marquee' | 'stamp' | 'confetti' | 'sun' | 'monogram' | 'sonar' | 'metal' | 'paths' | 'dots' | 'grid' | 'glow' | 'diagonal';
// LT-758 (round 2, Erel's picks): how the hero's main title moves. 'none' = the title as it
// always was (every preset and the default keep it); 'rotate' (paid) = a line under the title
// shows the site's own services (else products, else highlights) one at a time; 'highlight' =
// a hand-drawn marker under the title's last word, drawn once; 'wordfade' = the title enters
// once, word by word. heroes/headline.ts says which heroes draw which.
export type HeadlineMotion = 'none' | 'rotate' | 'highlight' | 'wordfade';
// How About features are marked: icon tiles (legacy), big two-digit numbers
// (industrial ledger feel), or roman numerals (heritage).
export type FeatureStyle = 'icons' | 'numbered' | 'roman';
// LT-109: the numbered dotted-leader price ledger built from the business's
// real services (the canvas 'המחירון' section). 'none' = section absent.
export type ServicesLayout = 'none' | 'ledger';
// LT-115 — the page-rhythm axes. Every section used to open with the same
// centered title + accent, seven times per page; THAT repetition is what made
// different vibes read as one product. 'label' = the canvas numbered tracked
// label with a rule to the edge; 'side' = start-aligned title.
export type SectionHeader = 'centered' | 'label' | 'side';
// The canvas full-bleed primary CTA band above the schedule. 'none' = absent.
export type BookingBand = 'none' | 'band';
// LT-124: the booking widget's chrome — legacy shadow card, ruled 'flat', or
// a tinted 'inset' panel.
export type ScheduleStyle = 'card' | 'flat' | 'inset' | 'split';
// LT-126 page-level rhythm: how sections enter, whether some sections get a
// painted backdrop, and how wide the page column runs.
export type RevealStyle = 'rise' | 'fade' | 'slide' | 'zoom';
export type Backdrop = 'none' | 'tinted' | 'photo' | 'pattern';
export type SectionWidth = 'contained' | 'narrow' | 'wide';

export type StylePreset =
  | 'luxe'
  | 'editorial'
  | 'boldStartup'
  | 'corporate'
  | 'playful'
  | 'minimal'
  | 'warmOrganic'
  | 'brutalist'
  | 'boutique'
  | 'bistro'
  // LT-093 vibe presets — one per direction from the LT-092 canvas.
  | 'industrial'
  | 'atelier'
  | 'serene'
  | 'electric'
  | 'underground'
  | 'festive'
  | 'crisp'
  | 'gallery'
  | 'heritage'
  | 'earthy';

// The concrete set of tokens that actually drives rendering.
export interface DesignTokens {
  borderRadius: BorderRadius;
  cardStyle: CardStyle;
  buttonStyle: ButtonStyle;
  headingFont: FontFamily;
  bodyFont: FontFamily;
  animLevel: AnimLevel;
  navbarStyle: NavbarStyle;
  heroLayout: HeroLayout;
  sectionDivider: SectionDivider;
  density: Density;
  typeScale: TypeScale;
  headingAccent: HeadingAccent;
  imageTreatment: ImageTreatment;
  aboutLayout: AboutLayout;
  portfolioLayout: PortfolioLayout;
  contactLayout: ContactLayout;
  footerLayout: FooterLayout;
  testimonialsLayout: TestimonialsLayout;
  faqStyle: FaqStyle;
  defaultTheme: DefaultTheme;
  decor: Decor;
  featureStyle: FeatureStyle;
  servicesLayout: ServicesLayout;
  sectionHeader: SectionHeader;
  bookingBand: BookingBand;
  scheduleStyle: ScheduleStyle;
  revealStyle: RevealStyle;
  backdrop: Backdrop;
  sectionWidth: SectionWidth;
  /** LT-758: how the hero's title moves; 'none' in every preset and the default. */
  headlineMotion: HeadlineMotion;
}

// Neutral fallback used when no preset and no explicit tokens are provided.
const DEFAULT_TOKENS: DesignTokens = {
  borderRadius: 'lg',
  cardStyle: 'elevated',
  buttonStyle: 'gradient',
  headingFont: 'raleway',
  bodyFont: 'inter',
  animLevel: 'full',
  navbarStyle: 'floating',
  heroLayout: 'image-right',
  sectionDivider: 'none',
  density: 'comfortable',
  typeScale: 'balanced',
  headingAccent: 'bar',
  imageTreatment: 'rounded',
  aboutLayout: 'cards',
  portfolioLayout: 'grid',
  contactLayout: 'split',
  footerLayout: 'columns',
  testimonialsLayout: 'cards',
  faqStyle: 'cards',
  defaultTheme: 'light',
  decor: 'none',
  featureStyle: 'icons',
  servicesLayout: 'none',
  sectionHeader: 'centered',
  bookingBand: 'none',
  scheduleStyle: 'card',
  revealStyle: 'rise',
  backdrop: 'none',
  sectionWidth: 'contained',
  headlineMotion: 'none',
};

// Opinionated, deliberately divergent bundles. Picking one of these gives a
// coherent identity AND guarantees two sites look genuinely different — the
// presets are engineered to differ across every axis, not just color.
// The original ten keep their exact pre-LT-093 values (the three new axes
// hold the old behavior); the ten vibe presets below them are additive.
export const STYLE_PRESETS: Record<StylePreset, DesignTokens> = {
  luxe: {
    borderRadius: 'none', cardStyle: 'bordered', buttonStyle: 'outline',
    headingFont: 'playfair', bodyFont: 'raleway', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'centered', sectionDivider: 'curve',
    density: 'spacious', typeScale: 'dramatic',
    headingAccent: 'rule', imageTreatment: 'arch',
    aboutLayout: 'band', portfolioLayout: 'carousel', contactLayout: 'stacked', footerLayout: 'minimal',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  editorial: {
    borderRadius: 'none', cardStyle: 'flat', buttonStyle: 'ghost',
    headingFont: 'playfair', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'split', sectionDivider: 'none',
    density: 'spacious', typeScale: 'dramatic',
    headingAccent: 'rule', imageTreatment: 'rounded',
    aboutLayout: 'split', portfolioLayout: 'masonry', contactLayout: 'split', footerLayout: 'minimal',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  boldStartup: {
    borderRadius: 'lg', cardStyle: 'glass', buttonStyle: 'gradient',
    headingFont: 'montserrat', bodyFont: 'inter', animLevel: 'full',
    navbarStyle: 'floating', heroLayout: 'split', sectionDivider: 'diagonal',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'cards', portfolioLayout: 'grid', contactLayout: 'split', footerLayout: 'columns',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  corporate: {
    borderRadius: 'sm', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'inter', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'image-right', sectionDivider: 'none',
    density: 'compact', typeScale: 'modest',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'split', portfolioLayout: 'grid', contactLayout: 'split', footerLayout: 'columns',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  playful: {
    borderRadius: 'full', cardStyle: 'elevated', buttonStyle: 'gradient',
    headingFont: 'poppins', bodyFont: 'poppins', animLevel: 'full',
    navbarStyle: 'floating', heroLayout: 'centered', sectionDivider: 'wave',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'blob',
    aboutLayout: 'cards', portfolioLayout: 'grid', contactLayout: 'stacked', footerLayout: 'columns',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  minimal: {
    borderRadius: 'none', cardStyle: 'flat', buttonStyle: 'outline',
    headingFont: 'inter', bodyFont: 'inter', animLevel: 'none',
    navbarStyle: 'floating', heroLayout: 'image-right', sectionDivider: 'none',
    density: 'spacious', typeScale: 'balanced',
    headingAccent: 'none', imageTreatment: 'rounded',
    aboutLayout: 'band', portfolioLayout: 'masonry', contactLayout: 'stacked', footerLayout: 'minimal',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  warmOrganic: {
    borderRadius: 'xl', cardStyle: 'elevated', buttonStyle: 'solid',
    headingFont: 'raleway', bodyFont: 'poppins', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'image-right', sectionDivider: 'curve',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'blob',
    aboutLayout: 'cards', portfolioLayout: 'grid', contactLayout: 'split', footerLayout: 'columns',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  brutalist: {
    borderRadius: 'none', cardStyle: 'flat', buttonStyle: 'solid',
    headingFont: 'montserrat', bodyFont: 'inter', animLevel: 'none',
    navbarStyle: 'solid', heroLayout: 'split', sectionDivider: 'none',
    density: 'compact', typeScale: 'dramatic',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'band', portfolioLayout: 'filmstrip', contactLayout: 'split', footerLayout: 'minimal',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  boutique: {
    borderRadius: 'full', cardStyle: 'glass', buttonStyle: 'outline',
    headingFont: 'raleway', bodyFont: 'poppins', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'centered', sectionDivider: 'curve',
    density: 'spacious', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'circle',
    aboutLayout: 'split', portfolioLayout: 'filmstrip', contactLayout: 'stacked', footerLayout: 'minimal',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },
  bistro: {
    borderRadius: 'sm', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'playfair', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'image-right', sectionDivider: 'none',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'rule', imageTreatment: 'arch',
    aboutLayout: 'split', portfolioLayout: 'grid', contactLayout: 'stacked', footerLayout: 'columns',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'none', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'contained', headlineMotion: 'none',
  },

  // ── LT-093 vibe presets (from the LT-092 direction canvas) ──────────────

  // Barbershop / dark industrial: condensed display type, ledger rhythm.
  industrial: {
    borderRadius: 'none', cardStyle: 'flat', buttonStyle: 'solid',
    headingFont: 'anton', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'poster-split', sectionDivider: 'none',
    density: 'compact', typeScale: 'poster',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'manifesto', portfolioLayout: 'filmstrip', contactLayout: 'poster', footerLayout: 'ticker',
    testimonialsLayout: 'quote', faqStyle: 'numbered', defaultTheme: 'dark',
    decor: 'ticker', featureStyle: 'numbered', servicesLayout: 'ledger', sectionHeader: 'label', bookingBand: 'band', scheduleStyle: 'flat', revealStyle: 'slide', backdrop: 'photo', sectionWidth: 'wide', headlineMotion: 'none',
  },
  // Beauty boutique / luxe editorial: centered serif over an arch image.
  atelier: {
    borderRadius: 'none', cardStyle: 'bordered', buttonStyle: 'outline',
    headingFont: 'playfair', bodyFont: 'raleway', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'text-first', sectionDivider: 'none',
    density: 'spacious', typeScale: 'dramatic',
    headingAccent: 'rule', imageTreatment: 'arch',
    aboutLayout: 'split', portfolioLayout: 'masonry', contactLayout: 'editorial', footerLayout: 'line',
    testimonialsLayout: 'quote', faqStyle: 'lines', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'side', bookingBand: 'band', scheduleStyle: 'inset', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'narrow', headlineMotion: 'none',
  },
  // Therapist / calm organic: soft shapes, generous air.
  serene: {
    borderRadius: 'xl', cardStyle: 'elevated', buttonStyle: 'solid',
    headingFont: 'cormorant', bodyFont: 'raleway', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'image-right', sectionDivider: 'curve',
    density: 'spacious', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'blob',
    aboutLayout: 'band', portfolioLayout: 'grid', contactLayout: 'stacked', footerLayout: 'line',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'band', scheduleStyle: 'inset', revealStyle: 'fade', backdrop: 'tinted', sectionWidth: 'narrow', headlineMotion: 'none',
  },
  // Fitness / volt energy: heavy grotesk, hard edges, dark ground.
  electric: {
    borderRadius: 'sm', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'archivo', bodyFont: 'inter', animLevel: 'full',
    navbarStyle: 'solid', heroLayout: 'poster-split', sectionDivider: 'diagonal',
    density: 'compact', typeScale: 'poster',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'cards', portfolioLayout: 'grid', contactLayout: 'poster', footerLayout: 'ticker',
    testimonialsLayout: 'cards', faqStyle: 'lines', defaultTheme: 'dark',
    decor: 'marquee', featureStyle: 'numbered', servicesLayout: 'none', sectionHeader: 'label', bookingBand: 'band', scheduleStyle: 'flat', revealStyle: 'zoom', backdrop: 'tinted', sectionWidth: 'wide', headlineMotion: 'none',
  },
  // Tattoo / punk: condensed caps over a plain sans body (LT-755: no mono).
  underground: {
    borderRadius: 'none', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'anton', bodyFont: 'inter', animLevel: 'none',
    navbarStyle: 'solid', heroLayout: 'poster-statement', sectionDivider: 'zigzag',
    density: 'compact', typeScale: 'poster',
    headingAccent: 'none', imageTreatment: 'rounded',
    aboutLayout: 'manifesto', portfolioLayout: 'flash', contactLayout: 'poster', footerLayout: 'line',
    testimonialsLayout: 'cards', faqStyle: 'lines', defaultTheme: 'dark',
    decor: 'stamp', featureStyle: 'numbered', servicesLayout: 'none', sectionHeader: 'label', bookingBand: 'band', scheduleStyle: 'flat', revealStyle: 'fade', backdrop: 'pattern', sectionWidth: 'contained', headlineMotion: 'none',
  },
  // Kids / playful: round everything, scalloped edges, speech bubbles.
  festive: {
    borderRadius: 'full', cardStyle: 'elevated', buttonStyle: 'solid',
    headingFont: 'secularone', bodyFont: 'varela', animLevel: 'full',
    navbarStyle: 'floating', heroLayout: 'centered', sectionDivider: 'scallop',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'circle',
    aboutLayout: 'cards', portfolioLayout: 'polaroid', contactLayout: 'band', footerLayout: 'line',
    testimonialsLayout: 'bubbles', faqStyle: 'pills', defaultTheme: 'light',
    decor: 'confetti', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'band', scheduleStyle: 'card', revealStyle: 'zoom', backdrop: 'pattern', sectionWidth: 'contained', headlineMotion: 'none',
  },
  // Clinic / clean trust: structured grid, modest type, tidy cards.
  crisp: {
    borderRadius: 'md', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'sora', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'image-right', sectionDivider: 'none',
    density: 'comfortable', typeScale: 'modest',
    headingAccent: 'bar', imageTreatment: 'rounded',
    aboutLayout: 'cards', portfolioLayout: 'grid', contactLayout: 'cards', footerLayout: 'line',
    testimonialsLayout: 'cards', faqStyle: 'cards', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'centered', bookingBand: 'band', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'tinted', sectionWidth: 'contained', headlineMotion: 'none',
  },
  // Photographer / image-first: near-invisible chrome, work up front.
  gallery: {
    borderRadius: 'none', cardStyle: 'flat', buttonStyle: 'ghost',
    headingFont: 'archivo', bodyFont: 'archivo', animLevel: 'none',
    navbarStyle: 'floating', heroLayout: 'fullbleed', sectionDivider: 'none',
    density: 'spacious', typeScale: 'dramatic',
    headingAccent: 'none', imageTreatment: 'rounded',
    aboutLayout: 'band', portfolioLayout: 'masonry', contactLayout: 'statement', footerLayout: 'line',
    testimonialsLayout: 'quote', faqStyle: 'lines', defaultTheme: 'light',
    decor: 'none', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'side', bookingBand: 'band', scheduleStyle: 'flat', revealStyle: 'fade', backdrop: 'photo', sectionWidth: 'wide', headlineMotion: 'none',
  },
  // Law / classical: serif authority, ruled lines, no ornament.
  heritage: {
    borderRadius: 'none', cardStyle: 'bordered', buttonStyle: 'solid',
    headingFont: 'cormorant', bodyFont: 'inter', animLevel: 'minimal',
    navbarStyle: 'solid', heroLayout: 'centered', sectionDivider: 'none',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'rule', imageTreatment: 'rounded',
    aboutLayout: 'split', portfolioLayout: 'grid', contactLayout: 'editorial', footerLayout: 'line',
    testimonialsLayout: 'quote', faqStyle: 'numbered', defaultTheme: 'light',
    decor: 'monogram', featureStyle: 'roman', servicesLayout: 'ledger', sectionHeader: 'side', bookingBand: 'band', scheduleStyle: 'card', revealStyle: 'rise', backdrop: 'none', sectionWidth: 'narrow', headlineMotion: 'none',
  },
  // Yoga / boho earthy: arches, waves, warm serif.
  earthy: {
    borderRadius: 'xl', cardStyle: 'elevated', buttonStyle: 'solid',
    headingFont: 'bellefair', bodyFont: 'raleway', animLevel: 'minimal',
    navbarStyle: 'floating', heroLayout: 'text-first', sectionDivider: 'wave',
    density: 'comfortable', typeScale: 'balanced',
    headingAccent: 'dot', imageTreatment: 'arch',
    aboutLayout: 'split', portfolioLayout: 'grid', contactLayout: 'editorial', footerLayout: 'line',
    testimonialsLayout: 'quote', faqStyle: 'lines', defaultTheme: 'light',
    decor: 'sun', featureStyle: 'icons', servicesLayout: 'none', sectionHeader: 'side', bookingBand: 'band', scheduleStyle: 'inset', revealStyle: 'slide', backdrop: 'tinted', sectionWidth: 'contained', headlineMotion: 'none',
  },
};

export class DesignConfig implements DesignTokens {
  constructor(
    public stylePreset: StylePreset | null,
    public borderRadius: BorderRadius,
    public cardStyle: CardStyle,
    public buttonStyle: ButtonStyle,
    public headingFont: FontFamily,
    public bodyFont: FontFamily,
    public animLevel: AnimLevel,
    public navbarStyle: NavbarStyle,
    public heroLayout: HeroLayout,
    public sectionDivider: SectionDivider,
    public density: Density,
    public typeScale: TypeScale,
    public headingAccent: HeadingAccent,
    public imageTreatment: ImageTreatment,
    public aboutLayout: AboutLayout,
    public portfolioLayout: PortfolioLayout,
    public contactLayout: ContactLayout,
    public footerLayout: FooterLayout,
    public testimonialsLayout: TestimonialsLayout,
    public faqStyle: FaqStyle,
    public defaultTheme: DefaultTheme,
    public decor: Decor,
    public featureStyle: FeatureStyle,
    public servicesLayout: ServicesLayout,
    public sectionHeader: SectionHeader,
    public bookingBand: BookingBand,
    public scheduleStyle: ScheduleStyle,
    public revealStyle: RevealStyle,
    public backdrop: Backdrop,
    public sectionWidth: SectionWidth,
    /** LT-758: how the hero's title moves ('none' unless the design names one). */
    public headlineMotion: HeadlineMotion,
    /** LT-540: optional on purpose: a preset that predates products has none. */
    public productsLayout?: ProductsLayout,
    /** LT-545: optional too: without them a site looks as it did. */
    public productCard?: ProductCardStyle,
    public productsPageLayout?: ProductsPageLayout,
    public productPageLayout?: ProductPageLayout,
    /** LT-610: absent = the style's own (services/blogLooks.ts). */
    public blogLayout?: BlogLayout,
    public postLayout?: PostLayout,
  ) {}

  // Resolution order for every token: explicit value → preset value → default.
  // This lets the backend store just `{ stylePreset: 'luxe' }` and have the
  // whole identity expand here, while still allowing per-field overrides.
  static fromJSON(json: any): DesignConfig {
    const preset: StylePreset | null =
      json?.stylePreset && json.stylePreset in STYLE_PRESETS ? json.stylePreset : null;
    const base = preset ? STYLE_PRESETS[preset] : DEFAULT_TOKENS;

    // Legacy single-font field falls back to both heading and body.
    const legacyFont: FontFamily | undefined = json?.fontFamily;

    return new DesignConfig(
      preset,
      json?.borderRadius ?? base.borderRadius,
      json?.cardStyle ?? base.cardStyle,
      json?.buttonStyle ?? base.buttonStyle,
      json?.headingFont ?? legacyFont ?? base.headingFont,
      json?.bodyFont ?? legacyFont ?? base.bodyFont,
      json?.animLevel ?? base.animLevel,
      json?.navbarStyle ?? base.navbarStyle,
      json?.heroLayout ?? base.heroLayout,
      json?.sectionDivider ?? base.sectionDivider,
      json?.density ?? base.density,
      json?.typeScale ?? base.typeScale,
      json?.headingAccent ?? base.headingAccent,
      json?.imageTreatment ?? base.imageTreatment,
      json?.aboutLayout ?? base.aboutLayout,
      json?.portfolioLayout ?? base.portfolioLayout,
      json?.contactLayout ?? base.contactLayout,
      json?.footerLayout ?? base.footerLayout,
      json?.testimonialsLayout ?? base.testimonialsLayout,
      json?.faqStyle ?? base.faqStyle,
      json?.defaultTheme ?? base.defaultTheme,
      json?.decor ?? base.decor,
      json?.featureStyle ?? base.featureStyle,
      json?.servicesLayout ?? base.servicesLayout,
      json?.sectionHeader ?? base.sectionHeader,
      json?.bookingBand ?? base.bookingBand,
      json?.scheduleStyle ?? base.scheduleStyle,
      json?.revealStyle ?? base.revealStyle,
      json?.backdrop ?? base.backdrop,
      json?.sectionWidth ?? base.sectionWidth,
      json?.headlineMotion ?? base.headlineMotion,
      json?.productsLayout,
      json?.productCard,
      json?.productsPageLayout,
      json?.productPageLayout,
      json?.blogLayout,
      json?.postLayout,
    );
  }
}
