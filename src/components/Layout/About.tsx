import React from 'react';
import {
  Star,
  Award,
  Users,
  Sparkles,
  Hand,
  Shield,
  CheckCircle,
  Smile,
  Rocket,
  Globe,
  Calendar,
  Settings,
  Bell,
  Heart,
  MapPin,
  Phone,
  Mail,
  Clock,
  Instagram,
  Facebook
} from "lucide-react";
import { motion, type Variants } from 'framer-motion';
import { revealVariants } from '../../services/reveal';
import { useEditAttrs } from '../../services/editMode';
import EditText from '../EditText';
import type { RevealStyle } from '../../models/DesignConfig';
import { useLanguage } from '../../contexts/LanguageContext';
import { ContactModal } from '../ContactModal';
import { useContactHandler } from '../../hooks/useContactHandler';
import { AboutConfig } from '../../models/AboutConfig';
import { AboutLayout, FeatureStyle, SectionHeader } from '../../models/DesignConfig';
import SectionHeading from './SectionHeading';
import type { HeadingScale } from '../../services/artDirection';
import { Social } from '../../models/Social';
import { displayPhone, telHref, whatsAppHref } from '../../utils/phone';
import { formatsForPhone } from '../../utils/siteFormats';
import { safeHttpUrl, openExternal } from '../../utils/safeUrl';
import { googleMapsHref } from '../../utils/navigation';
import WazeLink from '../WazeLink';
import { part } from '../../designs/parts';
import { MAX_CARDS, MIN_CARDS } from './deal';
import { canFan } from './fanned';

// LT-603: the stack of pictures (LT-588) comes in its own part.
const FeatureStack = part('featureStack', (m) => m.default);
// LT-744: the highlights dealt like cards as the page scrolls (Erel's card deal).
const FeatureDeal = part('featureDeal', (m) => m.default);
// LT-758 (round 4, Erel's picks): cards that turn over, tiles that tilt toward a mouse, pictures fanned.
const FeatureFlip = part('featureFlip', (m) => m.default);
const FeatureTilt = part('featureTilt', (m) => m.default);
const FeatureFan = part('featureFan', (m) => m.default);

// Feature icons are stored in the config by name. LT-670: MapPin, Phone and Mail
// too - the AI's lists have always offered them, and a highlight about the
// place or about getting in touch drew the fallback star.
export const FEATURE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Star, Award, Users, Shield, CheckCircle, Smile, Rocket, Globe,
  Calendar, Settings, Bell, Heart, Sparkles, Hand, Clock, MapPin, Phone, Mail,
};

interface WebsiteConfig {
  // Optional throughout: a business may have no premises, and the API stores
  // an address only when it carries real values.
  address?: {
    state?: string;
    city?: string;
    street?: string;
    other?: string;
  };
  contact: {
    phone: string;
    mail: string;
  };
  social: Social;
  workingDays: (string | null)[];
}

export type AboutPart = 'intro' | 'features' | 'visit';

interface AboutProps {
  config: AboutConfig;
  websiteConfig: WebsiteConfig;
  layout?: AboutLayout;
  /** Seeded per-site (LT-053): mirrors the split layout's columns. */
  flipSplit?: boolean;
  /** LT-107 vibe signature: how features are marked (icons is legacy). */
  featureStyle?: FeatureStyle;
  /** LT-115 page-rhythm chrome + this section's 1-based position. */
  header?: SectionHeader;
  /** LT-131: per-section heading scale (seeded). */
  headerScale?: HeadingScale;
  /** LT-131: vibe sites with a contact section drop the visit card here —
   *  it repeated the same block on every page. */
  showVisit?: boolean;
  /** LT-133: which parts this instance renders — the composer places intro,
   *  features and the visit card as separate blocks. Unset = all (legacy). */
  parts?: AboutPart[];
  /** LT-133: section id, so split parts don't repeat #about. */
  sectionId?: string;
  /** LT-126: per-site motion profile. */
  reveal?: RevealStyle;
  /** LT-115: painted background tone — the seeded order shuffle keeps tones
   *  position-stable, so a reordered About may paint 'bg'. Default = legacy. */
  tone?: 'bg' | 'surface';
  /** LT-588: the site's pictures, for highlights that show one each and have none of their own (the stack; LT-758 the fan). */
  pictures?: string[];
  /** LT-744: the dealt cards' line (the features block's own title) and where the editor finds it. */
  featuresTitle?: string;
  featuresTitlePath?: string;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
/** LT-583: the orbs in as many columns as fill their rows. */
const ORB_COLUMNS: Record<number, string> = { 1: '', 2: 'md:grid-cols-2', 4: 'md:grid-cols-2 lg:grid-cols-4' };
/**
 * The medallion on the section's own colour, its ring a step out (a shadow, so
 * it stays round on browsers whose outlines are square) and a soft shade of the
 * text colour inside, as the reference's.
 */
const ORB_TONE: Record<'bg' | 'surface', string> = {
  bg: 'bg-light-bg dark:bg-dark-bg [--orb-gap:rgb(var(--color-light-bg))] dark:[--orb-gap:rgb(var(--color-dark-bg))] [--orb-ring:rgb(var(--color-light-text)_/_.18)] dark:[--orb-ring:rgb(var(--color-dark-text)_/_.22)] [--orb-glow:var(--color-light-text)] dark:[--orb-glow:var(--color-dark-text)]',
  surface: 'bg-light-surface dark:bg-dark-surface [--orb-gap:rgb(var(--color-light-surface))] dark:[--orb-gap:rgb(var(--color-dark-surface))] [--orb-ring:rgb(var(--color-light-text)_/_.18)] dark:[--orb-ring:rgb(var(--color-dark-text)_/_.22)] [--orb-glow:var(--color-light-text)] dark:[--orb-glow:var(--color-dark-text)]',
};

const About: React.FC<AboutProps> = ({ config, websiteConfig, layout = 'cards', flipSplit = false, featureStyle = 'icons', header, headerScale, showVisit = true, tone = 'surface', reveal, parts, sectionId = 'about', pictures = [], featuresTitle, featuresTitlePath }) => {
  const ed = useEditAttrs();
  const showPart = (p: AboutPart) => !parts || parts.includes(p);
  const visitOn = showVisit && showPart('visit');
  const { t, language } = useLanguage();
  const { isModalOpen, setIsModalOpen, modalType, handleContactClick } = useContactHandler();
  // LT-702: one helper for every site's hours (Hebrew keeps the raw 24h
  // ranges, an American site the 12-hour clock in every language).
  const formats = formatsForPhone(websiteConfig.contact.phone, language);
  const formatWorkingHours = () => {
    return websiteConfig.workingDays
      .map((hours, index) => ({
        day: t(`day.${index}`),
        hours: formats.hours(hours, language === 'he') ?? t('time.closed'),
      }))
      .filter(schedule => schedule.hours !== t('time.closed'));
  };

  // See Contact.tsx — address and each of its parts are optional.
  const getFullAddress = () => {
    const a = websiteConfig.address;
    if (!a) return '';
    return [a.street, a.other, a.city, a.state]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ');
  };

  // See Contact.tsx — the one-line join runs long, so the card shows premises
  // details and city+state on separate lines; the join still feeds the maps link.
  const addressLines = websiteConfig.address
    ? [
      [websiteConfig.address.street, websiteConfig.address.other].map((part) => part?.trim()).filter(Boolean).join(', '),
      [websiteConfig.address.city, websiteConfig.address.state].map((part) => part?.trim()).filter(Boolean).join(', ')
    ].filter(Boolean)
    : [];

  // A landline has no WhatsApp (LT-404): no chat button for it.
  const waHref = whatsAppHref(websiteConfig.contact.phone);
  // LT-724: a site may have no phone; then no call button and no phone card.
  const hasPhone = !!websiteConfig.contact.phone?.trim();

  // Owner links, http(s) only (LT-315): the model drops the rest, and this is
  // where a link becomes clickable, so it is checked again here.
  const socialLinks = [
    waHref && {
      icon: () => (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      ),
      onClick: () => handleContactClick('whatsapp', waHref),
      color: 'bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366] hover:text-white dark:hover:text-white',
      label: t('contact.option.whatsapp')
    },
    safeHttpUrl(websiteConfig.social.instagram) && {
      icon: Instagram,
      href: safeHttpUrl(websiteConfig.social.instagram),
      color: 'bg-[#F77EB9]/10 text-[#F77EB9] hover:bg-[#F77EB9] hover:text-white dark:hover:text-white',
      label: t('footer.social.follow.instagram')
    },
    safeHttpUrl(websiteConfig.social.tiktok) && {
      icon: () => (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-6 w-6"
          aria-hidden="true"
        >
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      ),
      href: safeHttpUrl(websiteConfig.social.tiktok),
      color: 'bg-[#000000]/5 text-black hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
      label: t('footer.social.follow.tiktok')
    },
    safeHttpUrl(websiteConfig.social.facebook) && {
      icon: Facebook,
      href: safeHttpUrl(websiteConfig.social.facebook),
      color: 'bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2] hover:text-white dark:hover:text-white',
      label: t('footer.social.follow.facebook')
    },
    safeHttpUrl(websiteConfig.social.x) && {
      icon: () => (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
      href: safeHttpUrl(websiteConfig.social.x),
      color: 'bg-[#000000]/5 text-black hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
      label: t('footer.social.follow.x')
    },
    hasPhone && {
      icon: Phone,
      onClick: () => handleContactClick('phone', telHref(websiteConfig.contact.phone)),
      color: 'bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981] hover:text-white dark:hover:text-white',
      label: t('contact.option.call')
    }
  ].filter(Boolean);

  const fullAddress = getFullAddress();
  const hours = formatWorkingHours();

  const contactInfo = [
    // Location card only when there is an address to point at.
    ...(fullAddress ? [{
      icon: MapPin,
      title: t('about.location'),
      content: fullAddress,
      action: googleMapsHref(fullAddress),
      isLink: true,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    }] : []),
    ...(hasPhone ? [{
      icon: Phone,
      title: t('about.phone'),
      content: displayPhone(websiteConfig.contact.phone),
      action: () => handleContactClick('phone', telHref(websiteConfig.contact.phone)),
      isLink: false,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    }] : []),
    {
      icon: Mail,
      title: t('about.email'),
      content: websiteConfig.contact.mail,
      action: `mailto:${websiteConfig.contact.mail}`,
      isLink: true,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    },
    // LT-279: an hours card only when some day is open - an event's page
    // or a landing page has no opening hours, and an empty card is a hole.
    ...(hours.length ? [{
      icon: Clock,
      title: t('about.hours'),
      content: hours,
      isLink: false,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark',
      isHours: true
    }] : [])
  ];

  const { container: containerVariants, item: itemVariants } = revealVariants(reveal, {
    container: {
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: {
          staggerChildren: 0.2
        }
      }
    },
    item: {
      hidden: { y: 20, opacity: 0 },
      visible: {
        y: 0,
        opacity: 1
      }
    },
  });

  // ── Building blocks recomposed by the aboutLayout token ───────────────────

  const paragraphs = (extraClass = 'max-w-3xl mx-auto text-center mb-20') => !showPart('intro') ? null : (
    <motion.div className={extraClass} variants={itemVariants}>
      <p className="text-xl text-light-text dark:text-dark-text leading-relaxed mb-8">
        <EditText path="components.about.paragraphs.intro">{config.paragraphs.intro}</EditText>
      </p>
      <p className="text-lg text-light-text/80 dark:text-dark-text/80 leading-relaxed">
        <EditText path="components.about.paragraphs.mission">{config.paragraphs.mission}</EditText>
      </p>
    </motion.div>
  );

  // 'cards': the tilted-card grid.
  // LT-107: numbered / roman markers replace the icon inside each feature
  // block builder — the ledger look (industrial) and the classical practice
  // list (heritage) from the vibe canvas.
  // LT-758 (round 4): the mark's text alone, for the looks that draw it themselves (none with icons).
  const markText = (index: number): string | undefined => (featureStyle === 'icons' ? undefined
    : featureStyle === 'roman' ? (ROMAN_NUMERALS[index] ?? String(index + 1)) : String(index + 1).padStart(2, '0'));
  const featureMark = (index: number, sizeClass: string) => (
    <span
      className={`font-bold tracking-widest text-primary-readable dark:text-primary-dark-readable ${sizeClass}`}
      aria-hidden="true"
    >
      {featureStyle === 'roman' ? (ROMAN_NUMERALS[index] ?? String(index + 1)) : String(index + 1).padStart(2, '0')}
    </span>
  );

  const featureTiles = !showPart('features') ? null : (
    <motion.div className="grid md:grid-cols-3 gap-12 mb-20" variants={containerVariants}>
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        return (
          <motion.div
            key={index}
            className="group relative h-full"
            variants={itemVariants}
            whileHover={{ scale: 1.05 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <div className="absolute inset-0 bg-primary/10 dark:bg-primary-dark/10 rounded-design transform -rotate-6 group-hover:rotate-0 transition-transform"></div>
            <div className="card-design relative p-8 h-full flex flex-col">
              <div className="w-16 h-16 mx-auto mb-6 bg-primary/10 dark:bg-primary-dark/10 rounded-design-sm flex items-center justify-center transform group-hover:scale-110 transition-transform">
                {featureStyle === 'icons'
                  ? <Icon className="h-8 w-8 text-primary dark:text-primary-dark" />
                  : featureMark(index, 'text-2xl')}
              </div>
              <h3 {...ed(`components.about.features.${index}.title`)} className="text-xl font-semibold mb-4 text-light-text dark:text-dark-text text-center">{feature.title}</h3>
              <p {...ed(`components.about.features.${index}.description`)} className="text-light-text/80 dark:text-dark-text/80 text-center flex-grow">{feature.description}</p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );

  // 'band': borderless, cardless feature strip — quiet layouts (luxe, minimal).
  const featureBand = !showPart('features') ? null : (
    <motion.div
      className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8 mb-20 max-w-4xl mx-auto"
      variants={containerVariants}
    >
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        return (
          <motion.div key={index} className="flex flex-col items-center text-center px-2" variants={itemVariants}>
            {featureStyle === 'icons'
              ? <Icon className="h-8 w-8 text-primary dark:text-primary-dark mb-4" />
              : <span className="mb-4">{featureMark(index, 'text-3xl')}</span>}
            <h3 {...ed(`components.about.features.${index}.title`)} className="text-xl font-semibold mb-2 text-light-text dark:text-dark-text">{feature.title}</h3>
            <p {...ed(`components.about.features.${index}.description`)} className="text-light-text/80 dark:text-dark-text/80">{feature.description}</p>
          </motion.div>
        );
      })}
    </motion.div>
  );

  // LT-530 'bento': uneven tiles, the first in the site's colour (21st.dev
  // "Feature Section with Bento Grid"). Wide tiles fall so that every row fills.
  const bentoSpan = (index: number, count: number): string => {
    if (count === 3 && index === 2) return 'sm:col-span-2 lg:col-span-3';
    return index % 4 === 0 || index % 4 === 3 ? 'sm:col-span-2' : '';
  };
  const featureBento = !showPart('features') ? null : (
    <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-20" variants={containerVariants}>
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        const filled = index === 0;
        return (
          <motion.div
            key={index}
            className={`rounded-design p-6 md:p-8 flex flex-col justify-between gap-10 min-h-[15rem] ${bentoSpan(index, config.features.length)} ${filled ? 'bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark' : 'bg-primary/10 dark:bg-primary-dark/15 text-light-text dark:text-dark-text'}`}
            variants={itemVariants}
          >
            {featureStyle === 'icons'
              ? <Icon className={`h-9 w-9 ${filled ? '' : 'text-primary dark:text-primary-dark'}`} aria-hidden="true" />
              : <span className="font-bold text-2xl leading-none" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
            <div>
              <h3 {...ed(`components.about.features.${index}.title`)} className="text-2xl font-semibold mb-2">{feature.title}</h3>
              <p {...ed(`components.about.features.${index}.description`)} className={filled ? 'opacity-90' : 'text-light-text/80 dark:text-dark-text/80'}>{feature.description}</p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );

  // 'split': features as compact icon rows beside the text column.
  const featureRows = !showPart('features') ? null : (
    <motion.div className="space-y-8" variants={containerVariants}>
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        return (
          <motion.div key={index} className="flex items-start gap-5" variants={itemVariants}>
            <div className="w-12 h-12 shrink-0 bg-primary/10 dark:bg-primary-dark/10 rounded-design-sm flex items-center justify-center">
              {featureStyle === 'icons'
                ? <Icon className="h-6 w-6 text-primary dark:text-primary-dark" />
                : featureMark(index, 'text-lg')}
            </div>
            <div>
              <h3 {...ed(`components.about.features.${index}.title`)} className="text-lg font-semibold mb-1 text-light-text dark:text-dark-text">{feature.title}</h3>
              <p {...ed(`components.about.features.${index}.description`)} className="text-light-text/80 dark:text-dark-text/80">{feature.description}</p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );


  // ── LT-126 structural layouts ─────────────────────────────────────────────
  // 'wall': the features as a typographic wall — display-size titles in
  // ruled columns, no tiles, no icons.
  const featureWall = !showPart('features') ? null : (
    <motion.div className="grid md:grid-cols-3 mb-20" variants={containerVariants}>
      {config.features.map((feature, index) => (
        <motion.div
          key={index}
          className={`py-8 md:py-2 md:px-8 md:first:ps-0 md:last:pe-0 ${index > 0 ? 'border-t md:border-t-0 md:border-s border-light-text/15 dark:border-dark-text/15' : ''}`}
          variants={itemVariants}
        >
          <div className="mb-4">{featureMark(index, 'text-sm')}</div>
          <h3 {...ed(`components.about.features.${index}.title`)} className="font-bold leading-tight text-light-text dark:text-dark-text" style={{ fontSize: 'clamp(1.75rem, 3vw, 2.75rem)' }}>{feature.title}</h3>
          <p {...ed(`components.about.features.${index}.description`)} className="mt-4 text-light-text/80 dark:text-dark-text/80">{feature.description}</p>
        </motion.div>
      ))}
    </motion.div>
  );

  // 'timeline': a numbered vertical rail beside the (pinned) intro.
  const featureRail = !showPart('features') ? null : (
    <motion.ol className="relative border-s-2 border-primary/30 dark:border-primary-dark/30 ms-5 space-y-12" variants={containerVariants}>
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        return (
          <motion.li key={index} className="relative ps-10" variants={itemVariants}>
            <span
              className="absolute -start-[1.3rem] top-0 w-10 h-10 rounded-full bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark flex items-center justify-center font-bold"
              aria-hidden="true"
            >
              {featureStyle === 'icons' ? <Icon className="h-5 w-5" /> : String(index + 1)}
            </span>
            <h3 {...ed(`components.about.features.${index}.title`)} className="text-xl font-semibold mb-2 text-light-text dark:text-dark-text">{feature.title}</h3>
            <p {...ed(`components.about.features.${index}.description`)} className="text-light-text/80 dark:text-dark-text/80">{feature.description}</p>
          </motion.li>
        );
      })}
    </motion.ol>
  );

  // 'sticky': stacked ruled rows with big index numbers, the intro pinned
  // beside them while they scroll.
  const featureRowsBig = !showPart('features') ? null : (
    <motion.div className="divide-y divide-light-text/15 dark:divide-dark-text/15 border-y border-light-text/15 dark:border-dark-text/15" variants={containerVariants}>
      {config.features.map((feature, index) => (
        <motion.div key={index} className="grid grid-cols-[4rem_1fr] gap-4 py-8" variants={itemVariants}>
          <span className="font-bold text-4xl leading-none text-primary-readable dark:text-primary-dark-readable" aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div>
            <h3 {...ed(`components.about.features.${index}.title`)} className="text-2xl font-semibold mb-2 text-light-text dark:text-dark-text">{feature.title}</h3>
            <p {...ed(`components.about.features.${index}.description`)} className="text-light-text/80 dark:text-dark-text/80">{feature.description}</p>
          </div>
        </motion.div>
      ))}
    </motion.div>
  );

  // LT-583 'orbs' (atelier's own, from Erel's 21st.dev "Feature 7"): each
  // highlight under a round medallion, a ring around it a step out and a soft
  // glow inside; the first one's rim is dashed. Still, apart from the
  // section's one entrance.
  const featureOrbs = !showPart('features') ? null : (
    <motion.div className={`grid grid-cols-1 gap-3 mb-20 mx-auto max-w-6xl ${ORB_COLUMNS[config.features.length] ?? 'md:grid-cols-3'}`} variants={containerVariants as Variants}>
      {config.features.map((feature, index) => {
        const Icon = FEATURE_ICONS[feature.icon] ?? Star;
        return (
          <motion.div
            key={index}
            className="relative flex flex-col items-center gap-6 overflow-hidden rounded-design border border-light-text/15 dark:border-dark-text/15 px-8 pb-8 pt-10 text-center"
            variants={itemVariants as Variants}
          >
            <div
              className={`relative mx-auto flex h-32 w-32 items-center justify-center rounded-full border-light-text/20 dark:border-dark-text/20 ${index === 0 ? 'border-4 border-dashed' : 'border'} ${ORB_TONE[tone]}`}
              style={{ boxShadow: '0 0 0 4px var(--orb-gap), 0 0 0 5px var(--orb-ring), 0 1px 2px rgba(0,0,0,.06)' }}
              aria-hidden="true"
            >
              <span className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle, rgb(var(--orb-glow) / .16) 0%, rgb(var(--orb-glow) / .04) 45%, transparent 72%)', transform: 'scale(1.2)' }} />
              {featureStyle === 'icons'
                ? <Icon className="relative h-12 w-12 text-primary dark:text-primary-dark" />
                : <span className="relative">{featureMark(index, 'text-3xl')}</span>}
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 {...ed(`components.about.features.${index}.title`)} className="text-lg font-medium text-light-text dark:text-dark-text">{feature.title}</h3>
              <p {...ed(`components.about.features.${index}.description`)} className="text-sm leading-relaxed text-light-text/75 dark:text-dark-text/75">{feature.description}</p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );

  // The visit/contact card. `compact` narrows the info grid for half-width
  // placement in the split layout.
  const renderVisitCard = (compact = false) => (
    <motion.div
      className="relative"
      variants={itemVariants}
    >
      <div className={`card-design relative ${compact ? 'p-8' : 'p-12'}`}>
        <h3 className="text-3xl font-bold text-center mb-12 text-light-text dark:text-dark-text">
          {t('about.visit')}
          <div className="heading-accent mx-auto mt-4" aria-hidden="true"></div>
        </h3>

        <div className={`grid gap-8 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-4'}`}>
          {contactInfo.map((item, index) => (
            <motion.div
              key={index}
              className="h-full"
              variants={itemVariants}
            >
              <motion.div
                className="card-design h-full p-6 flex flex-col items-center text-center"
                whileHover={{
                  y: -5,
                  transition: { duration: 0.2 }
                }}
              >
                <motion.div
                  className={`w-12 h-12 ${item.color} rounded-design-sm flex items-center justify-center mb-4`}
                  whileHover={{ scale: 1.1 }}
                  transition={{ type: "spring", stiffness: 400 }}
                >
                  <item.icon className="h-6 w-6" />
                </motion.div>
                <h4 className="font-semibold mb-2 text-light-text dark:text-dark-text">{item.title}</h4>
                <div className="w-full min-w-0 flex-grow flex items-center justify-center">
                  {item.isHours ? (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-light-text/80 dark:text-dark-text/80">
                      {item.content.map((schedule: { day: string; hours: string }, idx: number) => (
                        <div key={idx} className="flex flex-col">
                          <div className="font-medium">{schedule.day}</div>
                          <div>{schedule.hours}</div>
                        </div>
                      ))}
                    </div>
                  ) : item.isLink ? (
                    <div className="flex max-w-full flex-col items-center gap-3">
                      <a
                        href={item.action as string}
                        className="max-w-full break-words text-light-text/80 dark:text-dark-text/80 hover:text-primary dark:hover:text-primary-dark transition-colors"
                        target={item.icon === MapPin ? "_blank" : undefined}
                        rel={item.icon === MapPin ? "noopener noreferrer" : undefined}
                      >
                        {item.icon === MapPin && addressLines.length > 1
                          ? addressLines.map((line) => (
                            <span key={line} className="block">{line}</span>
                          ))
                          : item.content}
                      </a>
                      {item.icon === MapPin && fullAddress && <WazeLink address={fullAddress} />}
                    </div>
                  ) : (
                    <button
                      onClick={item.action}
                      className="max-w-full break-words text-light-text/80 dark:text-dark-text/80 hover:text-primary dark:hover:text-primary-dark transition-colors"
                    >
                      {item.content}
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          ))}
        </div>

        {socialLinks.length > 0 && (
          <div className="mt-12 flex flex-wrap justify-center gap-4">
            {socialLinks.map((social, index) => (
              <motion.button
                key={index}
                onClick={social.onClick || (() => openExternal(social.href))}
                aria-label={social.label}
                className={`p-3 rounded-xl transition-colors ${social.color}`}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
              >
                {typeof social.icon === 'function' ?
                  <social.icon /> :
                  <social.icon className="h-6 w-6" aria-hidden="true" />
                }
              </motion.button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );

  return (
    <>
      <section id={sectionId} className={`section-y ${tone === 'bg' ? 'bg-light-bg dark:bg-dark-bg' : 'bg-light-surface dark:bg-dark-surface'} transition-colors duration-300`}>
        <motion.div
          className="container mx-auto px-4"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={containerVariants}
        >
          {showPart('intro') && <motion.div variants={itemVariants}>
            <SectionHeading titlePath="components.about.title" descriptionPath="components.about.description"
              title={config.title}
              description={config.description}
              variant={header} scale={headerScale}
              mb="mb-20"
              descClass="text-xl text-light-text/80 dark:text-dark-text/80"
            />
          </motion.div>}

          {layout === 'wall' ? (
            <>
              {showPart('intro') && <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 mb-16">
                <motion.p className="text-2xl md:text-3xl leading-snug text-light-text dark:text-dark-text" variants={itemVariants}>
                  <EditText path="components.about.paragraphs.intro">{config.paragraphs.intro}</EditText>
                </motion.p>
                <motion.p className="text-lg text-light-text/80 dark:text-dark-text/80 leading-loose" variants={itemVariants}>
                  <EditText path="components.about.paragraphs.mission">{config.paragraphs.mission}</EditText>
                </motion.p>
              </div>}
              {featureWall}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'bento' ? (
            <>
              {paragraphs()}
              {featureBento}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'orbs' ? (
            <>
              {paragraphs()}
              {featureOrbs}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'stack' ? (
            <>
              {paragraphs()}
              {showPart('features') && <FeatureStack features={config.features} pictures={pictures} tone={tone} />}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'deal' ? (
            // LT-744: three highlights or more are dealt (six at most); fewer stand as the tiles.
            <>
              {paragraphs()}
              {showPart('features') && (config.features.length >= MIN_CARDS ? (
                <FeatureDeal
                  features={config.features.slice(0, MAX_CARDS).map((f) => ({ title: f.title, description: f.description, image: f.image, Icon: FEATURE_ICONS[f.icon] ?? Star }))}
                  title={featuresTitle?.trim() || t('about.deal_title')}
                  titlePath={featuresTitlePath}
                />
              ) : featureTiles)}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'flip' || layout === 'tilt' ? (
            // LT-758 (round 4): the highlights as cards that turn over to their words, or tiles that tilt toward a mouse.
            <>
              {paragraphs()}
              {showPart('features') && (layout === 'flip'
                ? <FeatureFlip features={config.features.map((f, i) => ({ title: f.title, description: f.description, Icon: FEATURE_ICONS[f.icon] ?? Star, mark: markText(i) }))} />
                : <FeatureTilt features={config.features.map((f, i) => ({ title: f.title, description: f.description, image: f.image, Icon: FEATURE_ICONS[f.icon] ?? Star, mark: markText(i) }))} />)}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'fan' ? (
            // LT-758 (round 4): their pictures fanned; three highlights with a picture or more (six at most), else the tiles.
            <>
              {paragraphs()}
              {showPart('features') && (canFan(config.features, pictures) ? (
                <FeatureFan features={config.features.map((f) => ({ title: f.title, description: f.description, image: f.image, Icon: FEATURE_ICONS[f.icon] ?? Star }))} pictures={pictures} />
              ) : featureTiles)}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'timeline' ? (
            <>
              <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-start mb-20">
                <div className="lg:sticky lg:top-28">{paragraphs('text-center lg:text-start')}</div>
                {featureRail}
              </div>
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'sticky' ? (
            <>
              <div className="grid lg:grid-cols-[2fr_3fr] gap-12 lg:gap-16 items-start mb-20">
                <div className="lg:sticky lg:top-28">{paragraphs('text-center lg:text-start')}</div>
                {featureRowsBig}
              </div>
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'manifesto' ? (
            // LT-109: the artboard's statement composition — the intro as a
            // big display pull-quote beside the mission text, features as a
            // quiet band below.
            <>
              {showPart('intro') && <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-start mb-20">
                <motion.blockquote
                  className="font-bold leading-tight text-3xl md:text-5xl text-light-text dark:text-dark-text"
                  style={{ fontFamily: 'inherit' }}
                  variants={itemVariants}
                >
                  <h3 className="leading-tight">"<EditText path="components.about.paragraphs.intro">{config.paragraphs.intro}</EditText>"</h3>
                </motion.blockquote>
                <motion.div variants={itemVariants}>
                  <p className="text-lg text-light-text/80 dark:text-dark-text/80 leading-loose">
                    <EditText path="components.about.paragraphs.mission">{config.paragraphs.mission}</EditText>
                  </p>
                </motion.div>
              </div>}
              {featureBand}
              {visitOn && renderVisitCard()}
            </>
          ) : layout === 'split' ? (
            <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
              <div className={flipSplit ? 'lg:order-2' : ''}>
                {paragraphs('mb-12 text-center lg:text-start')}
                {visitOn && featureRows}
              </div>
              <div className={flipSplit ? 'lg:order-1' : ''}>
                {visitOn ? renderVisitCard(true) : featureRows}
              </div>
            </div>
          ) : (
            <>
              {paragraphs()}
              {layout === 'band' ? featureBand : featureTiles}
              {visitOn && renderVisitCard()}
            </>
          )}
        </motion.div>
      </section>

      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        contactLink={modalType === 'whatsapp' && waHref
          ? waHref
          : telHref(websiteConfig.contact.phone)}
        type={modalType}
      />
    </>
  );
};

export default About;
