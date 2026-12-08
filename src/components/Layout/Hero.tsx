import React, { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Calendar, MessageSquare, Phone, Instagram, Facebook, ShoppingBag } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLanguage } from '../../contexts/LanguageContext';
import { ContactModal } from '../ContactModal';
import { useContactHandler } from '../../hooks/useContactHandler';
import { HeroConfig } from '../../models/HeroConfig';
import { Social } from '../../models/Social';
import { Palette } from '../../models/WebsiteConfig';
import { DesignConfig, BorderRadius } from '../../models/DesignConfig';
import { AppointmentType } from '../../models/AppointmentType';
import { Conversion, mainCta } from '../../services/siteMode';
import { stampTextFor } from '../../services/heroStamp';
import { useEdit, useEditAttrs } from '../../services/editMode';
import EditText from '../EditText';
import ImagesService from '../../services/ImagesService';
import { handleWideImageError } from '../../utils/imageFallback';
import { useIsDarkMode } from '../../hooks/useIsDarkMode';
import MarqueeStrip from '../MarqueeStrip';
import { telHref, whatsAppHref } from '../../utils/phone';
import { safeHttpUrl, openExternal } from '../../utils/safeUrl';
import { loadVantaDeps } from './vantaDeps';
import { CUTOUT_CLASS, useCutout } from '../../utils/cutout';
import { useStill } from '../../hooks/useA11yPrefs';
import { HERO_IMAGE } from './heroes/common';
import type { HeroStat } from './heroes/AeroHero';
import { FLOATING_MAX, FLOATING_MIN, fanPictures } from './heroes/fan';
import { OWN_DECORS, PATTERN_DECORS } from './heroes/decors';
import { headlineFor, headlineMotionOf, splitWords } from './heroes/headline';
import { mainButtonStyle } from './heroes/buttons';
import type { PatternKind } from './heroes/backdrop';
import { part } from '../../designs/parts';
import GradientButton from '../ui/GradientButton';

// LT-603: the heroes in their own files (LT-531) come in their own parts.
const ParallaxHero = part('heroParallax', (m) => m.default);
const ExpandHero = part('heroExpand', (m) => m.default);
const AeroHero = part('heroAero', (m) => m.default);
const SlantHero = part('heroSlant', (m) => m.default);
const CollageHero = part('heroCollage', (m) => m.default);
const FanHero = part('heroFan', (m) => m.default);
// LT-605: festive's live field of colours.
const MeshHero = part('heroMesh', (m) => m.default);
// LT-744: a charm on a cord that wipes the hero between two faces.
const PendulumHero = part('heroPendulum', (m) => m.default);
// LT-758: the site's pictures floating at three depths round the words.
const FloatingHero = part('heroFloating', (m) => m.default);
// LT-605: festive's raised button with the splash.
const SplashButton = part('splashButton', (m) => m.default);
// LT-758 (round 3): the main button whose colour fills in with an arrow, with a light round its edge, with rings.
const ArrowButton = part('heroButtons', (m) => m.ArrowButton);
const ShimmerButton = part('heroButtons', (m) => m.ShimmerButton);
const PulseButton = part('heroButtons', (m) => m.PulseButton);
const SonarField = part('heroSonar', (m) => m.default);
// LT-758: the flowing lines behind the words, and the still patterns.
const HeroPaths = part('heroPaths', (m) => m.default);
const HeroPattern = part('heroPattern', (m) => m.default);
// LT-758 (round 2): how the title moves: the marker or the words' entrance, and the rotating line under it.
const HeadlineText = part('headlineMotion', (m) => m.HeadlineText);
const HeadlineRotate = part('headlineMotion', (m) => m.HeadlineRotate);

// Its own chunk: a per-pixel shader that only one style shows.
const MetalRibbons = lazy(() => import('./heroes/MetalRibbons'));

function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

const SOFT_VANTA = new Set(['clouds', 'clouds2', 'fog']);
// LT-531: the heroes that run edge to edge and draw their own backdrop.
// LT-758: the floating pictures run edge to edge round the words.
const FULL_HEROES = new Set(['parallax', 'expand', 'aero', 'slant', 'mesh', 'pendulum', 'floating']);
// The heroes drawn by a component of their own (LT-531, LT-667), even inside the padded container.
const OWN_HEROES = new Set(['parallax', 'expand', 'slant', 'mesh', 'aero', 'fan', 'collage', 'pendulum', 'floating']);

function buildVantaOptions(type: string, isDark: boolean, palette: Palette | undefined): Record<string, any> {
  const primary = palette?.colorPrimary ?? '#2563eb';
  const primaryDark = palette?.colorPrimaryDark ?? '#14b8a6';
  const lightBg = palette?.colorLightBg ?? '#ffffff';
  const darkBg = palette?.colorDarkBg ?? '#000000';

  switch (type) {
    case 'clouds':
      return isDark
        ? { skyColor: hexToInt(darkBg), cloudColor: 0x8f99a7, sunColor: 0x8ccaed, sunGlareColor: hexToInt(primaryDark), sunlightColor: 0xcfcf33, speed: 0.5 }
        : { skyColor: 0x4e9ebe, cloudColor: 0xd0d8e0, sunColor: hexToInt(primary), sunGlareColor: primaryDark, speed: 0.5 };

    case 'fog':
      return isDark
        ? { highlightColor: hexToInt(primaryDark), midtoneColor: 0xa7a7, baseColor: 0x0, blurFactor: 0.52, speed: 0.5, zoom: 0.5 }
        : { highlightColor: hexToInt(primary), midtoneColor: hexToInt(primaryDark), blurFactor: 0.52, speed: 0.5, zoom: 0.5 };
    case 'clouds2':
      return isDark
        ? { skyColor: hexToInt(darkBg), cloudColor: hexToInt(primaryDark), lightColor: 0x91aecd, speed: 0.5, texturePath: '/noise.png' }
        : { skyColor: hexToInt(lightBg), cloudColor: hexToInt(primary), speed: 0.5, texturePath: '/noise.png' };

    case 'topology':
      return isDark
        ? { color: hexToInt(primaryDark), backgroundColor: hexToInt(darkBg) }
        : { color: hexToInt(primary), backgroundColor: hexToInt(lightBg) };

    case 'trunk':
      return isDark
        ? { color: hexToInt(primaryDark), backgroundColor: 0x111111, spacing: 8.5, chaos: 2.0 }
        : { color: hexToInt(primary), backgroundColor: hexToInt(lightBg), spacing: 8.5, chaos: 2.0 };

    case 'birds':
      return isDark
        ? { backgroundColor: hexToInt(darkBg), color1: hexToInt(primaryDark), color2: hexToInt(primary) }
        : { backgroundColor: hexToInt(lightBg), color1: hexToInt(primary), color2: hexToInt(primaryDark) };

    case 'net':
      return isDark
        ? { color: hexToInt(primaryDark), backgroundColor: hexToInt(darkBg), points: 13.00, maxDistance: 23.00, spacing: 17.00, scale: 1.00, scaleMobile: 1.00 }
        : { color: hexToInt(primary), backgroundColor: hexToInt(lightBg), points: 13.00, maxDistance: 23.00, spacing: 17.00, scale: 1.00, scaleMobile: 1.00 };

    default:
      return {};
  }
}

interface HeroProps {
  config: HeroConfig;
  social: Social;
  phone: string | null;
  isContactVisible: boolean;
  /** LT-763: the calendar's section is on the page (`sectionsOnPage`); absent reads as there. */
  isScheduleVisible?: boolean;
  /** LT-174: last-resort text for the stamp decor. */
  businessName?: string;
  /** LT-496: the site's logo (logoImageName), the heritage hero's mark. */
  logo?: string;
  /** The business's real services — the ticker band lists these (LT-117). */
  appointmentTypes?: AppointmentType[];
  /** LT-199: a leads site's main button goes to the contact form. */
  conversion?: Conversion;
  /** LT-540: how many products the site shows: a leads site's main button leads to them. LT-763: absent when the page draws none. */
  products?: number;
  isPreview?: boolean;
  palette?: Palette;
  design?: DesignConfig;
  /** LT-113 seeded per-site variation (LT-053 contract): swaps the poster
   *  template pair, mirrors the poster-split columns, moves decor corners. */
  jitter?: { posterAlt: boolean; flipPosterSplit: boolean; decorStart: boolean };
  /** LT-531: the gallery's pictures, for the heroes that show more than one. */
  thumbs?: string[];
  /** LT-554: the thumbs are the products' pictures (a site with no gallery): the editor has no field for them here. */
  thumbsOfProducts?: boolean;
  /** LT-531: the owner's own figures (blockCopy), for the heroes with a fact row. */
  stats?: HeroStat[];
  /** LT-531: where those figures live, for the site editor. */
  statsPath?: string;
  /** LT-531: the tone of the section below, which the parallax hero melts into. */
  belowTone?: 'bg' | 'surface';
  /** LT-591: the business's email and address, for the slant hero's contact line. */
  email?: string;
  address?: string;
  /** LT-758: the site's own items (services, else products, else highlights) for the title's rotating line. */
  headlineItems?: string[];
  /** LT-758 (round 4): the site's stats count up (their 'count' look): so do the figures this hero shows. */
  countStats?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const VANTA_IMPORTERS: Record<string, () => Promise<any>> = {
  clouds: () => import('vanta/dist/vanta.clouds.min'),
  fog: () => import('vanta/dist/vanta.fog.min'),
  clouds2: () => import('vanta/dist/vanta.clouds2.min'),
  // Vanta's own, with its grid fixed for a background that grows (LT-485).
  topology: () => import('./vantaTopology'),
  trunk: () => import('vanta/dist/vanta.trunk.min'),
  birds: () => import('vanta/dist/vanta.birds.min'),
  net: () => import('vanta/dist/vanta.net.min'),
};

/** The Vanta effect to load for a stored bgType. 'gradient' renders fog
 *  (LT-071), and so does anything we have no importer for: the model allows
 *  'rings', and an unsaved preview config can carry '' or an invented name
 *  (LT-227). */
export const resolveVantaType = (raw: string | undefined | null): string =>
  raw && Object.prototype.hasOwnProperty.call(VANTA_IMPORTERS, raw) ? raw : 'fog';

const radiusClassMap: Record<BorderRadius, string> = {
  none: 'rounded-none',
  sm: 'rounded',
  md: 'rounded-lg',
  lg: 'rounded-xl',
  xl: 'rounded-2xl',
  full: 'rounded-full',
};

const Hero: React.FC<HeroProps> = ({ config, social, phone, isContactVisible, isScheduleVisible = true, appointmentTypes, conversion, products, isPreview, palette, design, jitter, businessName, logo, thumbs = [], thumbsOfProducts = false, stats = [], statsPath, belowTone, email, address, headlineItems = [], countStats = false }) => {
  // LT-496: the heritage mark's logo failed to load: the ornament stands instead.
  const [markFailed, setMarkFailed] = useState(false);
  const ed = useEditAttrs();
  const { editing } = useEdit();
  const { t, language } = useLanguage();
  const { isModalOpen, setIsModalOpen, modalType, handleContactClick } = useContactHandler();

  const vantaRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const vantaInstanceRef = useRef<any>(null);
  const isDarkMode = useIsDarkMode();
  // LT-346: the device asks for less motion, or the visitor chose "stop
  // animations": no moving background, no rolling button sheen.
  const still = useStill();

  // The default background is Vanta fog (LT-071, Erel's decision after the
  // LT-062..069 animated-gradient saga — see the missions log).
  const bgType = resolveVantaType(config.bgType);

  // Design tokens with fallbacks to legacy bordersType
  const btnRadius = design?.borderRadius
    ? radiusClassMap[design.borderRadius]
    : (config.bordersType ?? 'round') === 'round' ? 'rounded-full' : 'rounded-2xl';
  const imgRadius = btnRadius;
  const rawHeroLayout = design?.heroLayout ?? 'image-right';
  // LT-113: the two poster compositions are one template family — half the
  // sites of a poster vibe open on the split (image) fold, half on the
  // statement (type-only) fold, seeded per site.
  // LT-531: a backdrop of its own wants the fold to itself, so those stay on the statement.
  const posterLayout = jitter?.posterAlt && design?.decor !== 'sonar' && design?.decor !== 'metal' && (rawHeroLayout === 'poster-split' || rawHeroLayout === 'poster-statement')
    ? (rawHeroLayout === 'poster-split' ? 'poster-statement' : 'poster-split')
    : rawHeroLayout;
  const decorStart = jitter?.decorStart ?? false;
  // Arabic cursive joins break under letter-spacing (review finding).
  const noTrack = language === 'ar';
  const animLevel = design?.animLevel ?? 'full';
  const imageTreatment = design?.imageTreatment ?? 'rounded';
  // A round logo (see-through corners) shows whole, never boxed (LT-317).
  const heroSrc = config.heroImageSrc ? ImagesService.getInstance().getImage(config.heroImageSrc) : '';
  const cutout = useCutout(heroSrc);
  // LT-531: a hero that is one big photo cannot stand on a round logo, nor on no picture.
  const bigPhoto = posterLayout === 'parallax' || posterLayout === 'expand' || posterLayout === 'aero' || posterLayout === 'slant';
  // LT-758: the floating hero's pictures, the hero's first (as the fan's); with fewer than three it is the full picture
  // (and that one's own rules: no picture, the type alone; a round logo, the split).
  const floating = posterLayout === 'floating'
    ? fanPictures(config.heroImageSrc, thumbs, thumbsOfProducts ? undefined : 'components.portfolio.items', (appointmentTypes ?? []).map((type) => type.image), FLOATING_MAX)
    : [];
  const fewPictures = posterLayout === 'floating' && floating.length < FLOATING_MIN;
  const heroLayout = (bigPhoto || fewPictures) && !heroSrc ? 'poster-statement'
    : bigPhoto && cutout ? 'split'
    : fewPictures ? (cutout ? 'split' : 'fullbleed')
    : posterLayout;
  // LT-768 (Erel 2026-12-08): the main button as this opening draws it (heroes/buttons.ts): an outline or a
  // bare word on a photo cannot be read (LT-531), so those openings draw the solid one. Read from the opening
  // drawn after the fallbacks above: a parallax with no picture stands on its words and keeps an outline.
  const buttonStyle = mainButtonStyle(heroLayout, design?.buttonStyle ?? 'gradient');
  const full = FULL_HEROES.has(heroLayout);
  const rtl = language === 'he' || language === 'ar';
  const decor = design?.decor ?? 'none';
  const accent = isDarkMode ? palette?.colorPrimaryDark : palette?.colorPrimary;
  // Its own backdrop: no Vanta under it, and no three.js to fetch for it (LT-758: the lines and the patterns too).
  const ownBackdrop = full || heroLayout === 'collage' || heroLayout === 'fan' || OWN_DECORS.has(decor);
  const stampText = stampTextFor(config, businessName);
  // LT-733: on a phone a short hero stands in the middle of the screen, not at its top with an empty band under the buttons.
  const phoneCentred = !full && !OWN_HEROES.has(heroLayout);
  const animD = (base: number) => animLevel === 'none' ? 0 : animLevel === 'minimal' ? base * 0.25 : base;

  // LT-758 (round 2): how the title moves, as this hero draws it (heroes/headline.ts): the rotating line
  // needs two of the site's own items, the pendulum and the fan keep their own titles. Like the mesh's field
  // it is the design itself, so animLevel does not hold it; less motion and the editor show its final state.
  const headline = headlineFor(heroLayout, headlineMotionOf(design?.headlineMotion), headlineItems.length);
  const headlineStill = still || editing;
  /**
   * The title's words, and the subtitle's, as the chosen motion draws them; none given = as they always
   * were. The words' entrance runs through the whole headline in reading order (`subtitleFirst` where the
   * subtitle stands above the title); `subtitleToo` false keeps a subtitle with a look of its own as it is.
   */
  const headlineText = (subtitleFirst = false, subtitleToo = true): { title?: ReactNode; subtitle?: ReactNode } => {
    if (headline === 'highlight') {
      return { title: <HeadlineText text={config.title} path="components.hero.title" motion="highlight" rtl={rtl} still={headlineStill} /> };
    }
    if (headline !== 'wordfade') return {};
    const sub = subtitleToo && !!config.subtitle?.trim();
    const titleWords = splitWords(config.title).length;
    const subWords = sub ? splitWords(config.subtitle).length : 0;
    const total = titleWords + subWords;
    return {
      title: <HeadlineText text={config.title} path="components.hero.title" motion="wordfade" from={subtitleFirst ? subWords : 0} total={total} rtl={rtl} still={headlineStill} />,
      subtitle: sub ? <HeadlineText text={config.subtitle} path="components.hero.subtitle" motion="wordfade" from={subtitleFirst ? 0 : titleWords} total={total} rtl={rtl} still={headlineStill} /> : undefined,
    };
  };
  /** The rotating line, for a hero to place under its title. */
  const rotateLine = (className = ''): ReactNode => (headline === 'rotate'
    ? <HeadlineRotate items={headlineItems} still={headlineStill} className={className} />
    : null);
  // The layouts drawn here: the words as above, the line entering with them.
  const words = headlineText();
  const titleText = words.title ?? <EditText path="components.hero.title">{config.title}</EditText>;
  const subtitleText = words.subtitle ?? <EditText path="components.hero.subtitle">{config.subtitle}</EditText>;
  const rotateBlock = (className = ''): ReactNode => (headline === 'rotate'
    ? <motion.div className={className} variants={itemVariants}>{rotateLine()}</motion.div>
    : null);

  // The ticker band reads as a shop sign: the service list, rolling past
  // (MarqueeStrip repeats it). Falls back to the hero title when a site has
  // no named services yet (a fresh signup before the owner fills the menu),
  // which is what it always showed before LT-117.
  const tickerItems = (appointmentTypes ?? [])
    .map((type) => type.name?.trim())
    .filter((name): name is string => !!name);
  const tickerSource = tickerItems.length ? tickerItems : [config.title];

  const vantaKey = [
    bgType,
    isDarkMode ? 'dark' : 'light',
    palette?.colorPrimary       ?? '',
    palette?.colorPrimaryDark   ?? '',
    palette?.colorLightBg       ?? '',
    palette?.colorDarkBg        ?? '',
    still ? 'still' : 'moving',
    ownBackdrop ? 'own' : '',
  ].join('|');

  useEffect(() => {
    if (!vantaRef.current) return;

    if (vantaInstanceRef.current) {
      vantaInstanceRef.current.destroy();
      vantaInstanceRef.current = null;
    }

    // Held still, the section's own background colour is the backdrop.
    if (still || ownBackdrop) return;

    let cancelled = false;
    // LT-761: where the hero was at the observer's last word (null before its first).
    let onScreen: boolean | null = null;
    // LT-445: scrolled away, its loop stops altogether. Vanta only skips the
    // drawing off screen and still measures the hero on every frame.
    const sleep = (vanta: { req: number; prevNow: number }) => {
      window.cancelAnimationFrame(vanta.req);
      vanta.req = 0;
      vanta.prevNow = 0;
    };

    // No WebGL (crawlers, blocklisted GPUs) makes three.js throw; the section's
    // bg-light-bg/dark-bg colour is the fallback, so fail silently. The same
    // goes for a CDN that fails to serve three/p5 (LT-240).
    loadVantaDeps(bgType).then(() => VANTA_IMPORTERS[bgType]()).then((mod) => {
      if (cancelled || !vantaRef.current) return;
      try {
        const vanta = mod.default({
          el: vantaRef.current,
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          ...buildVantaOptions(bgType, isDarkMode, palette),
          // LT-445: on a phone the background is drawn at fewer pixels (Vanta
          // divides devicePixelRatio by this): the soft ones (clouds, fog) at
          // one per CSS pixel, a ninth of a 3x screen's; the line drawings
          // (net, birds...) at 2x at most, so their lines stay sharp. After
          // the effect's options, which carried scaleMobile: 1.
          scaleMobile: Math.max(1, (window.devicePixelRatio || 1) / (SOFT_VANTA.has(bgType) ? 1 : 2)),
        });
        vantaInstanceRef.current = vanta;
        // LT-761: Vanta starts its own loop as it is made. Its scripts come
        // from a CDN and can answer after the visitor scrolled past the hero,
        // and the observer speaks only when that changes: it waits for the hero.
        if (onScreen === false && vanta && typeof vanta.animationLoop === 'function') sleep(vanta);
      } catch {
        vantaInstanceRef.current = null;
      }
    }).catch(() => {});

    const host = vantaRef.current;
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
      // The last word counts: a busy page can hand over an out and an in at once.
      onScreen = entries[entries.length - 1].isIntersecting;
      const vanta = vantaInstanceRef.current;
      if (!vanta || typeof vanta.animationLoop !== 'function') return;
      if (onScreen) {
        if (!vanta.req) vanta.animationLoop();
      } else {
        sleep(vanta);
      }
    }) : null;
    io?.observe(host);

    // LT-764: Vanta sizes its canvas from the hero once, and again only on a
    // window `resize`. A framed site whose frame changes size (the signup's
    // phone screen goes from the drawn phone to the whole screen) gets none,
    // so a strip of the page showed beside the canvas; a turned phone the
    // same. The observer fires only when the hero's box changes.
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const vanta = vantaInstanceRef.current;
      if (vanta && typeof vanta.resize === 'function') vanta.resize();
    }) : null;
    ro?.observe(host);

    return () => {
      cancelled = true;
      io?.disconnect();
      ro?.disconnect();
      if (vantaInstanceRef.current) {
        vantaInstanceRef.current.destroy();
        vantaInstanceRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vantaKey]);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: animD(0.3) },
    },
  };

  const itemVariants = {
    hidden: { y: 30, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { duration: animD(0.6), ease: "easeOut" },
    },
  };

  // A landline has no WhatsApp (LT-404): no chat button for it.
  const waHref = whatsAppHref(phone);

  // Owner links, http(s) only (LT-315): the model drops the rest, and this is
  // where a link becomes clickable, so it is checked again here.
  const socialLinks = [
    waHref && {
      icon: () => (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      ),
      onClick: () => handleContactClick('whatsapp', waHref),
      color: 'bg-[#25D366]/10 text-[#10B981] hover:bg-[#25D366] hover:text-white dark:hover:text-white',
      label: t('contact.option.whatsapp')
    },
    safeHttpUrl(social.instagram) && {
      icon: Instagram,
      href: safeHttpUrl(social.instagram),
      color: 'bg-[#F77EB9]/10 text-[#F77EB9] hover:bg-[#F77EB9] hover:text-white dark:hover:text-white',
      label: t('footer.social.follow.instagram')
    },
    safeHttpUrl(social.tiktok) && {
      icon: () => (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      ),
      href: safeHttpUrl(social.tiktok),
      color: 'bg-[#000000]/5 text-black hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
      label: t('footer.social.follow.tiktok')
    },
    safeHttpUrl(social.facebook) && {
      icon: Facebook,
      href: safeHttpUrl(social.facebook),
      color: 'bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2] hover:text-white dark:hover:text-white',
      label: t('footer.social.follow.facebook')
    },
    safeHttpUrl(social.x) && {
      icon: () => (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
      href: safeHttpUrl(social.x),
      color: 'bg-[#000000]/5 text-black hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
      label: t('footer.social.follow.x')
    },
    phone && {
      icon: Phone,
      onClick: () => handleContactClick('phone', telHref(phone)),
      color: 'bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981] hover:text-white dark:hover:text-white',
      label: t('contact.option.call')
    }
  ].filter(Boolean);

  // ── Button renderers ──────────────────────────────────────────────────────

  // The site's main button (LT-199): the calendar on a booking site, the
  // contact form on a leads site, in the owner's words when they wrote some.
  // None on a booking site with nothing to book yet (LT-167), nor (LT-763)
  // on a leads site with neither products nor a contact section to lead to.
  const cta = mainCta({ conversion, types: appointmentTypes, own: config.cta, onPage: { schedule: isScheduleVisible, contact: isContactVisible, products: !!products } }, t);
  const CtaIcon = cta?.target === 'contact' ? MessageSquare : cta?.target === 'products' ? ShoppingBag : Calendar;
  // In the style this opening draws (`buttonStyle` above: on a photo an outline or a bare word is the solid one).
  const renderBookButton = (fullWidth = false) => {
    if (!cta) return null;
    const w = fullWidth ? 'w-full' : '';

    if (buttonStyle === 'splash') {
      return (
        <SplashButton
          href={cta.href}
          label={cta.label}
          icon={<CtaIcon className="h-5 w-5" aria-hidden="true" />}
          className={`${btnRadius} ${w}`}
          labelAttrs={ed('components.hero.cta')}
          still={still || editing}
          joined={language === 'ar'}
        />
      );
    }

    // LT-758 (round 3): each draws its own fill, so a photo under it changes nothing. The arrow is its icon.
    if (buttonStyle === 'arrow') {
      return <ArrowButton href={cta.href} label={cta.label} className={`${btnRadius} ${w}`} labelAttrs={ed('components.hero.cta')} still={still || editing} rtl={rtl} />;
    }
    if (buttonStyle === 'shimmer' || buttonStyle === 'pulse') {
      const Moving = buttonStyle === 'shimmer' ? ShimmerButton : PulseButton;
      return (
        <Moving
          href={cta.href}
          label={cta.label}
          icon={<CtaIcon className="h-5 w-5" aria-hidden="true" />}
          className={`${btnRadius} ${w}`}
          labelAttrs={ed('components.hero.cta')}
          still={still || editing}
        />
      );
    }

    if (buttonStyle === 'solid') {
      return (
        <motion.a
          href={cta.href}
          className={`relative inline-flex items-center justify-center px-8 py-4 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark ${btnRadius} ${w} shadow-lg hover:opacity-90 transition-opacity`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          aria-label={cta.label}
        >
          <span className="flex items-center justify-center gap-2 text-center">
            <span {...ed('components.hero.cta')} className="text-center">{cta.label}</span>
            <CtaIcon className="h-5 w-5" aria-hidden="true" />
          </span>
        </motion.a>
      );
    }

    if (buttonStyle === 'outline') {
      return (
        <motion.a
          href={cta.href}
          className={`inline-flex items-center justify-center px-8 py-4 border-2 border-primary-readable dark:border-primary-dark-readable text-primary-readable dark:text-primary-dark-readable ${btnRadius} ${w} hover:bg-primary/10 dark:hover:bg-primary-dark/10 transition-colors shadow-lg`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          aria-label={cta.label}
        >
          <span className="flex items-center justify-center gap-2 text-center">
            <span {...ed('components.hero.cta')} className="text-center">{cta.label}</span>
            <CtaIcon className="h-5 w-5" aria-hidden="true" />
          </span>
        </motion.a>
      );
    }

    if (buttonStyle === 'ghost') {
      return (
        <motion.a
          href={cta.href}
          className={`inline-flex items-center justify-center px-8 py-4 text-primary-readable dark:text-primary-dark-readable ${btnRadius} ${w} hover:bg-primary/10 dark:hover:bg-primary-dark/10 transition-colors`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          aria-label={cta.label}
        >
          <span className="flex items-center justify-center gap-2 text-center">
            <span {...ed('components.hero.cta')} className="text-center">{cta.label}</span>
            <CtaIcon className="h-5 w-5" aria-hidden="true" />
          </span>
        </motion.a>
      );
    }

    // gradient (default). LT-759: its light moves on the compositor (ui/GradientButton).
    return (
      <GradientButton
        href={cta.href}
        label={cta.label}
        icon={<CtaIcon className="h-5 w-5" aria-hidden="true" />}
        className={`${btnRadius} ${w}`}
        labelAttrs={ed('components.hero.cta')}
        still={still}
      />
    );
  };

  const renderContactButton = (fullWidth = false) => {
    // A leads site's main button already goes there (LT-199).
    if (!isContactVisible || cta?.target === 'contact') return null;
    const w = fullWidth ? 'w-full' : '';
    return (
      <motion.a
        href="#contact"
        // relative z-[1]: above the splash button's lines when they burst out beside it (LT-605).
        className={`relative z-[1] inline-flex text-center items-center justify-center px-8 py-4 bg-light-surface dark:bg-dark-surface border-2 border-primary-readable dark:border-primary-dark-readable text-primary-readable dark:text-primary-dark-readable ${btnRadius} ${w} hover:bg-primary/5 dark:hover:bg-primary-dark/5 transition-colors shadow-lg hover:shadow-xl`}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        aria-label={t('hero.contact')}
      >
        {t('hero.contact')}
      </motion.a>
    );
  };

  const renderSocialRow = (className = '') => {
    if (!socialLinks.length) return null;
    return (
      <motion.div className={`flex flex-wrap gap-4 ${className}`} variants={itemVariants}>
        {socialLinks.map((s, i) => (
          <motion.button
            key={i}
            onClick={s.onClick || (() => openExternal(s.href))}
            aria-label={s.label}
            className={`p-3 rounded-xl transition-colors ${s.color}`}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
          >
            {typeof s.icon === 'function' ? <s.icon /> : <s.icon className="h-6 w-6" aria-hidden="true" />}
          </motion.button>
        ))}
      </motion.div>
    );
  };

  const renderImage = (sizeClass = 'w-full aspect-square') => {
    // Shape per the imageTreatment token. 'circle' forces a square aspect so
    // non-square layout slots (split's 4:5) don't degrade into an ellipse.
    const shapedSize = imageTreatment === 'circle'
      ? sizeClass.replace(/aspect-\S+/g, 'aspect-square')
      : sizeClass;
    const shapeClass =
      imageTreatment === 'circle' ? 'rounded-full'
      : imageTreatment === 'arch' ? 'img-arch'
      : imageTreatment === 'blob' ? 'img-blob'
      : imgRadius; // 'rounded' (and any retired value, e.g. old 'framed'
                   // configs) follows the radius token

    // Fully static in every design (LT-079/080/081, Erel's direction): no
    // float, no pulsing glow, no hover scale, no offset frame border. The
    // neutral drop shadow stays — for a cut-out, along its own outline, with
    // no shape cut and no box (LT-317: a round logo showed a square).
    return (
      <div className="relative">
        <img {...ed('components.hero.heroImageSrc', 'image')} {...HERO_IMAGE}
          src={ImagesService.getInstance().getImage(config.heroImageSrc)}
          alt={businessName || ''}
          data-cutout={cutout || undefined}
          onError={handleWideImageError}
          className={cutout ? `relative ${shapedSize} ${CUTOUT_CLASS}` : `relative ${shapedSize} object-cover ${shapeClass} shadow-2xl`}
        />
      </div>
    );
  };

  // ── Layout variants ───────────────────────────────────────────────────────

  const renderContent = () => {
    // ── LT-531: the heroes in their own files ─────────────────────────────
    // LT-768: one set for every opening; those whose buttons stand on a photo draw them solid by `buttonStyle`.
    const buttons = <>{renderBookButton(false)}{renderContactButton(false)}</>;
    // LT-758: the title's words and its rotating line, for each hero to place (none given: as it always drew them).
    const own = { titleText: words.title, subtitleText: words.subtitle, rotateLine: rotateLine() };
    if (heroLayout === 'parallax') {
      return <ParallaxHero config={config} alt={businessName || ''} actions={buttons} social={renderSocialRow('justify-center')} belowTone={belowTone} flip={decorStart} {...own} />;
    }
    if (heroLayout === 'expand') {
      return <ExpandHero config={config} alt={businessName || ''} actions={buttons} social={renderSocialRow('justify-center')} rtl={rtl} {...own} />;
    }
    if (heroLayout === 'slant') {
      return <SlantHero config={config} alt={businessName || ''} businessName={businessName} logo={logo} actions={buttons} phone={phone} email={email} address={address} rtl={rtl} noTrack={noTrack} {...own} />;
    }
    if (heroLayout === 'mesh') {
      // Its subtitle, above the title, keeps its own gradient: the words' entrance runs through the title alone.
      const meshWords = headlineText(false, false);
      return <MeshHero config={config} businessName={businessName} logo={logo} palette={palette} dark={isDarkMode} still={still || editing} actions={buttons} social={renderSocialRow('')} noTrack={noTrack} titleText={meshWords.title} rotateLine={own.rotateLine} />;
    }
    if (heroLayout === 'pendulum') {
      // LT-744: the buttons stand over both faces, so each keeps a fill of its own (an outline or a bare word goes solid, heroes/buttons.ts).
      // Its swing is the design (as mesh's field): animLevel does not hold it, only less motion and the editor do.
      return <PendulumHero config={config} businessName={businessName} logo={logo} actions={buttons} still={still || editing} rtl={rtl} noTrack={noTrack} latin={!rtl} label={t('hero.pendulum_swing')} />;
    }
    if (heroLayout === 'floating') {
      // LT-758: the words stand on the page's own colours, so the owner's buttons as they are.
      return <FloatingHero config={config} alt={businessName || ''} actions={buttons} social={renderSocialRow('justify-center')} pictures={floating} cutout={cutout} rtl={rtl} noTrack={noTrack} still={still || editing} {...own} />;
    }
    if (heroLayout === 'aero') {
      // LT-680: the owner's choice of buttons; aero's own two-part button is its solid one.
      const button = buttonStyle === 'solid' ? undefined : renderBookButton(false);
      return <AeroHero config={config} alt={businessName || ''} cta={cta} button={button} contact={renderContactButton(false)} social={renderSocialRow('')} thumbs={thumbs} stat={stats[0]} statPath={statsPath && `${statsPath}.0`} countStat={countStats} services={tickerItems} rtl={rtl} noTrack={noTrack} {...own} />;
    }
    if (heroLayout === 'fan') {
      // LT-667: the site's own pictures, the hero's in the middle; the gallery's (else the products'), then the services'.
      // Its main button is never an outline or a bare word (heroes/buttons.ts), as in Erel's reference: a bare word beside
      // the outlined contact button read as the lesser one.
      const pictures = fanPictures(config.heroImageSrc, thumbs, thumbsOfProducts ? undefined : 'components.portfolio.items', (appointmentTypes ?? []).map((type) => type.image));
      // LT-758: its title keeps its own colours and entrance; only the rotating line goes under it (headline.ts).
      return <FanHero config={config} alt={businessName || ''} actions={buttons} social={renderSocialRow('justify-center')} pictures={pictures} stats={stats} statsPath={statsPath} countStats={countStats} stamp={decor === 'stamp' ? stampText : undefined} compact={(design?.sectionWidth ?? 'contained') !== 'wide'} cutout={cutout} rtl={rtl} noTrack={noTrack} still={still || editing || animLevel === 'none'} pace={animLevel === 'minimal' ? 0.25 : 1} rotateLine={own.rotateLine} />;
    }
    if (heroLayout === 'collage') {
      return <CollageHero config={config} alt={businessName || ''} actions={buttons} social={renderSocialRow('justify-center lg:justify-start')} thumbs={thumbs} thumbsPath={thumbsOfProducts ? undefined : 'components.portfolio.items'} stats={stats} statsPath={statsPath} countStats={countStats} item={itemVariants} container={containerVariants} {...own} />;
    }

    // ── Centered: image top-center, text below ────────────────────────────
    if (heroLayout === 'centered') {
      return (
        <motion.div
          className="flex flex-col items-center text-center gap-8 py-8"
          variants={containerVariants}
        >
          <motion.div className="max-w-xs sm:max-w-sm" variants={itemVariants}>
            {decor === 'monogram' ? (
              // LT-113 (Firm artboard) set the title's first letter in an
              // understated bordered box here, in place of a photo. Erel
              // (LT-496) did not like the letter: the site's own logo stands
              // in that thin frame now, as in the navbar; with none, or one
              // that fails to load, a ruled ornament.
              logo && !markFailed ? (
                <div className="w-24 h-24 sm:w-28 sm:h-28 mx-auto p-1.5 border border-primary-readable dark:border-primary-dark-readable" data-testid="hero-mark">
                  <img
                    {...ed('logoImageName', 'image')}
                    src={ImagesService.getInstance().getImage(logo)}
                    alt=""
                    onError={() => setMarkFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3 py-6" aria-hidden="true" data-testid="hero-ornament">
                  <span className="h-px w-12 bg-primary-readable dark:bg-primary-dark-readable opacity-60" />
                  <span className="w-2.5 h-2.5 rotate-45 border border-primary-readable dark:border-primary-dark-readable" />
                  <span className="h-px w-12 bg-primary-readable dark:bg-primary-dark-readable opacity-60" />
                </div>
              )
            ) : renderImage('w-48 h-48 sm:w-64 sm:h-64')}
          </motion.div>

          <motion.div className="max-w-2xl" variants={containerVariants}>
            <motion.h1
              className="text-5xl md:text-7xl font-bold text-light-text dark:text-dark-text mb-4 leading-tight"
              variants={itemVariants}
            >
              {titleText}
              <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText}</span>
            </motion.h1>
            {rotateBlock('mb-6')}
            <motion.p
              className="text-xl text-light-text/80 dark:text-dark-text/80 mb-8 max-w-xl mx-auto"
              variants={itemVariants}
            >
              <EditText path="components.hero.description">{config.description}</EditText>
            </motion.p>
            <motion.div className="flex flex-col sm:flex-row gap-4 justify-center" variants={itemVariants}>
              {renderBookButton(false)}
              {renderContactButton(false)}
            </motion.div>
          </motion.div>

          {renderSocialRow('justify-center mt-4')}
        </motion.div>
      );
    }

    // ── Poster-statement (LT-113): the Ink-artboard composition — no
    // image, a small label line, then the title stacked over an
    // outline-stroke subtitle. Pure type poster.
    if (heroLayout === 'poster-statement') {
      return (
        <motion.div className="py-10 md:py-16" variants={containerVariants}>
          <motion.div
            className={`text-xs md:text-sm font-semibold ${noTrack ? '' : 'tracking-[0.3em]'} text-light-text/60 dark:text-dark-text/60 uppercase`}
            variants={itemVariants}
          >
            <EditText path="components.hero.description">{config.description}</EditText>
          </motion.div>
          <motion.h1
            className="font-bold text-light-text dark:text-dark-text leading-none mt-6"
            variants={itemVariants}
          >
            {titleText}
          </motion.h1>
          {config.subtitle && (
            <motion.div
              // mt-8, not the old mt-2: both blocks are display type whose
              // glyphs overflow their own (sub-1) line boxes, so a 2-line
              // title's descenders printed straight through the echo's caps.
              className="mt-8"
              variants={itemVariants}
            >
              {/* .text-echo (index.css) owns the stroke, in both themes. It
                  used to be an inline `-webkit-text-stroke: 2px light-text`
                  with a `dark:` CLASS meant to recolor it — but an inline
                  style always beats a class, so the echo stayed near-black in
                  dark mode: an invisible headline on every dark-first vibe.
                  The class also carries the leading, which has to win over the
                  html[data-type-scale] h1 rule. */}
              <h1 className="text-echo font-bold">
                {subtitleText}
              </h1>
            </motion.div>
          )}
          {rotateBlock('mt-8')}
          <motion.div className="flex flex-row flex-wrap items-center gap-4 mt-10" variants={itemVariants}>
            {renderBookButton(false)}
            {renderContactButton(false)}
          </motion.div>
          <motion.div className="mt-10 pt-6 border-t border-light-text/15 dark:border-dark-text/15" variants={itemVariants}>
            {renderSocialRow('justify-start')}
          </motion.div>
        </motion.div>
      );
    }

    // ── Fullbleed (LT-113): the Lens-artboard composition — the image IS
    // the hero; title overlaid on its lower edge.
    if (heroLayout === 'fullbleed') {
      // LT-758: its subtitle stands above its title, so the words enter subtitle first.
      const fullWords = headlineText(true);
      return (
        <motion.div className="relative" variants={containerVariants}>
          <motion.div className="relative flex items-end justify-between gap-8 min-h-[max(60vh,24rem)] p-6 md:p-10 overflow-hidden" variants={itemVariants}>
            <img {...ed('components.hero.heroImageSrc', 'image')} {...HERO_IMAGE}
              src={ImagesService.getInstance().getImage(config.heroImageSrc)}
              alt={config.title}
              onError={handleWideImageError}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" aria-hidden="true" />
            <div className="relative min-w-0 text-white max-w-[70%]">
              <div className="text-xs tracking-[0.3em] uppercase text-white/70">{fullWords.subtitle ?? <EditText path="components.hero.subtitle">{config.subtitle}</EditText>}</div>
              <h1 className="font-bold leading-tight mt-2">{fullWords.title ?? <EditText path="components.hero.title">{config.title}</EditText>}</h1>
              {rotateBlock('mt-4')}
            </div>
            <div className="relative hidden md:block text-xs tracking-[0.3em] uppercase text-white/70 max-w-[25%] text-end">
              <EditText path="components.hero.description">{config.description}</EditText>
            </div>
          </motion.div>
          <motion.div className="flex flex-row flex-wrap items-center justify-between gap-4 mt-8" variants={itemVariants}>
            <div className="flex gap-4 flex-wrap">
              {renderBookButton(false)}
              {renderContactButton(false)}
            </div>
            {renderSocialRow('')}
          </motion.div>
        </motion.div>
      );
    }

    // ── Poster-split (LT-109): the Barber-artboard composition — poster
    // headline column beside a tall image block with a solid corner tag,
    // a rule row underneath. The vibe template, faithful to the canvas.
    if (heroLayout === 'poster-split') {
      return (
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 items-stretch gap-10 lg:gap-16"
          variants={containerVariants}
        >
          <motion.div className="flex flex-col justify-center py-6" variants={containerVariants}>
            <motion.h1
              className="font-bold text-light-text dark:text-dark-text leading-none"
              variants={itemVariants}
            >
              {titleText}
            </motion.h1>
            {config.subtitle && (
              <motion.div
                className="mt-4 text-2xl md:text-4xl font-bold text-primary-readable dark:text-primary-dark-readable"
                variants={itemVariants}
              >
                {subtitleText}
              </motion.div>
            )}
            {rotateBlock('mt-6')}
            <motion.p
              className="text-lg md:text-xl text-light-text/70 dark:text-dark-text/70 max-w-md mt-6"
              variants={itemVariants}
            >
              <EditText path="components.hero.description">{config.description}</EditText>
            </motion.p>
            <motion.div className="flex flex-row flex-wrap gap-4 mt-8" variants={itemVariants}>
              {renderBookButton(false)}
              {renderContactButton(false)}
            </motion.div>
            <motion.div
              className="mt-10 pt-6 border-t border-light-text/15 dark:border-dark-text/15"
              variants={itemVariants}
            >
              {renderSocialRow('justify-start')}
            </motion.div>
          </motion.div>

          {/* order-first: stacked on a phone the photo leads, the way it does
              in every other image layout here (split orders it up, image-right
              flips the column). Only poster-split still dropped it under the
              whole copy block, so the fold opened on text and the image was a
              scroll away. Desktop order is unchanged — md:order-none restores
              DOM order, and the seeded flip keeps its md:order-first. */}
          <motion.div className={`relative w-full max-w-md md:max-w-none mx-auto md:mx-0 order-first ${jitter?.flipPosterSplit ? 'md:order-first' : 'md:order-none'}`} variants={itemVariants}>
            <div className="relative h-full min-h-[22rem] md:min-h-[28rem]">
              <img {...ed('components.hero.heroImageSrc', 'image')} {...HERO_IMAGE}
                src={ImagesService.getInstance().getImage(config.heroImageSrc)}
                alt={config.title}
                data-cutout={cutout || undefined}
                onError={handleWideImageError}
                className={cutout ? `absolute inset-0 w-full h-full p-6 ${CUTOUT_CLASS}` : 'absolute inset-0 w-full h-full object-cover shadow-2xl'}
              />
              {config.subtitle && (
                <span className="absolute bottom-0 start-0 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark text-xs font-bold tracking-[0.2em] px-4 py-2 max-w-full">
                  <EditText path="components.hero.subtitle">{config.subtitle}</EditText>
                </span>
              )}
            </div>
          </motion.div>
        </motion.div>
      );
    }

    // ── Text-first (LT-093): centered copy, large image below ─────────────
    // The editorial-stack composition from the vibe canvas: the words lead,
    // then a wide image (arch treatment shines here) anchors the fold.
    if (heroLayout === 'text-first') {
      return (
        <motion.div
          className="flex flex-col items-center text-center gap-8 py-8"
          variants={containerVariants}
        >
          <motion.div className="max-w-3xl" variants={containerVariants}>
            <motion.h1
              className="text-5xl md:text-7xl font-bold text-light-text dark:text-dark-text mb-4 leading-tight"
              variants={itemVariants}
            >
              {titleText}
              <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText}</span>
            </motion.h1>
            {rotateBlock('mb-6')}
            <motion.p
              className="text-xl text-light-text/80 dark:text-dark-text/80 mb-8 max-w-xl mx-auto"
              variants={itemVariants}
            >
              <EditText path="components.hero.description">{config.description}</EditText>
            </motion.p>
            <motion.div className="flex flex-col sm:flex-row gap-4 justify-center" variants={itemVariants}>
              {renderBookButton(false)}
              {renderContactButton(false)}
            </motion.div>
          </motion.div>

          {/* order-first on a phone: stacked, "words then image" put the photo
              below the title, subtitle, paragraph AND both buttons, so the fold
              opened on text alone. Desktop keeps the editorial stack — the copy
              leads and the wide image anchors the fold (md:order-none). */}
          <motion.div className="w-full max-w-md sm:max-w-lg md:max-w-xl mt-2 order-first md:order-none" variants={itemVariants}>
            {renderImage('w-full aspect-[4/3]')}
          </motion.div>

          {renderSocialRow('justify-center')}
        </motion.div>
      );
    }

    // ── Split: text column | image column ─────────────────────────────────
    if (heroLayout === 'split') {
      return (
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 items-center gap-10 lg:gap-20"
          variants={containerVariants}
        >
          {/* Image — sits on top on mobile, right column on desktop. Capped +
              centered so it never fills the whole column and crowds the text. */}
          <motion.div
            className="order-1 md:order-2 w-full max-w-xs sm:max-w-sm md:max-w-md mx-auto"
            variants={itemVariants}
          >
            {renderImage('w-full aspect-[4/5]')}
          </motion.div>

          <motion.div
            className="order-2 md:order-1 flex flex-col gap-6 text-center md:text-start"
            variants={containerVariants}
          >
            <motion.h1
              className="text-5xl md:text-6xl font-bold text-light-text dark:text-dark-text leading-tight"
              variants={itemVariants}
            >
              {titleText}
              <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText}</span>
            </motion.h1>
            {rotateBlock()}
            <motion.p
              className="text-xl text-light-text/80 dark:text-dark-text/80"
              variants={itemVariants}
            >
              <EditText path="components.hero.description">{config.description}</EditText>
            </motion.p>
            <motion.div className="flex flex-row gap-4 flex-wrap justify-center md:justify-start" variants={itemVariants}>
              {renderBookButton(false)}
              {renderContactButton(false)}
            </motion.div>
            {renderSocialRow('mt-2 justify-center md:justify-start')}
          </motion.div>
        </motion.div>
      );
    }

    // ── Image-right (default) ─────────────────────────────────────────────
    return (
      <div className="flex flex-col-reverse md:flex-row items-center justify-between gap-6 lg:gap-12">
        <motion.div className="flex-1 text-center md:text-right" variants={containerVariants}>
          <div className="hidden md:block">
            <motion.h1
              className="text-5xl md:text-7xl font-bold text-light-text dark:text-dark-text mb-4 lg:mb-8 leading-tight"
              variants={itemVariants}
            >
              {titleText}
              <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText}</span>
            </motion.h1>
            {rotateBlock('mb-6 lg:mb-10')}
            <motion.p
              className={`text-xl text-light-text/80 dark:text-dark-text/80 mb-6 lg:mb-12 max-w-2xl ${language === 'he' || language === 'ar' ? 'md:me-0 md:ms-auto md:text-right' : 'md:ms-0 md:me-auto md:text-left'}`}
              variants={itemVariants}
            >
              <EditText path="components.hero.description">{config.description}</EditText>
            </motion.p>
            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center md:justify-end"
              variants={itemVariants}
              role="group"
              aria-label={t('common.actions', { defaultValue: 'Actions' })}
            >
              {renderBookButton(false)}
              {renderContactButton(false)}
            </motion.div>
          </div>
        </motion.div>

        <motion.div className="flex-1 relative w-full md:w-auto pt-6 md:pt-0" variants={itemVariants}>
          <div className="max-w-[12.5rem] sm:max-w-[13.75rem] md:max-w-none mx-auto">
            {renderImage('w-full aspect-square')}
          </div>

          {/* Mobile content — below image */}
          <div className="md:hidden mt-6 text-center px-4">
            <motion.div variants={itemVariants} className="space-y-6 mb-8">
              <motion.h1
                className="text-4xl font-bold text-light-text dark:text-dark-text leading-tight"
                variants={itemVariants}
              >
                {titleText}
                <span className="block text-primary-readable dark:text-primary-dark-readable">{subtitleText}</span>
              </motion.h1>
              {rotateBlock()}
              <motion.p
                className="text-lg text-light-text/80 dark:text-dark-text/80 mx-auto"
                variants={itemVariants}
              >
                <EditText path="components.hero.description">{config.description}</EditText>
              </motion.p>
            </motion.div>
            {renderBookButton(true)}
          </div>
        </motion.div>
      </div>
    );
  };

  return (
    <>
      <section
        ref={vantaRef}
        id="home"
        // LT-531: the expand hero's stage is sticky, so this box must not clip it.
        className={`min-h-screen relative ${phoneCentred ? 'max-md:flex max-md:flex-col max-md:justify-center ' : ''}${heroLayout === 'expand' ? '' : 'overflow-hidden'} bg-light-bg dark:bg-dark-bg transition-colors duration-300`}
        // The business's own name (it announced "Welcome to StyleTime", the
        // product's old name, on every site).
        aria-label={businessName ? t('hero.welcome_label', { name: businessName }) : undefined}
      >
        {/* Text-protection veil over the Vanta background (LT-060). The
            animation is painted with palette colors, so any text — especially
            primary-colored text — can dissolve into it. A half-strength wash
            of the page background restores a predictable backdrop while
            keeping the animation visible as texture, and it makes the
            readable-primary contrast math meaningful here. Vanta injects its
            canvas as the section's first child, so this sibling paints above
            the canvas and below the content. */}
        {!full && decor === 'metal' && (
          <Suspense fallback={null}>
            <MetalRibbons color={accent ?? '#d8dade'} dark={isDarkMode} still={still || editing} rtl={rtl} />
          </Suspense>
        )}
        {!full && decor !== 'sonar' && decor !== 'paths' && !PATTERN_DECORS.has(decor) && <div className={`absolute inset-0 ${decor === 'metal' ? 'bg-light-bg/20 dark:bg-dark-bg/20' : 'bg-light-bg/50 dark:bg-dark-bg/55'} pointer-events-none`} aria-hidden="true" />}
        {!full && decor === 'sonar' && <SonarField color={accent ?? '#7a5cff'} still={still || editing} />}
        {/* LT-758: the flowing lines and the still patterns, each giving way where the words stand. */}
        {!full && decor === 'paths' && <HeroPaths still={still || editing} rtl={rtl} />}
        {!full && PATTERN_DECORS.has(decor) && <HeroPattern kind={decor as PatternKind} />}

        {/* Vibe signature decorations (LT-107, from the LT-092 canvas). All
            static and aria-hidden — identity, not content.
            z-10 because they are drawn ON the fold, not under it: these are
            siblings that precede the content container, so without it the
            hero image simply painted over them — a stamp or sun sliced in
            half by the photo's edge. */}
        {/* LT-667: the fan's title is centred and wide: its stamp is a pill above it, not this seal in the corner. */}
        {!full && decor === 'stamp' && stampText && heroLayout !== 'fan' && (
          <div
            className={`hidden md:flex absolute z-10 top-24 ${decorStart ? 'start-10 lg:start-20' : 'end-10 lg:end-20'} w-28 h-28 rounded-full border-2 border-primary-readable dark:border-primary-dark-readable items-center justify-center -rotate-12 pointer-events-none`}
            aria-hidden="true"
          >
            <div className="w-[5.5rem] h-[5.5rem] rounded-full border border-primary-readable/60 dark:border-primary-dark-readable/60 flex items-center justify-center p-2">
              <span className={`${stampText.length > 20 ? 'text-[9px] tracking-wide' : 'text-[11px] tracking-widest'} font-bold text-center leading-tight text-primary-readable dark:text-primary-dark-readable`}>
                <EditText path="components.hero.stamp">{stampText}</EditText>
              </span>
            </div>
          </div>
        )}
        {!full && decor === 'confetti' && (
          <div className="absolute inset-0 z-10 pointer-events-none" aria-hidden="true">
            <span className="absolute top-[14%] start-[12%] w-3 h-3 rounded-full bg-primary/70 dark:bg-primary-dark/70" />
            <span className="absolute top-[26%] end-[9%] w-2 h-2 rounded-full bg-primary-dark/60 dark:bg-primary/60" />
            <span className="absolute top-[62%] start-[7%] w-2.5 h-2.5 rounded-full bg-primary/50 dark:bg-primary-dark/50" />
            <span className="absolute top-[10%] end-[28%] w-2 h-2 rounded-full bg-primary/40 dark:bg-primary-dark/40" />
            <span className="absolute bottom-[18%] end-[14%] w-3 h-3 rounded-full bg-primary-dark/50 dark:bg-primary/50" />
            <span className="absolute bottom-[30%] start-[22%] w-2 h-2 rounded-full bg-primary/60 dark:bg-primary-dark/60" />
          </div>
        )}
        {!full && decor === 'sun' && (
          <svg
            viewBox="0 0 40 40"
            className={`hidden md:block absolute z-10 top-24 ${decorStart ? 'start-12 lg:start-24' : 'end-12 lg:end-24'} w-14 h-14 text-primary-readable dark:text-primary-dark-readable pointer-events-none`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="8" />
            <path d="M20 4v5M20 31v5M4 20h5M31 20h5M8.7 8.7l3.5 3.5M27.8 27.8l3.5 3.5M31.3 8.7l-3.5 3.5M12.2 27.8l-3.5 3.5" />
          </svg>
        )}

        {full ? (
          <motion.div initial="hidden" animate="visible" variants={containerVariants}>{renderContent()}</motion.div>
        ) : <motion.div
          // Starts below the fixed navbar whatever its height (LT-163). The
          // offsets over the bar keep desktop where it was for the common
          // 72px bar (72 + 56 = the old 128px); the fallback is the tallest
          // common bar, for the first paint before the navbar has measured.
          className="container mx-auto px-4 pt-[calc(var(--nav-offset,5.5rem)_+_1.5rem)] md:pt-[calc(var(--nav-offset,5.5rem)_+_2rem)] lg:pt-[calc(var(--nav-offset,5.5rem)_+_3.5rem)] pb-20 relative"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          {renderContent()}

          {/* Social links for image-right layout (centered/split embed them inline) */}
          {heroLayout === 'image-right' && socialLinks.length > 0 && (
            <motion.div
              className="mt-12 flex flex-wrap justify-center gap-4 px-4 sm:px-0"
              variants={itemVariants}
            >
              {socialLinks.map((s, i) => (
                <motion.button
                  key={i}
                  onClick={s.onClick || (() => openExternal(s.href))}
                  aria-label={s.label}
                  className={`p-3 rounded-xl transition-colors ${s.color}`}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {typeof s.icon === 'function' ? <s.icon /> : <s.icon className="h-6 w-6" aria-hidden="true" />}
                </motion.button>
              ))}
            </motion.div>
          )}
        </motion.div>}

        {/* Repeating-text strip (LT-107): the industrial ticker / electric
            marquee band along the hero's bottom edge. It lists what the
            business actually sells (LT-117) — the same services the ledger
            and the booking form use — and rolls continuously in the reading
            direction (LT-164), so a long Hebrew menu is never cut at the
            phone's edge. */}
        {!full && (decor === 'ticker' || decor === 'marquee') && (
          <MarqueeStrip
            items={tickerSource}
            className={`absolute bottom-0 inset-x-0 py-2 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark select-none ${decor === 'marquee' ? `font-bold uppercase italic ${noTrack ? '' : 'tracking-widest'} text-sm` : `${noTrack ? '' : 'tracking-[0.25em]'} text-xs font-semibold`}`}
          />
        )}
      </section>

      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        contactLink={modalType === 'whatsapp' && waHref
          ? waHref
          : telHref(phone)}
        type={modalType}
      />
    </>
  );
};

export default Hero;
