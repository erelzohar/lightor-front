import { followLink, linkFrom, useSiteNav } from '../../services/siteNav';
import React, { useState } from 'react';
import { Instagram, Facebook, Calendar, MessageSquare, ShoppingBag, Phone } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLanguage } from '../../contexts/LanguageContext';
import { ContactModal } from '../ContactModal';
import { useContactHandler } from '../../hooks/useContactHandler';
import { LegalModal } from '../LegalModal';
import { AppointmentType, hasNamedServices } from '../../models/AppointmentType';
import { Conversion, mainCta, takesBookings } from '../../services/siteMode';
import { FooterLayout } from '../../models/DesignConfig';
import { Social } from '../../models/Social';
import globals from '../../services/globals';
import ImagesService from '../../services/ImagesService';
import { useEdit, editAttrs } from '../../services/editMode';
import EditText from '../EditText';
import MarqueeStrip from '../MarqueeStrip';
import { handleSquareImageError } from '../../utils/imageFallback';
import { navLinksFromBlocks, sectionTitlesOf } from '../../services/navLinks';
import type { PageSections } from '../../services/pageSections';
import { showsPrices } from '../../utils/servicesHeading';
import { telHref, whatsAppHref } from '../../utils/phone';
import { safeHttpUrl, openExternal } from '../../utils/safeUrl';
import { STATEMENT_HASH, onStatementLinkClick } from '../../services/a11yStatement';
import { wizardLink } from '../../services/lightorLinks';
import { part } from '../../designs/parts';
import { marqueeOf } from './curtain';
import type { CurtainAction, CurtainLink } from './FooterCurtain';

// LT-744: the footer the page slides up off (Erel's cinematic footer), in its own part.
const FooterCurtain = part('footerCurtain', (m) => m.default);

interface WebsiteConfig {
  // LT-168: section titles double as the quick-link labels.
  // LT-744: the curtain's strip falls back to the highlights' titles, its big line is the main button's words.
  about?: { visible?: boolean; title?: string; features?: { title?: string }[] };
  hero?: { cta?: string };
  portfolio?: { visible?: boolean; title?: string; items?: unknown[] };
  contact?: { visible?: boolean; phone?: string; title?: string };
  schedule?: { title?: string };
  faq?: { title?: string };
}

interface FooterProps {
  config: {
    description: string;
  };
  social: Social;
  businessName: string;
  logoImageName: string;
  appointmentsType: AppointmentType[];
  /** LT-199: a leads site links no calendar; its services still list. */
  conversion?: Conversion;
  websiteConfig: WebsiteConfig;
  layout?: FooterLayout;
  /** LT-124: the 'line'/'ticker' rows name the city beside the business. */
  city?: string;
  /**
   * LT-252: a composed page — the quick links follow its blocks, as the
   * navbar's do (LT-137); the section flags say nothing about what is drawn.
   * LT-763: the blocks really drawn (`shownBlocks`), so no link leads to a section that is not there.
   */
  blocks?: { type: string; id: string; mod?: { hidden?: boolean } }[];
  /** LT-540: the menu's products link leads to their own page. */
  productsPage?: boolean;
  /** LT-744: the business's phone (the curtain's WhatsApp and call pills). */
  phone?: string | null;
  /** LT-744: the products the site shows (the curtain's strip without services). */
  products?: { count: number; names: string[] };
  /** LT-763: what the home page really holds (`sectionsOnPage`): the main action and the contact pill only lead there. */
  onPage: PageSections;
}

/** WhatsApp's glyph (as the hero's). */
const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const Footer: React.FC<FooterProps> = ({ config, social, businessName, logoImageName, appointmentsType, conversion, websiteConfig, layout = 'columns', city, blocks, productsPage = false, phone, products, onPage }) => {
  const siteNav = useSiteNav();
  const { editing } = useEdit();
  const { t, language } = useLanguage();
  const { isModalOpen, setIsModalOpen, modalType, handleContactClick } = useContactHandler();
  const [legalModal, setLegalModal] = useState<{
    isOpen: boolean;
    title: string;
    content: React.ReactNode;
  }>({
    isOpen: false,
    title: '',
    content: null
  });

  const openLegalModal = (type: 'privacy' | 'terms' | 'security') => {
    const content = {
      privacy: {
        title: t('footer.policy.privacy'),
        content: (
          <div dangerouslySetInnerHTML={{ __html: t('footer.policy.privacy_content') }} />
        )
      },
      terms: {
        title: t('footer.policy.terms'),
        content: (
          <div dangerouslySetInnerHTML={{ __html: t('footer.policy.terms_content') }} />
        )
      },
      security: {
        title: t('footer.policy.security'),
        content: (
          <div dangerouslySetInnerHTML={{ __html: t('footer.policy.security_content') }} />
        )
      }
    };

    setLegalModal({
      isOpen: true,
      title: content[type].title,
      content: content[type].content
    });
  };

  const titles = sectionTitlesOf(websiteConfig);
  const bookable = takesBookings(conversion, appointmentsType);
  const menuItems = blocks?.length
    ? navLinksFromBlocks(blocks.filter((b) => !b.mod?.hidden && (bookable || b.type !== 'schedule')), titles, { priced: showsPrices(appointmentsType), productsPage }).map((l) => ({
      href: linkFrom(l.href, siteNav.atHome),
      label: l.title ?? t(l.key, { defaultValue: language === 'he' ? l.fallbackHe : l.fallbackEn }),
      visible: true,
    }))
    : [
      { href: linkFrom('#about', siteNav.atHome), label: titles.about ?? t('nav.about'), visible: websiteConfig?.about?.visible },
      // An empty gallery is not drawn (LT-320), so no link to it.
      { href: linkFrom('#portfolio', siteNav.atHome), label: titles.portfolio ?? t('nav.portfolio'), visible: websiteConfig?.portfolio?.items?.length === 0 ? false : websiteConfig?.portfolio?.visible },
      { href: linkFrom('#schedule', siteNav.atHome), label: titles.schedule ?? t('nav.schedule'), visible: onPage.schedule },
      { href: linkFrom('#contact', siteNav.atHome), label: titles.contact ?? t('nav.contact'), visible: websiteConfig?.contact?.visible }
    ].filter(item => item.visible === undefined || item.visible);

  // Owner links, http(s) only (LT-315): the model drops the rest, and this is
  // where a link becomes clickable, so it is checked again here.
  const socialLinks = [
    safeHttpUrl(social.instagram) && {
      icon: Instagram,
      href: safeHttpUrl(social.instagram),
      color: 'bg-[#F77EB9]/10 text-[#F77EB9] hover:bg-[#F77EB9] hover:text-white dark:hover:text-white',
      label: t('footer.social.follow.instagram')
    },
    safeHttpUrl(social.tiktok) && {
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
      href: safeHttpUrl(social.tiktok),
      color: 'bg-[#000000]/5 text-white hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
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
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
      href: safeHttpUrl(social.x),
      color: 'bg-[#000000]/10 text-white hover:bg-[#000000] hover:text-white dark:bg-[#000000]/10 dark:text-white dark:hover:bg-[#000000]',
      label: t('footer.social.follow.x')
    }
  ].filter(Boolean);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        duration: 0.5
      }
    }
  };

  const handleScrollToTop = () => {
    if (!siteNav.atHome) {
      siteNav.go('/');
      return;
    }
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };


  // LT-124: the canvas footers are a single ruled row (light, on the page
  // ground) or a repeating strip; both keep the legal links in one compact
  // line. Legacy 'columns'/'minimal' are untouched below.
  const modals = (
    <>
      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        contactLink={(modalType === 'whatsapp' && whatsAppHref(phone ?? websiteConfig.contact?.phone))
          || telHref(phone ?? websiteConfig.contact?.phone)}
        type={modalType}
      />

      <LegalModal
        isOpen={legalModal.isOpen}
        onClose={() => setLegalModal(prev => ({ ...prev, isOpen: false }))}
        title={legalModal.title}
        content={legalModal.content}
      />
    </>
  );
  const year = new Date().getFullYear();
  const compactLegal = (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs opacity-80">
      <span>&copy; {year} {businessName}. {t('footer.rights')}</span>
      <button onClick={() => openLegalModal('privacy')} className="hover:opacity-100 hover:underline">{t('footer.policy.privacy')}</button>
      <button onClick={() => openLegalModal('terms')} className="hover:opacity-100 hover:underline">{t('footer.policy.terms')}</button>
      <button onClick={() => openLegalModal('security')} className="hover:opacity-100 hover:underline">{t('footer.policy.security')}</button>
      <a href={STATEMENT_HASH} onClick={onStatementLinkClick} className="hover:opacity-100 hover:underline">{t('a11y.menu.statement')}</a>
      <a href={wizardLink(language)} target="_blank" rel="noopener noreferrer" className="hover:opacity-100 hover:underline">{t('footer.business_link')}</a>
    </div>
  );
  const tagline = [businessName, city].filter((x) => x && x.trim()).join(' · ');

  if (layout === 'line') {
    return (
      <>
        <footer className="bg-light-bg dark:bg-dark-bg text-light-text dark:text-dark-text border-t border-light-text/15 dark:border-dark-text/15 py-8 transition-colors duration-300">
          <div className="container mx-auto px-4 flex flex-col gap-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-sm">
              <span className="font-semibold">{tagline}</span>
              {config.description && <span {...editAttrs(editing, 'components.footer.description')} className="opacity-70 md:max-w-md">{config.description}</span>}
              {socialLinks.length > 0 && (
                <div className="flex gap-2">
                  {socialLinks.map((social, index) => (
                    <button
                      key={index}
                      onClick={() => openExternal(social.href)}
                      className="w-8 h-8 rounded-design-sm flex items-center justify-center border border-light-text/15 dark:border-dark-text/15 hover:border-primary transition-colors"
                      aria-label={social.label}
                    >
                      {typeof social.icon === 'function' ? <social.icon /> : <social.icon className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {compactLegal}
          </div>
        </footer>
        {modals}
      </>
    );
  }

  if (layout === 'curtain') {
    // LT-744: the site's own actions as the curtain's pills, the main one first: book, ask or see the products,
    // then contact (unless that is the main one), WhatsApp on a mobile number, a call on any.
    const cta = mainCta({ conversion, types: appointmentsType, own: websiteConfig.hero?.cta, onPage }, t);
    const kind = cta?.target === 'schedule' ? 'book' : cta?.target === 'products' ? 'products' : cta ? 'lead' : 'visit';
    const MainIcon = cta?.target === 'schedule' ? Calendar : cta?.target === 'products' ? ShoppingBag : MessageSquare;
    const go = (href: string) => (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
      if (href.startsWith('/')) followLink(e, href, siteNav.go);
    };
    const contactShown = onPage.contact;
    const icon = (C: React.ComponentType<{ className?: string }>) => <C className="h-5 w-5 shrink-0" aria-hidden="true" />;
    const actions: CurtainAction[] = [];
    if (cta) {
      const href = linkFrom(cta.href, siteNav.atHome);
      actions.push({ key: 'main', label: t(kind === 'book' ? 'hero.book' : kind === 'products' ? 'hero.products' : 'hero.contact'), icon: icon(MainIcon), href, onClick: go(href) });
    }
    if (contactShown && cta?.target !== 'contact') {
      const href = linkFrom('#contact', siteNav.atHome);
      actions.push({ key: 'contact', label: t('hero.contact'), icon: icon(MessageSquare), href, onClick: go(href) });
    }
    const wa = whatsAppHref(phone);
    if (wa) actions.push({ key: 'whatsapp', label: t('contact.option.whatsapp'), icon: <WhatsAppIcon />, onClick: () => handleContactClick('whatsapp', wa) });
    if (phone && phone.trim()) actions.push({ key: 'phone', label: t('contact.option.call'), icon: icon(Phone), onClick: () => handleContactClick('phone', telHref(phone)) });
    const links: CurtainLink[] = [
      { key: 'privacy', label: t('footer.policy.privacy'), onClick: () => openLegalModal('privacy') },
      { key: 'terms', label: t('footer.policy.terms'), onClick: () => openLegalModal('terms') },
      { key: 'security', label: t('footer.policy.security'), onClick: () => openLegalModal('security') },
      { key: 'statement', label: t('a11y.menu.statement'), href: STATEMENT_HASH, onClick: onStatementLinkClick as CurtainLink['onClick'] },
    ];
    const own = websiteConfig.hero?.cta?.trim();
    return (
      <>
        <FooterCurtain
          businessName={businessName}
          marquee={marqueeOf(appointmentsType.map((a) => a?.name), products?.names ?? [], (websiteConfig.about?.features ?? []).map((f) => f?.title))}
          // LT-763: the owner's words only while the main action is the one they wrote them for.
          line={(own && cta?.label === own ? own : '') || t(`footer.curtain_${kind}`)}
          linePath="components.hero.cta"
          actions={actions}
          links={links}
          social={socialLinks.map((s, i) => {
            // Lucide's icons take a class; the drawn ones (TikTok, X) size themselves.
            const Icon = s.icon as React.ComponentType<{ className?: string }>;
            return { key: `s${i}`, label: s.label, href: s.href as string, icon: <Icon className="h-5 w-5" aria-hidden="true" /> };
          })}
          rights={`© ${year} ${businessName}. ${t('footer.rights')}`}
          credit={{ label: t('footer.business_link'), href: wizardLink(language) }}
          backLabel={t('footer.back_to_top')}
          onTop={handleScrollToTop}
        />
        {modals}
      </>
    );
  }

  if (layout === 'ticker') {
    const items = [businessName, city, ...appointmentsType.slice(0, 3).map((a) => a?.name)].filter((x): x is string => !!x && !!x.trim());
    const track = language === 'ar' ? '' : 'tracking-[0.25em]';
    return (
      <>
        <footer className="bg-dark-surface text-dark-text">
          <MarqueeStrip items={items} className={`py-3 border-t border-dark-text/15 text-xs font-semibold ${track} text-dark-text/60 select-none`} />
          <div className="container mx-auto px-4 py-6">{compactLegal}</div>
        </footer>
        {modals}
      </>
    );
  }

  return (
    <>
      <footer className="bg-dark-surface text-dark-text pt-20 pb-10">
        <motion.div
          className="container mx-auto px-4"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={containerVariants}
        >
          {layout === 'minimal' ? (
            /* Minimal bar: identity + social only; link/service columns and
               the long description are dropped. Legal block below is shared. */
            <motion.div variants={itemVariants} className="flex flex-col items-center gap-6 mb-12 text-center">
              <div className="flex items-center gap-2">
                <img loading="lazy" {...editAttrs(editing, 'logoImageName', 'image')}
                  src={ImagesService.getInstance().getImage(logoImageName)}
                  alt=""
                  onError={handleSquareImageError}
                  className="h-10 w-10 rounded-full object-cover"
                />
                <span {...editAttrs(editing, 'businessName')} className="text-2xl font-bold">{businessName}</span>
              </div>
              {socialLinks.length > 0 && (
                <div className="flex justify-center gap-4" role="list" aria-label={t('footer.follow')}>
                  {socialLinks.map((social, index) => (
                    <motion.button
                      key={index}
                      onClick={() => openExternal(social.href)}
                      className={`w-10 h-10 rounded-design-sm flex items-center justify-center transition-colors ${social.color}`}
                      whileHover={{ scale: 1.1, rotate: 5 }}
                      whileTap={{ scale: 0.9 }}
                      role="listitem"
                      aria-label={social.label}
                    >
                      {typeof social.icon === 'function' ?
                        <social.icon /> :
                        <social.icon className="h-5 w-5" aria-hidden="true" />
                      }
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
          <div className="grid md:grid-cols-3 gap-12 mb-12">
            {/* Logo and Description */}
            <motion.div variants={itemVariants} className="text-center md:text-start">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-6">
                <img loading="lazy" {...editAttrs(editing, 'logoImageName', 'image')}
                  src={ImagesService.getInstance().getImage(logoImageName)}
                  alt=""
                  onError={handleSquareImageError}
                  className="h-10 w-10 rounded-full object-cover"
                />
                <span {...editAttrs(editing, 'businessName')} className="text-2xl font-bold">{businessName}</span>
              </div>
              <p className="text-dark-text/80 leading-relaxed">
                <EditText path="components.footer.description">{config.description}</EditText>
              </p>
            </motion.div>

            {/* Social Links */}
            {socialLinks.length > 0 && (
              <motion.div variants={itemVariants} className="text-center md:text-start">
                <h3
                  className="text-lg font-semibold mb-6"
                  id="footer-social"
                >
                  {t('footer.follow')}
                </h3>
                <div
                  className="flex justify-center md:justify-start gap-4"
                  role="list"
                  aria-labelledby="footer-social"
                >
                  {socialLinks.map((social, index) => (
                    <motion.button
                      key={index}
                      onClick={() => openExternal(social.href)}
                      className={`w-10 h-10 rounded-design-sm flex items-center justify-center transition-colors ${social.color}`}
                      whileHover={{ scale: 1.1, rotate: 5 }}
                      whileTap={{ scale: 0.9 }}
                      role="listitem"
                      aria-label={social.label}
                    >
                      {typeof social.icon === 'function' ?
                        <social.icon /> :
                        <social.icon className="h-5 w-5" aria-hidden="true" />
                      }
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Quick Links and Services */}
            <motion.div variants={itemVariants} className="text-center md:text-start">
              <div className="grid grid-cols-2 gap-8">
                {/* Quick Links */}
                <div>
                  <h3
                    className="text-lg font-semibold mb-6"
                    id="footer-links"
                  >
                    {t('footer.links')}
                  </h3>
                  <nav aria-labelledby="footer-links">
                    <ul className="space-y-4" role="list">
                      <motion.li whileHover={{ x: language === 'he' || language === 'ar' ? -5 : 5 }} role="listitem">
                        <button
                          onClick={handleScrollToTop}
                          className="text-dark-text/80 hover:text-primary-dark transition-colors"
                        >
                          {t('nav.home')}
                        </button>
                      </motion.li>
                      {menuItems.map((item, index) => (
                        <motion.li key={index} whileHover={{ x: language === 'he' || language === 'ar' ? -5 : 5 }} role="listitem">
                          <a
                            href={item.href}
                            onClick={item.href.startsWith('/') ? (e) => followLink(e, item.href, siteNav.go) : undefined}
                            className="text-dark-text/80 hover:text-primary-dark transition-colors"
                          >
                            {item.label}
                          </a>
                        </motion.li>
                      ))}
                    </ul>
                  </nav>
                </div>

                {/* Services — only when there are any (LT-167); content on a leads site too (LT-199). */}
                {hasNamedServices(appointmentsType) && (
                <div>
                  <h3
                    className="text-lg font-semibold mb-6"
                    id="footer-services"
                  >
                    {t('footer.services')}
                  </h3>
                  <ul className="space-y-4" role="list" aria-labelledby="footer-services">
                    {appointmentsType.map((app, index) => (
                      <motion.li
                        key={index}
                        className="text-dark-text/80"
                        whileHover={{ x: language === 'he' || language === 'ar' ? -5 : 5 }}
                        role="listitem"
                      >
                        {app.name}
                      </motion.li>
                    ))}
                  </ul>
                </div>
                )}
              </div>
            </motion.div>
          </div>
          )}

          <motion.div
            className="border-t border-dark-bg pt-8 text-center text-dark-text/60 space-y-4"
            variants={itemVariants}
          >
            <p>
              &copy; {new Date().getFullYear()} {businessName}. {t('footer.rights')}
            </p>
            <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-2 text-sm">
              <button
                onClick={() => openLegalModal('privacy')}
                className="hover:text-primary-dark transition-colors"
              >
                {t('footer.policy.privacy')}
              </button>
              <span aria-hidden="true">•</span>
              <button
                onClick={() => openLegalModal('terms')}
                className="hover:text-primary-dark transition-colors"
              >
                {t('footer.policy.terms')}
              </button>
              <span aria-hidden="true">•</span>
              <button
                onClick={() => openLegalModal('security')}
                className="hover:text-primary-dark transition-colors"
              >
                {t('footer.policy.security')}
              </button>
              <span aria-hidden="true">•</span>
              <a href={STATEMENT_HASH} onClick={onStatementLinkClick} className="hover:text-primary-dark transition-colors">
                {t('a11y.menu.statement')}
              </a>
            </div>
            <motion.a
              href={wizardLink(language)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-primary-dark hover:text-primary transition-colors"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {t('footer.business_link')}
            </motion.a>
          </motion.div>
        </motion.div>
      </footer>

      {modals}
    </>
  );
};

export default Footer;
