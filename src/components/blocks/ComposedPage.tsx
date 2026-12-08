import { Fragment, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { WebsiteConfig } from '../../models/WebsiteConfig';
import { takesBookings } from '../../services/siteMode';
import { sectionsOnPage, shownBlocks } from '../../services/pageSections';
import { productPictures, productsHavePage } from '../../models/Product';
import type { Block } from '../../models/Block';
import type { SiteJitter } from '../../services/seed';
import { SPACING_CLASS } from '../../services/artDirection';
import ImagesService from '../../services/ImagesService';
import ErrorBoundary from '../ErrorBoundary';
import GenerateReveal from '../GenerateReveal';
import EditSection from '../EditSection';
import { useEdit } from '../../services/editMode';
import SectionDivider, { type SectionTone } from '../SectionDivider';
import Hero from '../Layout/Hero';
import { headlineItemsOf } from '../Layout/heroes/headline';
import About from '../Layout/About';
import Testimonials from '../Layout/Testimonials';
import Faq from '../Layout/Faq';
import Contact from '../Layout/Contact';
import Footer from '../Layout/Footer';
import type { StatItem } from './Stats';
import type { ProcessStep } from './Process';
import { part } from '../../designs/parts';
import { blogSectionLayoutOf, withBlogBlock } from '../../services/blogLooks';
import { sitePicturesOf } from '../../services/sitePictures';
import type { AboutLayout, PortfolioLayout, ProductsLayout, TestimonialsLayout, FaqStyle, ContactLayout, FooterLayout, HeroLayout } from '../../models/DesignConfig';

interface ComposedPageProps {
  config: WebsiteConfig;
  jitter: SiteJitter;
  isPreview: boolean;
  /** Generation count from the preview bridge; >0 plays the section cascade. */
  generateSeq?: number;
}

/** Block types this renderer can draw today; the rest arrive in phase 3. */
export const SUPPORTED_BLOCKS = new Set<Block['type']>([
  'hero', 'intro', 'features', 'visit', 'gallery', 'products', 'blog', 'quote', 'faq', 'ledger',
  'interlude', 'bookingBand', 'schedule', 'contact', 'footer',
  // LT-136 (phase 3)
  'ticker', 'announcement', 'manifesto', 'stats', 'pullQuote', 'process',
  'priceCards', 'hours', 'photoPair', 'beforeAfter', 'mapStrip', 'logoMark', 'social',
]);

// LT-603: the blocks and sections only some pages draw, each in its own part.
const Portfolio = part('gallery', (m) => m.default);
const Products = part('products', (m) => m.default);
// LT-610: the blog's newest, in the section's look.
const BlogSection = part('blogSection', (m) => m.default);
const ServicesLedger = part('ledger', (m) => m.default);
const Interlude = part('interlude', (m) => m.default);
const BookingBand = part('bookingBand', (m) => m.default);
const Schedule = part('schedule', (m) => m.default);
const TickerBlock = part('ticker', (m) => m.default);
const Announcement = part('announcement', (m) => m.default);
const Manifesto = part('manifesto', (m) => m.default);
const Stats = part('stats', (m) => m.default);
// LT-758 (round 4): the stats' second look, the figures counting up.
const StatsCount = part('statsCount', (m) => m.default);
// LT-765: the stats as colour cards.
const StatsCards = part('statsCards', (m) => m.default);
const PullQuote = part('pullQuote', (m) => m.default);
const Process = part('process', (m) => m.default);
const PriceCards = part('priceCards', (m) => m.default);
const Hours = part('hours', (m) => m.default);
const PhotoPair = part('photoPair', (m) => m.default);
const BeforeAfter = part('beforeAfter', (m) => m.default);
const MapStrip = part('mapStrip', (m) => m.default);
const LogoMark = part('logoMark', (m) => m.default);
const SocialTiles = part('social', (m) => m.default);

const INTRO_LAYOUT: Record<string, AboutLayout> = { plain: 'cards', manifesto: 'manifesto', columns: 'wall' };
const FEATURES_LAYOUT: Record<string, AboutLayout> = { tiles: 'cards', band: 'band', wall: 'wall', timeline: 'timeline', sticky: 'sticky', bento: 'bento', orbs: 'orbs', stack: 'stack', deal: 'deal', flip: 'flip', tilt: 'tilt', fan: 'fan' };

/**
 * LT-133 (Composer phase 1): renders a stored `blocks` array through the
 * existing section components. Each block's `mod` carries what the legacy
 * flow draws at render time (tone, spacing, heading scale, inversion,
 * backdrop), so a composition is fully described by the stored config.
 */
const ComposedPage: React.FC<ComposedPageProps> = ({ config, jitter, isPreview, generateSeq = 0 }) => {
  const { editing } = useEdit();
  const c = config.components;
  const design = config.design;
  // LT-610: a page made before the blog gets its section before the contact one.
  const blocks = withBlogBlock(config.blocks, !!config.blog);
  const hasBand = config.blocks.some((b) => b.type === 'bookingBand');
  const hasProcess = config.blocks.some((b) => b.type === 'process' && !b.mod?.hidden);
  // LT-167: nothing to book → no schedule and no band pointing at it.
  // LT-199: nor on a leads site, whatever its services.
  const bookable = takesBookings(config.conversion, config.appointmentTypes);
  // LT-763: what the page really holds; a button or a link only leads there.
  const onPage = sectionsOnPage(config);

  // LT-531: the owner's figures, for a hero with a fact row: its own, else the stats block's.
  const statsBlock = config.blocks.find((b) => b.type === 'stats');
  // LT-758 (round 4): the stats counting up count wherever the page shows its figures (the hero's row too).
  const countStats = statsBlock?.variant === 'count';

  // `tone` is passed explicitly because the flow's cloneElement below only reaches
  // component nodes, and the schedule sits inside a plain div (LT-166).
  const render = (b: Block, tone: SectionTone): ReactNode => {
    const v = b.variant;
    const p = b.props ?? {};
    switch (b.type) {
      case 'hero': {
        // LT-554: a products site has no gallery: the heroes with more than one picture take the products'.
        const gallery = (c?.portfolio?.items ?? []).map((item) => item.url).filter(Boolean);
        return c?.hero ? (
          <Hero
            config={c.hero}
            social={config.social}
            phone={config.contact.phone}
            isContactVisible={onPage.contact}
            isScheduleVisible={onPage.schedule}
            businessName={config.businessName}
            logo={config.logoImageName}
            appointmentTypes={config.appointmentTypes}
            conversion={config.conversion}
            products={onPage.products ? config.products?.total : undefined}
            isPreview={isPreview}
            palette={config.pallete}
            design={v ? { ...design, heroLayout: v as HeroLayout } : design}
            jitter={{ posterAlt: jitter.posterAlt, flipPosterSplit: jitter.flipPosterSplit, decorStart: jitter.decorStart }}
            thumbs={gallery.length ? gallery : productPictures(config.products)}
            thumbsOfProducts={!gallery.length}
            stats={(Array.isArray(p.items) ? p.items : statsBlock?.props?.items ?? []) as StatItem[]}
            statsPath={`blocks.${Array.isArray(p.items) ? b.id : statsBlock?.id}.props.items`}
            email={config.contact?.mail || undefined}
            address={[config.address?.street, config.address?.city].filter(Boolean).join(', ') || undefined}
            headlineItems={headlineItemsOf(config)}
            countStats={countStats}
          />
        ) : null;
      }
      case 'intro':
      case 'features':
      case 'visit': {
        if (!c?.about) return null;
        const layout = b.type === 'intro' ? (INTRO_LAYOUT[v ?? 'plain'] ?? 'cards')
          // LT-530: beside the steps a numbered rail read as the same section twice.
          : b.type === 'features' ? (v === 'timeline' && hasProcess ? 'bento' : FEATURES_LAYOUT[v ?? 'tiles'] ?? 'cards') : 'cards';
        return (
          <About
            config={c.about}
            websiteConfig={{ address: config.address, contact: config.contact, social: config.social, workingDays: config.workingDays }}
            layout={layout}
            featureStyle={design?.featureStyle}
            flipSplit={jitter.flipAboutSplit}
            parts={[b.type]}
            sectionId={b.type === 'intro' ? 'about' : `about-${b.type}`}
            pictures={layout === 'stack' || layout === 'fan' ? [...(c?.portfolio?.items ?? []).map((item) => item.url).filter(Boolean), ...(c?.hero?.heroImageSrc ? [c.hero.heroImageSrc] : [])] : undefined}
            // LT-744: the dealt cards' line is the block's own title, which the editor writes there.
            featuresTitle={b.type === 'features' && typeof p.title === 'string' ? p.title : undefined}
            featuresTitlePath={b.type === 'features' ? `blocks.${b.id}.props.title` : undefined}
          />
        );
      }
      case 'gallery':
        // LT-137: layouts only apply in grid mode; the model's carousel flag
        // used to hide every one of them on generated sites.
        return c?.portfolio ? <Portfolio config={c.portfolio} layout={(v as PortfolioLayout) ?? design?.portfolioLayout} masonryPhase={jitter.masonryPhase} /> : null;
      case 'blog':
        return config.blog
          ? <BlogSection blog={config.blog} config={c?.blog} layout={blogSectionLayoutOf(v, design)} businessName={config.businessName} logo={config.logoImageName} timeZone={config.timeZone} />
          : null;
      case 'products':
        return <Products summary={config.products} config={c?.products} layout={(v as ProductsLayout) ?? design?.productsLayout} card={design?.productCard} currency={config.currency} phone={config.contact?.phone} />;
      case 'quote':
        return c?.testimonials && (c.testimonials.items?.length ?? 0) > 0
          ? <Testimonials config={c.testimonials} tone="bg" layout={(v as TestimonialsLayout) ?? design?.testimonialsLayout} />
          : null;
      case 'faq':
        return c?.faq && (c.faq.items?.length ?? 0) > 0
          ? <Faq config={c.faq} tone="bg" faqStyle={(v as FaqStyle) ?? design?.faqStyle} />
          : null;
      case 'ledger':
        return (config.appointmentTypes ?? []).some((a) => a?.name)
          ? <ServicesLedger appointmentTypes={config.appointmentTypes} tone="bg" title={c?.services?.title} currency={config.currency} look={v} bookable={onPage.schedule} contact={onPage.contact} />
          : null;
      case 'interlude': {
        const image = (typeof p.image === 'string' && p.image) || c?.portfolio?.items?.[1]?.url || c?.hero?.heroImageSrc;
        if (!image) return null;
        const statement = (typeof p.text === 'string' && p.text) || c?.about?.paragraphs?.mission?.trim() || undefined;
        // LT-243: the editor edits whichever field this block actually shows.
        const imagePath = typeof p.image === 'string' && p.image ? `blocks.${b.id}.props.image`
          : c?.portfolio?.items?.[1]?.url ? 'components.portfolio.items.1.url' : 'components.hero.heroImageSrc';
        const statementPath = typeof p.text === 'string' && p.text ? `blocks.${b.id}.props.text` : 'components.about.paragraphs.mission';
        return <Interlude image={image} statement={statement} variant={v === 'split' ? 1 : 0} imagePath={imagePath} statementPath={statementPath} />;
      }
      case 'bookingBand': {
        const statement = (typeof p.text === 'string' && p.text) || c?.schedule?.description?.trim();
        const chips = v === 'chips' ? (config.appointmentTypes ?? []).map((a) => a?.name).filter((n): n is string => !!n) : undefined;
        const bandLook = v === 'chips' || v === 'plain' ? undefined : v;
        const statementPath = typeof p.text === 'string' && p.text ? `blocks.${b.id}.props.text` : 'components.schedule.description';
        // LT-763: the band only leads to the calendar; without its section on the page, no band.
        return statement && onPage.schedule ? <BookingBand statement={statement} statementPath={statementPath} chips={chips} label={c?.hero?.cta} look={bandLook} /> : null;
      }
      // LT-136 — the fourteen phase-3 blocks.
      case 'ticker':
        return <TickerBlock items={(config.appointmentTypes ?? []).map((a) => a?.name).filter((n): n is string => !!n)} />;
      case 'announcement':
        // LT-758 (round 3): its look, the plain strip or the shining notice.
        return typeof p.text === 'string' && p.text.trim() ? <Announcement text={p.text.trim()} basePath={`blocks.${b.id}.props`} look={v} /> : null;
      case 'manifesto':
        return typeof p.text === 'string' && p.text.trim() ? <Manifesto text={p.text.trim()} basePath={`blocks.${b.id}.props`} look={v} /> : null;
      case 'stats':
        // LT-758 (round 4): its look, the band, the figures counting up, or (LT-765) the colour cards, one of
        // them with the site's own picture (its gallery's first, else its hero's, its products', its services').
        if (!Array.isArray(p.items)) return null;
        if (v === 'count') return <StatsCount items={p.items as StatItem[]} basePath={`blocks.${b.id}.props`} />;
        if (v === 'cards') return <StatsCards items={p.items as StatItem[]} basePath={`blocks.${b.id}.props`} palette={config.pallete} picture={sitePicturesOf(config).pictures[0]} />;
        return <Stats items={p.items as StatItem[]} basePath={`blocks.${b.id}.props`} />;
      case 'pullQuote':
        return typeof p.text === 'string' && p.text.trim()
          ? <PullQuote text={p.text.trim()} attribution={typeof p.attribution === 'string' ? p.attribution : config.businessName} basePath={`blocks.${b.id}.props`} attributionPath={typeof p.attribution === 'string' ? `blocks.${b.id}.props.attribution` : 'businessName'} />
          : null;
      case 'process':
        return Array.isArray(p.steps) ? <Process steps={p.steps as ProcessStep[]} title={typeof p.title === 'string' ? p.title : undefined} variant={v} basePath={`blocks.${b.id}.props`} /> : null;
      case 'priceCards':
        return <PriceCards appointmentTypes={config.appointmentTypes ?? []} bookable={onPage.schedule} contact={onPage.contact} title={c?.services?.title} currency={config.currency} />;
      case 'hours':
        return <Hours workingDays={config.workingDays ?? []} variant={v} phone={config.contact?.phone} />;
      case 'photoPair': {
        const from = typeof p.from === 'number' ? p.from : 0;
        return <PhotoPair items={(c?.portfolio?.items ?? []).slice(from, from + 2)} variant={v} from={from} />;
      }
      case 'beforeAfter':
        // LT-758 (round 5): the owner's own pairs; one made before them shows the gallery's first two.
        return <BeforeAfter props={p} gallery={c?.portfolio?.items} legacy={b.source === 'portfolio'} basePath={`blocks.${b.id}.props`} />;
      case 'mapStrip':
        return config.address ? <MapStrip address={config.address} /> : null;
      case 'logoMark':
        return config.logoImageName ? <LogoMark logo={config.logoImageName} businessName={config.businessName} /> : null;
      case 'social':
        return config.social ? <SocialTiles social={config.social} /> : null;
      case 'schedule':
        return c?.schedule && bookable ? (
          <div id="booking-section" className="relative min-h-[25rem]">
            <Schedule
              hideDescription={hasBand && !!c.schedule.description?.trim()}
              config={c.schedule}
              workingDays={config.workingDays}
              user_id={config.user_id}
              phone={config.contact.phone}
              businessName={config.businessName}
              timeToCancel={config.minCancelTimeMS}
              bookingHorizonDays={config.bookingHorizonDays}
              bookingFields={config.bookingFields}
              timeZone={config.timeZone}
              currency={config.currency}
              bookingOpen={config.bookingOpen}
              vacations={config.vacations}
              dateOverrides={config.dateOverrides}
              appointmentTypes={config.appointmentTypes}
              isPreview={isPreview}
              header={design?.sectionHeader}
              scheduleStyle={(v as 'card' | 'flat' | 'inset' | 'split') ?? design?.scheduleStyle}
              headerScale={b.mod?.scale}
              tone={tone}
            />
          </div>
        ) : null;
      case 'contact':
        return c?.contact ? (
          <Contact
            config={c.contact}
            address={config.address}
            contact={config.contact}
            workingDays={config.workingDays}
            layout={(v as ContactLayout) ?? design?.contactLayout}
            leadFields={config.leadFields}
            leadsOpen={config.leadsOpen}
            // LT-540: a product's button leads here, so the form is here on every layout.
            conversion={config.products?.total ? 'lead' : config.conversion}
            isPreview={isPreview}
            picture={c?.portfolio?.items?.[0]?.url || c?.hero?.heroImageSrc || undefined}
          />
        ) : null;
      case 'footer':
        return c?.footer ? (
          <Footer
            config={c.footer}
            appointmentsType={config.appointmentTypes}
            conversion={config.conversion}
            social={config.social}
            businessName={config.businessName}
            logoImageName={config.logoImageName}
            websiteConfig={c}
            layout={(v as FooterLayout) ?? design?.footerLayout}
            city={config.address?.city}
            blocks={shownBlocks(config)}
            productsPage={productsHavePage(config.products)}
            onPage={onPage}
            phone={config.contact?.phone}
            products={config.products?.total ? { count: config.products.total, names: (config.products.items ?? []).map((item) => item.name) } : undefined}
          />
        ) : null;
      default:
        return null; // phase 3 blocks
    }
  };

  // Tones alternate bg/surface unless the block pins one.
  const items: { block: Block; tone: SectionTone; node: ReactNode }[] = [];
  let last: SectionTone = 'surface';
  for (const block of blocks) {
    // LT-249: a hidden block is skipped — except in the site editor, where it
    // shows faded and does not move the alternation (the page around it
    // keeps the tones it has live).
    if (block.mod?.hidden && !editing) continue;
    const tone: SectionTone = block.mod?.tone ?? (last === 'bg' ? 'surface' : 'bg');
    const node = render(block, tone);
    if (node === null) continue; // a skipped block does not advance the alternation
    items.push({ block, tone, node });
    if (!block.mod?.hidden) last = tone;
  }

  const divider = design?.sectionDivider ?? 'none';
  const flat = (b: Block) => ['bookingBand', 'interlude', 'footer', 'hero', 'ticker', 'announcement', 'logoMark', 'mapStrip'].includes(b.type)
    || (b.mod?.backdrop && b.mod.backdrop !== 'none') || !!b.mod?.invert || !!b.mod?.hidden;
  const heroImg = c?.hero?.heroImageSrc;

  return (
    <>
      {items.map((it, i) => {
        const { block: b, tone, node } = it;
        const inner = (
          <GenerateReveal seq={generateSeq} index={i}>
            <ErrorBoundary>
              <Suspense fallback={null}>
              {isValidElement(node) && typeof (node as ReactElement).type !== 'string'
                ? cloneElement(node as ReactElement, { header: design?.sectionHeader, tone, reveal: design?.revealStyle, headerScale: b.mod?.scale, ...(b.type === 'hero' ? { belowTone: items[i + 1]?.tone } : {}) } as Record<string, unknown>)
                : node}
              </Suspense>
            </ErrorBoundary>
          </GenerateReveal>
        );
        const backdrop = b.mod?.backdrop ?? 'none';
        const extra = [SPACING_CLASS[b.mod?.spacing ?? 'normal'], b.mod?.invert ? 'dark' : ''].filter(Boolean).join(' ');
        const wrapped = backdrop !== 'none' ? (
          <div className={`relative isolate bg-light-bg dark:bg-dark-bg [&>section]:!bg-transparent ${extra}`}>
            {backdrop === 'photo' && heroImg && (
              <img loading="lazy" src={ImagesService.getInstance().getImage(heroImg)} alt="" aria-hidden="true" className="absolute inset-0 -z-10 w-full h-full object-cover opacity-[0.08] dark:opacity-[0.12]" />
            )}
            {backdrop === 'tinted' && <div className="absolute inset-0 -z-10 bg-primary/[0.06] dark:bg-primary-dark/[0.09]" aria-hidden="true" />}
            {backdrop === 'pattern' && <div className="absolute inset-0 -z-10 lt-pattern" aria-hidden="true" />}
            {inner}
          </div>
        ) : extra ? <div className={extra}>{inner}</div> : inner;
        return (
          <Fragment key={b.id}>
            {i > 0 && !flat(b) && !flat(items[i - 1].block) && (
              <SectionDivider variant={divider} aboveTone={items[i - 1].tone} belowTone={tone} mirror={jitter.mirrorDividers} />
            )}
            {/* LT-243: the site editor selects a section by its block id. */}
            <EditSection id={b.id} type={b.type} hidden={!!b.mod?.hidden}>{wrapped}</EditSection>
          </Fragment>
        );
      })}
    </>
  );
};

export default ComposedPage;
