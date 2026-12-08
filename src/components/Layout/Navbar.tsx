import React, { useState, useEffect, useRef } from 'react';
import { ShoppingBag, Menu, X, Sun, Moon } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import LanguageSwitcher from '../LanguageSwitcher';
import globals from '../../services/globals';
import ImagesService from '../../services/ImagesService';
import { handleSquareImageError } from '../../utils/imageFallback';
import { useIsDarkMode } from '../../hooks/useIsDarkMode';
import { navLinksFromBlocks, sectionTitlesOf } from '../../services/navLinks';
import { shownBlocks, sectionsOnPage } from '../../services/pageSections';
import { BLOG_PATH } from '../../models/Post';
import { showsPrices } from '../../utils/servicesHeading';
import { scrollToSection, sectionOf } from '../../utils/sections';
import { linkFrom, useSiteNav } from '../../services/siteNav';
import { productsHavePage, type ProductsSummary } from '../../models/Product';
import { Conversion, mainCta, takesBookings } from '../../services/siteMode';
import { Calendar, MessageSquare } from 'lucide-react';
import { useEdit, editAttrs } from '../../services/editMode';
import EditText from '../EditText';
import { optionalPart } from '../../designs/parts';

// LT-758 (round 6): the owner's "open now" pill beside the business name (its own part).
const OpenNowPill = optionalPart('openNow', (m) => m.default);

// LT-190: the business name is never cut. On phones the brand block may
// shrink so a long name drops to a second line; from md up it keeps its width
// (the links row collapses into the burger instead, LT-173) and wraps past
// 16rem rather than truncating. --nav-offset follows the taller bar.
const BRAND_CLS = 'flex items-center gap-2 min-w-0 shrink md:shrink-0';
const NAME_CLS = 'business-name font-bold text-light-text dark:text-dark-text leading-tight text-start break-words min-w-0 max-w-[16rem]';

interface WebsiteConfig {
  logoImageName: string;
  businessName: string;
  components: {
    navbar: {
      visible: boolean;
      darkMode: boolean;
      languageSwitcher: boolean;
      /** LT-758 (round 6): the "open now" pill, the owner's choice; absent = off. */
      openNow?: boolean;
    };
    // LT-168: section titles double as the menu labels.
    about: { visible: boolean; title?: string };
    portfolio: { visible: boolean; title?: string; items?: unknown[] };
    contact: { visible: boolean; title?: string };
    schedule?: { title?: string };
    faq?: { title?: string; items?: unknown[] };
    /** LT-199: the site's main button text, the owner's words. */
    hero?: { cta?: string };
  };
  design?: {
    navbarStyle?: 'floating' | 'solid' | 'transparent' | 'minimal' | 'centered' | 'pill' | 'split';
    borderRadius?: string;
    heroLayout?: string;
  };
  /** LT-137: a composed page — links come from these, not the section flags. */
  blocks?: { type: string; id: string; variant?: string; mod?: { hidden?: boolean } }[];
  /** LT-167: nothing bookable → no "Book" link or button. */
  appointmentTypes?: { name?: string | null; durationMS?: string | number | null }[];
  /** LT-540: the products the site shows; LT-763: no products to show, no products link or button. */
  products?: ProductsSummary;
  /** LT-199: a leads site's button goes to the contact form. */
  conversion?: Conversion;
  /** LT-758 (round 6): what the "open now" pill reads: the hours and their exceptions, the zone, the phone's clock. */
  workingDays?: (string | null)[] | null;
  dateOverrides?: { date: string; hours: string | null }[] | null;
  vacations?: { startDate?: string | number; endDate?: string | number }[] | null;
  timeZone?: string;
  contact?: { phone?: string | null } | null;
}

interface NavbarProps {
  websiteConfig: WebsiteConfig;
  isPreview?: boolean;
}

const Navbar: React.FC<NavbarProps> = ({ websiteConfig, isPreview }) => {
  const siteNav = useSiteNav();
  const { editing } = useEdit();
  const [isOpen, setIsOpen] = useState(false);
  // The bar itself, measured so the page can clear it (LT-163).
  const navRef = useRef<HTMLElement>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  // Derived from the `dark` class, never from localStorage: the design's
  // defaultTheme (and the preview) set that class without touching storage.
  const darkMode = useIsDarkMode();
  const [pastTop, setIsScrolled] = useState(false);
  // LT-531: at the top of a parallax hero the bar stands on a photo: it is painted from the start.
  // LT-744: so on the pendulum's, whose face under the bar turns from the page's colours to their inverse.
  // LT-758: and on the floating pictures', which part toward the bar as the page scrolls.
  const heroLayout = websiteConfig.blocks?.find((b) => b.type === 'hero')?.variant ?? websiteConfig.design?.heroLayout;
  const isScrolled = pastTop || heroLayout === 'parallax' || heroLayout === 'pendulum' || heroLayout === 'floating';
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollY = useRef(0);
  const { t } = useLanguage();
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      // Set isScrolled based on scroll position
      setIsScrolled(currentScrollY > 20);

      // Only hide navbar when not at the top and scrolling down
      if (currentScrollY > lastScrollY.current && currentScrollY > 20) {
        // Scrolling down and not at top
        setIsVisible(false);
      } else {
        // Scrolling up or at top
        setIsVisible(true);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    const handleClickOutside = (event: MouseEvent) => {
      if (
        isOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(event.target as Node) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [isOpen]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const href = e.currentTarget.getAttribute('href');
    // LT-539: another address of the site, or a section seen from one.
    if (href?.startsWith('/')) {
      setIsOpen(false);
      siteNav.go(href);
      return;
    }
    const target = sectionOf(href);
    if (href && target) {
      // Under the bar's real bottom edge (LT-163), as a shared link lands.
      scrollToSection(target, 'smooth');
      // LT-222: the address names the section, so it can be copied and shared.
      window.history.replaceState(window.history.state, '', href);
      setIsOpen(false);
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

  const toggleDarkMode = () => {
    const newDarkMode = !darkMode;
    // No local state to set — useIsDarkMode picks the class change up.
    document.documentElement.classList.toggle('dark', newDarkMode);
    localStorage.setItem('darkMode', String(newDarkMode));
  };

  const { language } = useLanguage();
  const bookable = takesBookings(websiteConfig.conversion, websiteConfig.appointmentTypes);
  // LT-168: a link reads as the heading it scrolls to; the generic label only when a section has none.
  // LT-763: a link only to a section that is really drawn (no products to show, no products link).
  const titles = sectionTitlesOf(websiteConfig.components);
  const menuItems = websiteConfig.blocks?.length
    ? navLinksFromBlocks(shownBlocks(websiteConfig), titles, { priced: showsPrices(websiteConfig.appointmentTypes), productsPage: productsHavePage(websiteConfig.products) }).map((l) => ({
      href: linkFrom(l.href, siteNav.atHome),
      label: l.title ?? t(l.key, { defaultValue: language === 'he' ? l.fallbackHe : l.fallbackEn }),
      visible: true,
    }))
    : [
      { href: linkFrom('#about', siteNav.atHome), label: titles.about ?? t('nav.about'), visible: websiteConfig.components.about.visible },
      // An empty gallery is not drawn (LT-320), so no link to it.
      { href: linkFrom('#portfolio', siteNav.atHome), label: titles.portfolio ?? t('nav.portfolio'), visible: websiteConfig.components.portfolio.visible && websiteConfig.components.portfolio.items?.length !== 0 },
      { href: linkFrom('#schedule', siteNav.atHome), label: titles.schedule ?? t('nav.schedule'), visible: bookable },
      // LT-610: the blog's own page, on a site that has one.
      { href: BLOG_PATH, label: titles.blog ?? t('nav.blog'), visible: !!(websiteConfig as { blog?: unknown }).blog },
      { href: linkFrom('#contact', siteNav.atHome), label: titles.contact ?? t('nav.contact'), visible: websiteConfig.components.contact.visible }
    ].filter(item => item.visible === undefined || item.visible);

  const { visible, darkMode: showDarkMode, languageSwitcher } = websiteConfig.components.navbar;
  const navbarStyle = websiteConfig.design?.navbarStyle ?? 'floating';
  // LT-173: the desktop links row is nowrap and clipped. When its content is
  // wider than the room it gets, the links go invisible and the burger takes
  // over at every width. Only visibility toggles — never layout — so the
  // measurement below cannot oscillate.
  const [cramped, setCramped] = useState(false);
  const linksRowRef = useRef<HTMLDivElement>(null);
  const labelsKey = menuItems.map((m) => m.label).join('|');

  /**
   * Publish where the bar ends as `--nav-offset` on the page (LT-163), so the
   * hero can start below it. The bar is fixed, and its height depends on the
   * style (57 to 109px measured), the breakpoint, whether the business name
   * wraps and when the web font lands — a fixed padding under-cleared it on
   * phones and the hero image slid beneath it.
   *
   * offsetTop counts a floating bar's gap from the top; offsetHeight ignores
   * the hide-on-scroll transform. An open phone menu is an overlay, so its
   * extra height is deliberately not published: the page would jump.
   */
  useEffect(() => {
    const root = document.documentElement;
    const nav = navRef.current;
    if (!nav) {
      root.style.setProperty('--nav-offset', '0px');
      return;
    }
    const publish = () => {
      if (isOpenRef.current) return;
      root.style.setProperty('--nav-offset', `${Math.ceil(nav.offsetTop + nav.offsetHeight)}px`);
    };
    publish();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(publish) : null;
    observer?.observe(nav);
    window.addEventListener('resize', publish);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', publish);
    };
  }, [navbarStyle, visible]);

  useEffect(() => {
    const row = linksRowRef.current;
    if (!row) { setCramped(false); return; }
    const measure = () => setCramped(row.scrollWidth > row.clientWidth + 1);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(row);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [navbarStyle, visible, labelsKey]);

  if (!visible) return null;

  // LT-137 variants — each is its own composition, not a class swap on the
  // legacy bar. The legacy three below are untouched.
  // The site's main button (LT-199), as the hero draws it.
  const cta = mainCta(
    { conversion: websiteConfig.conversion, types: websiteConfig.appointmentTypes, own: websiteConfig.components.hero?.cta, onPage: sectionsOnPage(websiteConfig) },
    t
  );
  const themeButton = (
    showDarkMode && (
      <button
        onClick={toggleDarkMode}
        className="p-2 rounded-full transition-colors bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20"
        aria-label={t('common.toggle_dark_mode', { defaultValue: 'Toggle dark mode' })}
      >
        {!darkMode ? <Moon className="h-5 w-5 text-light-text dark:text-dark-text" /> : <Sun className="h-5 w-5 text-light-text dark:text-dark-text" />}
      </button>
    )
  );
  const logo = (cls = 'h-12 w-12') => (
    <button onClick={handleScrollToTop} className={BRAND_CLS} aria-label={t('nav.home')}>
      <img {...editAttrs(editing, 'logoImageName', 'image')} src={ImagesService.getInstance().getImage(websiteConfig.logoImageName)} onError={handleSquareImageError} alt="" className={`${cls} rounded-full object-cover flex-shrink-0`} />
      <span {...editAttrs(editing, 'businessName')} className={`${NAME_CLS} text-lg sm:text-xl`}>{websiteConfig.businessName}</span>
    </button>
  );
  // LT-758 (round 6): with the owner's "open now" pill, the name and the pill
  // share the brand's place: side by side, or the pill under the name where
  // the bar is too narrow for both (never over the menu or cut).
  const brand = (el: React.ReactNode, cls = 'max-md:me-3') => websiteConfig.components.navbar.openNow
    ? <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 shrink md:shrink-0 ${cls}`}>{el}<OpenNowPill config={websiteConfig} /></div>
    : el;
  const bookButton = cta ? (
    <a href={linkFrom(cta.href, siteNav.atHome)} onClick={handleLinkClick} className="inline-flex items-center gap-2 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark font-bold px-5 py-2.5 rounded-design text-sm hover:opacity-90 transition-opacity whitespace-nowrap">
      {cta.target === 'contact' ? <MessageSquare className="h-4 w-4" aria-hidden="true" /> : cta.target === 'products' ? <ShoppingBag className="h-4 w-4" aria-hidden="true" /> : <Calendar className="h-4 w-4" aria-hidden="true" />}
      <EditText path="components.hero.cta">{cta.label}</EditText>
    </a>
  ) : null;
  const links = (cls: string) => menuItems.map((item) => (
    <a key={item.href} href={item.href} onClick={handleLinkClick} className={cls}>{item.label}</a>
  ));
  /** The desktop links, in the one row the overflow watcher measures. */
  const linksRow = (rowCls: string, cls: string) => (
    <div ref={linksRowRef} className={`${rowCls} min-w-0 overflow-hidden whitespace-nowrap ${cramped ? 'invisible' : ''}`} aria-hidden={cramped || undefined}>
      {links(cls)}
    </div>
  );
  const mobileMenu = (
    <div ref={mobileMenuRef} className={`${cramped ? '' : 'md:hidden'} overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-[25rem] opacity-100 visible pt-4 pb-6' : 'max-h-0 opacity-0 invisible'}`}>
      {links('block py-3 text-lg text-light-text dark:text-dark-text hover:text-primary dark:hover:text-primary-dark transition-colors')}
      <div className="flex items-center gap-4 pt-4 border-t border-light-gray/20 dark:border-dark-gray/20 mt-4">
        {bookButton}
        {languageSwitcher && <LanguageSwitcher />}
        {themeButton}
      </div>
    </div>
  );
  const burger = (
    <button ref={menuButtonRef} onClick={() => setIsOpen(!isOpen)} className={`${cramped ? '' : 'md:hidden'} p-2`} aria-label={isOpen ? t('nav.close_menu') : t('nav.open_menu')} aria-expanded={isOpen}>
      {isOpen ? <X className="h-6 w-6 text-light-text dark:text-dark-text" /> : <Menu className="h-6 w-6 text-light-text dark:text-dark-text" />}
    </button>
  );
  // LT-243: never slides away in the site editor.
  const slide = isVisible || editing ? 'translate-y-0' : '-translate-y-full';
  // LT-173: labels never wrap — a row that runs out of width collapses into
  // the burger instead (see the overflow watcher above).
  const linkCls = 'text-center whitespace-nowrap text-light-text dark:text-dark-text hover:text-primary dark:hover:text-primary-dark transition-colors font-medium';

  if (navbarStyle === 'minimal') {
    // Logo and one button. Links only in the mobile menu.
    return (
      <nav ref={navRef} className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 transform ${isScrolled || isOpen ? 'bg-white/90 dark:bg-dark-surface/90 backdrop-blur-md shadow-sm' : 'bg-transparent'} ${slide}`}>
        <div className="px-4 py-3 container mx-auto">
          <div className="flex items-center justify-between gap-4">
            {brand(logo('h-10 w-10'))}
            <div className="hidden md:flex items-center gap-4">
              {languageSwitcher && <LanguageSwitcher />}
              {themeButton}
              {bookButton}
            </div>
            {burger}
          </div>
          {mobileMenu}
        </div>
      </nav>
    );
  }
  if (navbarStyle === 'centered') {
    // Logo on its own row, the links ruled beneath it.
    return (
      <nav ref={navRef} className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 transform bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-text/10 dark:border-dark-text/10 ${slide}`}>
        <div className="px-4 py-2 container mx-auto">
          <div className="flex items-center justify-between md:justify-center relative">
            {brand(logo('h-10 w-10'))}
            {/* At the inline end (LT-373): \`inset-inline-end-0\` is not a
                Tailwind class, so the box had no offset and sat where a lone
                flex item would - centred, over the business name. */}
            <div className="md:absolute md:end-0 flex items-center gap-3">
              <span className="hidden md:flex items-center gap-3">{languageSwitcher && <LanguageSwitcher />}{themeButton}</span>
              {burger}
            </div>
          </div>
          {linksRow(`hidden md:flex items-center justify-center gap-8 text-sm uppercase tracking-widest ${cramped ? 'h-0' : 'pt-2 mt-2 border-t border-light-text/10 dark:border-dark-text/10'}`, linkCls)}
          {mobileMenu}
        </div>
      </nav>
    );
  }
  if (navbarStyle === 'pill') {
    // A compact floating pill, centered.
    return (
      <nav ref={navRef} className={`fixed top-4 inset-x-4 z-50 transition-all duration-300 transform ${slide}`}>
        <div className={`mx-auto max-w-4xl rounded-full px-4 py-2 flex items-center justify-between gap-4 bg-white/90 dark:bg-dark-surface/90 backdrop-blur-md shadow-lg ${isOpen ? 'rounded-3xl' : ''}`}>
          {brand(logo('h-9 w-9'))}
          {linksRow('hidden md:flex items-center gap-6 text-sm', linkCls)}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {languageSwitcher && <LanguageSwitcher />}
            {themeButton}
            {bookButton}
          </div>
          {burger}
        </div>
        {isOpen && <div className="mx-auto max-w-4xl mt-2 rounded-3xl px-6 bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md shadow-lg">{mobileMenu}</div>}
      </nav>
    );
  }
  if (navbarStyle === 'split') {
    // Links at the start, logo in the middle, the book button at the end.
    return (
      <nav ref={navRef} className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 transform bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md shadow-sm ${slide}`}>
        <div className="px-4 py-3 container mx-auto">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            {/* One cell for the links and the burger (LT-379): when the links
                do not fit, the burger stands in their place. As two grid
                items the burger took the logo's column, the logo the
                buttons', and the buttons dropped to a second row. The row
                stays (invisible) under the burger so the watcher can tell
                when the links fit again. */}
            <div className="relative min-w-0 flex items-center">
              {linksRow('hidden md:flex w-full items-center gap-6 text-sm font-medium', linkCls)}
              <div className={cramped ? 'md:absolute md:inset-y-0 md:start-0 md:flex md:items-center' : 'md:hidden'}>{burger}</div>
            </div>
            <div className="justify-self-center">{brand(logo('h-10 w-10'), 'justify-center')}</div>
            <div className="hidden md:flex items-center justify-end gap-3">
              {languageSwitcher && <LanguageSwitcher />}
              {themeButton}
              {bookButton}
            </div>
            <div className="md:hidden justify-self-end">{themeButton}</div>
          </div>
          {mobileMenu}
        </div>
      </nav>
    );
  }

  const navClassName = (() => {
    const visibility = isVisible || editing ? 'translate-y-0' : '-translate-y-full';
    if (navbarStyle === 'solid') {
      return `fixed top-0 left-0 right-0 z-50 transition-all duration-300 transform bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md shadow-md ${visibility}`;
    }
    if (navbarStyle === 'transparent') {
      return `fixed top-0 left-0 right-0 z-50 transition-all duration-300 transform ${visibility}`;
    }
    // floating (default)
    return `fixed top-4 left-4 right-4 z-50 rounded-2xl mx-auto max-w-7xl transition-all duration-300 transform ${
      isScrolled || isOpen ? 'bg-white/90 dark:bg-dark-surface/90 backdrop-blur-md shadow-lg' : 'bg-transparent'
    } ${visibility}`;
  })();

  return (
    <nav ref={navRef} className={navClassName}>
      <div className="px-4 py-3">
        <div className="flex items-center justify-between">
          {brand(<button
            onClick={handleScrollToTop}
            className={BRAND_CLS}
            aria-label={t('nav.home')}
          >
            <img {...editAttrs(editing, 'logoImageName', 'image')}
              src={ImagesService.getInstance().getImage(websiteConfig.logoImageName)}
              onError={handleSquareImageError}
              // src={isPreview && websiteConfig.logoImageName?.startsWith('blob:') ? websiteConfig.logoImageName : globals.imagesUrl + websiteConfig.logoImageName}
              alt=""
              className="h-12 w-12 rounded-full object-cover flex-shrink-0"
            />
            <span {...editAttrs(editing, 'businessName')} className={`${NAME_CLS} text-lg sm:text-xl lg:text-2xl`}>
              {websiteConfig.businessName}
            </span>
          </button>)}

          <div className="hidden md:flex items-center gap-8 min-w-0">
            {linksRow('flex items-center gap-8', linkCls)}

            {languageSwitcher && <LanguageSwitcher />}

            {showDarkMode && (
              <button
                onClick={toggleDarkMode}
                className={`p-2 rounded-full transition-colors ${isScrolled
                  ? 'bg-light-gray dark:bg-dark-surface hover:bg-primary/10 dark:hover:bg-primary-dark/10'
                  : 'bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20'
                  }`}
                aria-label={t('common.toggle_dark_mode', { defaultValue: 'Toggle dark mode' })}
              >
                {!darkMode ? (
                  <Moon className="h-5 w-5 text-light-text dark:text-dark-text" />
                ) : (
                  <Sun className="h-5 w-5 text-light-text dark:text-dark-text" />
                )}
              </button>
            )}
          </div>

          <button
            ref={menuButtonRef}
            onClick={() => setIsOpen(!isOpen)}
            className={`${cramped ? '' : 'md:hidden'} p-2`}
            aria-label={isOpen ? t('nav.close_menu') : t('nav.open_menu')}
            aria-expanded={isOpen}
          >
            {isOpen ? (
              <X className="h-6 w-6 text-light-text dark:text-dark-text" />
            ) : (
              <Menu className="h-6 w-6 text-light-text dark:text-dark-text" />
            )}
          </button>
        </div>

        <div
          ref={mobileMenuRef}
          className={`${cramped ? '' : 'md:hidden'} overflow-hidden transition-all duration-300 ${isOpen
            ? 'max-h-[25rem] opacity-100 visible pt-4 pb-6'
            : 'max-h-0 opacity-0 invisible'
            }`}
        >
          {menuItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="block py-3 text-lg text-light-text dark:text-dark-text hover:text-primary dark:hover:text-primary-dark transition-colors"
              onClick={handleLinkClick}
            >
              {item.label}
            </a>
          ))}

          <div className="flex items-center gap-4 pt-4 border-t border-light-gray/20 dark:border-dark-gray/20 mt-4">
            {languageSwitcher && <LanguageSwitcher />}

            {showDarkMode && (
              <button
                onClick={toggleDarkMode}
                className={`p-2 rounded-full transition-colors ${isScrolled
                  ? 'bg-light-gray dark:bg-dark-surface hover:bg-primary/10 dark:hover:bg-primary-dark/10'
                  : 'bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20'
                  }`}
                aria-label={t('common.toggle_dark_mode', { defaultValue: 'Toggle dark mode' })}
              >
                {!darkMode ? (
                  <Moon className="h-5 w-5 text-light-text dark:text-dark-text" />
                ) : (
                  <Sun className="h-5 w-5 text-light-text dark:text-dark-text" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;