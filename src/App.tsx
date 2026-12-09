import { useState, useEffect, useRef, useMemo, useCallback, Fragment, Suspense, cloneElement, isValidElement, type ReactNode, type ReactElement } from 'react';
import { Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';

// Components & Services
import Navbar from './components/Layout/Navbar';
import Hero from './components/Layout/Hero';
import { headlineItemsOf } from './components/Layout/heroes/headline';
import About from './components/Layout/About';
import Testimonials from './components/Layout/Testimonials';
import Faq from './components/Layout/Faq';
import Contact from './components/Layout/Contact';
import Footer from './components/Layout/Footer';
import IntroPopup from './components/IntroPopup';
import ContactButton from './components/ContactButton';
import SiteLighty from './components/SiteLighty/SiteLighty';
import LightorBadge from './components/LightorBadge';
import ErrorBoundary from './components/ErrorBoundary';
import NotFound from './components/NotFound';
import SiteNotActive from './components/SiteNotActive';
import { classifyConfigFailure } from './services/configFailure';
import ShortManageLink from './components/ShortManageLink';
import Loading from './components/Loading';
import SectionDivider, { type SectionTone } from './components/SectionDivider';
import { mainCta, takesBookings } from './services/siteMode';
import { sectionsOnPage, shownBlocks } from './services/pageSections';
import { linkFrom } from './services/siteNav';
import { blogLooksOf, blogSectionLayoutOf } from './services/blogLooks';
import { parsePost, previewPostsOf, type Post } from './models/Post';
import { sitePageOf } from './services/sitePages';
import { SiteNavContext } from './services/siteNav';
import { SitePicturesContext, sitePicturesOf } from './services/sitePictures';
import { ProductInquiryContext, type ProductInquiry } from './services/productAction';
import { draftProducts, productsHavePage } from './models/Product';
import { pickBandSlot } from './services/bandSlot';

// Contexts & Hooks
import { useLanguage, Language } from './contexts/LanguageContext';
import { WebsiteConfig } from './models/WebsiteConfig';
import { keyPreviewQuestions } from './models/BookingField';
import { DesignConfig, type FooterLayout, type ProductsLayout } from './models/DesignConfig';
import WebConfigService from './services/WebConfigService';
import { readInlineConfig, sameConfig, languageAfterRefresh } from './services/edgeShell';
import { getSiteJitter, createRng } from './services/seed';
import { scaleOf, spacingOf, SPACING_CLASS, pickInvert, pickInterludeSlot } from './services/artDirection';
import GenerateReveal from './components/GenerateReveal';
import ComposedPage from './components/blocks/ComposedPage';
import ImagesService from './services/ImagesService';
import { useTheme } from './hooks/useTheme';
import { useSectionDeepLinks } from './hooks/useSectionDeepLinks';
import { reportClientError } from './services/ErrorReportingService';
import EditSection from './components/EditSection';
import { EditContext, elementForSection, elementsForPath, type EditTarget, type EditorToSite, type LayoutBlock, type SiteToEditor } from './services/editMode';
import { legacyLayout } from './services/legacyLayout';
import { scrollToSection } from './utils/sections';
import { awaitsPreviewData } from './services/previewMode';
import { countsHere, noteVisit } from './services/visits';
import { outsideHostConfig, siteNameNow } from './services/site';
import AccessibilityMenu from './components/a11y/AccessibilityMenu';
import AccessibilityStatement from './components/a11y/AccessibilityStatement';
import { setA11yMenuEnabled } from './services/a11yPrefs';
import { withoutPaidDesigns } from './services/paidDesigns';
import { useStill } from './hooks/useA11yPrefs';
import { optionalPart, part, partLoaded, partsFor, preloadParts } from './designs/parts';
import { SiteCountryContext } from './utils/siteFormats';
import { siteCountry } from './utils/phone';

// LT-603: the sections and pages only some sites draw come in their own
// files, loaded by what the config names (designs/parts.tsx).
const Portfolio = part('gallery', (m) => m.default);
const Schedule = part('schedule', (m) => m.default);
const ManageAppointment = part('manage', (m) => m.default);
const ServicesLedger = part('ledger', (m) => m.default);
const BookingBand = part('bookingBand', (m) => m.default);
const Products = part('products', (m) => m.default);
const ProductPage = part('productPage', (m) => m.default);
const ProductsPage = part('productsPage', (m) => m.default);
const Interlude = part('interlude', (m) => m.default);
// LT-610: the blog's section, its page and a post's.
const BlogSection = part('blogSection', (m) => m.default);
const BlogPage = part('blogPage', (m) => m.default);
const PostPage = part('postPage', (m) => m.default);
// LT-764: the editor's layer over the page; only a site the editor drives
// fetches it (drawn only while editing).
const EditOverlay = optionalPart('editOverlay', (m) => m.default);

/** The parts a config draws here, then the config (LT-603): nothing pops in late. */
const withParts = (config: WebsiteConfig, apply: () => void): void => {
  const need = partsFor(config, window.location.pathname).now;
  if (need.every(partLoaded)) apply();
  else void preloadParts(need).then(apply);
};

// Origins permitted to drive this app through a PREVIEW_DATA postMessage.
// Only the register and dashboard apps embed the public site in an iframe for
// live preview; no other page may inject a config.
const PREVIEW_PARENT_HOSTNAMES = new Set([
  'register.lightor.app',
  'dashboard.lightor.app',
]);

// LT-243: the dashboard inside the native app. Its WebView's own origin is
// `capacitor://app.lightor.app` on iOS and `https://app.lightor.app` on
// Android (dashboard capacitor.config.ts); without these the app's preview
// stayed empty.
const NATIVE_APP_HOSTNAME = 'app.lightor.app';

const LOCAL_DEV_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

// The origin is parsed and compared by hostname rather than string-matched.
// A naive check such as origin.endsWith('.lightor.app') is defeated by
// look-alike hosts like "https://evil-lightor.app" or
// "https://register.lightor.app.attacker.com".
const isAllowedPreviewOrigin = (origin: string): boolean => {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    // Opaque origins (sandboxed iframes, file://) arrive as the string "null".
    return false;
  }

  // Trusted parents are always served over TLS in production.
  if (PREVIEW_PARENT_HOSTNAMES.has(url.hostname)) return url.protocol === 'https:';
  if (url.hostname === NATIVE_APP_HOSTNAME) return url.protocol === 'https:' || url.protocol === 'capacitor:';

  // Local development: any port, http or https. Gated on the dev build so a
  // production bundle never trusts a locally-served page — Vite statically
  // replaces import.meta.env.DEV, so this branch is dropped entirely at build.
  if (!import.meta.env.DEV) return false;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return LOCAL_DEV_HOSTNAMES.has(url.hostname);
};

/**
 * LT-243: a message to the editor that embeds this page. Replies go to the
 * origin the editor's own messages came from (http only exists in dev, where
 * the allow-list admits localhost). A `capacitor:` origin is not one
 * `postMessage` can target (its URL has an opaque origin), and LT_READY goes
 * out before the editor has spoken, so those use `'*'` — what travels is only
 * which field was clicked, never data.
 */
const postToEditor = (message: SiteToEditor, origin: string | null) => {
  if (window.parent === window) return;
  window.parent.postMessage(message, origin && /^https?:\/\//.test(origin) ? origin : '*');
};

function MainContent() {
  // LT-539: every address of the site runs through here, one shell around its pages.
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const page = sitePageOf(location.pathname);
  const atHome = page.kind === 'home';
  const siteNav = useMemo(() => ({ atHome, go: (href: string) => navigate(href) }), [atHome, navigate]);
  // LT-545: the editor's page switcher moves the frame, from a listener registered once.
  const navigateRef = useRef(navigate);
  useEffect(() => { navigateRef.current = navigate; }, [navigate]);
  const pathRef = useRef(location.pathname);
  useEffect(() => { pathRef.current = location.pathname; }, [location.pathname]);
  // LT-540: the product the visitor is asking about, for the contact form.
  const [inquiry, setInquiry] = useState<ProductInquiry | null>(null);
  // A new address opens at its top; the back button keeps the browser's place.
  useEffect(() => {
    if (navigationType === 'PUSH' && !location.hash) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);
  const [config, setConfig] = useState<WebsiteConfig | null>(null);
  // LT-763: whether this page has the contact form a product's inquiry goes to: a product's page
  // draws the contact section under the product, the home page holds it or not (`sectionsOnPage`).
  const formShown = !config || (page.kind === 'product' ? !!config.components?.contact : sectionsOnPage(config).contact);
  const inquiryState = useMemo(() => ({ inquiry, setInquiry, formShown }), [inquiry, formShown]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPreview, setIsPreview] = useState<boolean>(false);
  // LT-610: the dashboard's post before it is published, drawn at its address in the preview only.
  const [previewPost, setPreviewPost] = useState<Post | null>(null);
  // LT-657: the sample posts of a wizard's build, whole, so each opens its own page in the preview.
  const [previewPosts, setPreviewPosts] = useState<Post[]>([]);
  // LT-387: the register wizard's preview shows Lighty as a demo - every new
  // account's site has him (Plus is free at first), though its config does not say so yet.
  const [assistantDemo, setAssistantDemo] = useState(false);
  // LT-200: the business exists but its site is not live yet (API 403).
  const [inactive, setInactive] = useState<boolean>(false);
  // Counts the generations the register wizard has posted with `generate` —
  // each one replays the section-by-section cascade (0 = never, no cascade).
  const [generateSeq, setGenerateSeq] = useState(0);
  const isPreviewRef = useRef(false);
  // LT-603: the newest preview config; an older one whose parts arrive later is dropped.
  const previewSeqRef = useRef(0);
  const { language, setLanguage, setContentLanguage, t } = useLanguage();
  // LT-346: framer-motion holds still too when motion is reduced.
  const still = useStill();
  // LT-243: the dashboard's site editor — on while it says so, with the
  // field or section it has selected; replies go to the origin it wrote from.
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState<EditTarget | null>(null);
  const editorOriginRef = useRef<string | null>(null);
  // LT-252: a legacy page tells the editor the sections it draws, in order,
  // as the blocks it would be (services/legacyLayout.ts) — drawn into the
  // first ref while the page renders, posted when it changes.
  const layoutRef = useRef('');
  const sentLayoutRef = useRef('');

  // Keep a stable ref to setLanguage so the message listener never needs to
  // re-register when the context returns a new function reference.
  const setLanguageRef = useRef(setLanguage);
  useEffect(() => { setLanguageRef.current = setLanguage; }, [setLanguage]);

  // The language on screen, for the config refresh below, which resolves
  // long after the render that set it (LT-209).
  const languageRef = useRef(language);
  useEffect(() => { languageRef.current = language; }, [language]);

  // Listen for preview data from a parent window (iframe preview mode).
  // Empty deps: register once on mount and never tear down mid-session.
  // Using setLanguageRef avoids stale closures without causing re-registration,
  // which was the root cause of dropped postMessages (listener was briefly
  // absent right after each setLanguage call triggered effect cleanup).
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const kind = event.data?.type;
      if (kind === 'LT_EDIT' || kind === 'LT_SELECT_PATH' || kind === 'LT_SCROLL_TO' || kind === 'LT_GO') {
        if (!isAllowedPreviewOrigin(event.origin)) return;
        editorOriginRef.current = event.origin;
        const msg = event.data as EditorToSite;
        if (msg.type === 'LT_GO') {
          // LT-545: only an address of the site's own pages.
          const kindOf = typeof msg.path === 'string' ? sitePageOf(msg.path).kind : 'missing';
          if (kindOf === 'home' || kindOf === 'products' || kindOf === 'product' || kindOf === 'blog' || kindOf === 'post') navigateRef.current(msg.path);
        } else if (msg.type === 'LT_EDIT') {
          setEditing(!!msg.on);
          if (!msg.on) setSelection(null);
          sentLayoutRef.current = '';
        } else if (msg.type === 'LT_SELECT_PATH') {
          setSelection(msg.path || msg.section ? { path: msg.path ?? null, section: msg.section ?? null } : null);
        } else {
          // LT-252: a section the owner just added arrives with the next
          // PREVIEW_DATA, a moment after this message — look again for a
          // while. At the top (a phone, the panel over the lower screen) it
          // lands clear of the site's own navbar, as a menu link does.
          let tries = 0;
          const scroll = () => {
            const el = msg.path ? elementsForPath(document, msg.path)[0] : msg.section ? elementForSection(document, msg.section) : null;
            const target = el && getComputedStyle(el).display === 'contents' ? el.firstElementChild : el;
            if (target && msg.block === 'start') scrollToSection(target);
            else if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            else if (++tries < 20) setTimeout(scroll, 100);
          };
          scroll();
        }
        return;
      }
      if (event.data?.type === 'PREVIEW_DATA') {
        // Reject config injected by any page that is not a trusted preview parent.
        if (!isAllowedPreviewOrigin(event.origin)) {
          console.warn('[lightor-front] Ignored PREVIEW_DATA from untrusted origin:', event.origin);
          return;
        }
        isPreviewRef.current = true;
        editorOriginRef.current = event.origin;
        // The parent posts a plain JSON config. Run it through fromJSON so a
        // stylePreset expands into concrete design tokens exactly as it does
        // for a real site — previously the raw cast skipped expansion and
        // previews rendered with default tokens instead of the preset (LT-039).
        // LT-202: the AI's proposed questions have no server key yet.
        const payload = keyPreviewQuestions(event.data.config);
        const draftPost = parsePost((event.data.config as { previewPost?: unknown } | null)?.previewPost);
        const samplePosts = previewPostsOf(event.data.config);
        let cfg: WebsiteConfig;
        try {
          cfg = WebsiteConfig.fromJSON(payload);
        } catch (err) {
          // Tolerate partial preview payloads rather than blanking the
          // preview — but NEVER silently drop the design (LT-104: a throw
          // above used to strip preset expansion, so every onboarding
          // preview rendered generic while the saved site rendered styled).
          console.warn('[lightor-front] PREVIEW_DATA failed full parsing; rendering leniently:', err);
          // LT-570: a plan without the paid designs shows their sections' defaults here too.
          const raw = ((payload as { motion?: unknown })?.motion === false ? withoutPaidDesigns(payload) : payload) as WebsiteConfig;
          try {
            (raw as { design: unknown }).design = DesignConfig.fromJSON((raw as { design: unknown }).design);
          } catch { /* keep whatever design the payload carried */ }
          cfg = raw;
        }
        // LT-603: the page on screen stays until the parts this config draws
        // have arrived (a design just picked in the editor or the wizard).
        const seq = ++previewSeqRef.current;
        const demo = event.data.assistantDemo === true;
        const generate = !!event.data.generate;
        withParts(cfg, () => {
          if (seq !== previewSeqRef.current) return;
          setConfig(cfg);
          setIsPreview(true);
          setPreviewPost(draftPost);
          setPreviewPosts(samplePosts);
          setAssistantDemo(demo);
          setLoading(false);
          setLanguageRef.current(cfg.defaultLanguage as Language);
          if (generate) {
            // LT-554: a new build starts at its home page, whichever product of the last was open.
            if (pathRef.current !== '/') navigateRef.current('/');
            // Start the show from the top — the previous preview may be scrolled.
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            setGenerateSeq((n) => n + 1);
          }
        });
      }
    };
    window.addEventListener('message', handleMessage);
    // LT-243: tell the parent the listener is up, so it need not guess when
    // to post the config (both parents waited 500 ms after onLoad).
    if (window.self !== window.top) postToEditor({ type: 'LT_READY' }, null);

    // Safety valve: if we are inside an iframe and the parent never sends
    // PREVIEW_DATA (message lost in a race, or X-Frame-Options blocked
    // embedding), stop the infinite loading spinner after 6 seconds so the
    // user sees something useful instead of spinning forever.
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    if (awaitsPreviewData()) {
      fallbackTimer = setTimeout(() => {
        if (!isPreviewRef.current) {
          console.warn('[lightor-front] PREVIEW_DATA not received within 6 s - releasing loading state.');
          setLoading(false);
        }
      }, 6000);
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      clearTimeout(fallbackTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load Config from backend (skipped when preview data has already arrived)
  useEffect(() => {
    const loadConfig = async () => {
      // A framed preview waits for the editor's postMessage instead. `?preview`
      // alone no longer does on the live site (LT-315): see awaitsPreviewData.
      if (awaitsPreviewData() || isPreviewRef.current) {
        console.log("Iframe/Preview detected.");
        const style = document.createElement('style');
        console.log(style);
        
        style.textContent = '::-webkit-scrollbar{display:none}html,body{scrollbar-width:none;-ms-overflow-style:none}';
        document.head.appendChild(style);
        return;
      }

      try {
        // LT-661: the first label on a Lightor host, as always. On a
        // business's own domain the inlined config names the site; without
        // one the name is not known yet, and the API is asked by host below.
        const subdomain = siteNameNow();

        // The edge shell (LT-194) inlined this host's config: paint from it
        // now — no first round trip — and let the API correct it in the
        // background, since the edge holds a copy up to a minute old. The
        // shell also wrote the title and meta tags, so none of the client
        // side head work below runs on this path.
        const inline = readInlineConfig(document, window.location.hostname);
        if (inline && subdomain !== null) {
          let shellConfig: WebsiteConfig | null = null;
          try {
            shellConfig = WebsiteConfig.fromJSON(inline.config);
          } catch {
            shellConfig = null; // an unparsable shell falls through to the fetch
          }
          if (shellConfig) {
            const shellLanguage = shellConfig.defaultLanguage;
            // LT-603: main.tsx started these before React; usually here already.
            await preloadParts(partsFor(shellConfig, window.location.pathname).now);
            if (isPreviewRef.current) return;
            setConfig(shellConfig);
            setLanguage(shellLanguage as Language);
            void WebConfigService.getInstance()
              .getWebConfig(subdomain)
              .then((fresh) => {
                if (isPreviewRef.current) return;
                if (!sameConfig(fresh, shellConfig)) withParts(fresh, () => { if (!isPreviewRef.current) setConfig(fresh); });
                // The swap carries the owner's default language too (LT-209):
                // it used to be set from the shell's copy only, so a changed
                // default waited for the edge cache to expire.
                const next = languageAfterRefresh(shellLanguage, fresh?.defaultLanguage, languageRef.current);
                if (next) setLanguage(next as Language);
              })
              .catch(() => {
                // The shell's copy stands; a failed refresh is not an error
                // the visitor needs to hear about.
              });
            return;
          }
        }

        // An outside host the edge passed through bare (LT-661): the API
        // answers this host's config in the one call that also names the site.
        const result = subdomain !== null
          ? await WebConfigService.getInstance().getWebConfig(subdomain)
          : WebsiteConfig.fromJSON(await outsideHostConfig());

        if (isPreviewRef.current) return;

        if (result) {
          await preloadParts(partsFor(result, window.location.pathname).now);
          if (isPreviewRef.current) return;
          setConfig(result);
          setLanguage(result.defaultLanguage as Language);
          document.title = result.businessName;

          // Helper for SEO Meta Tags
          const updateMetaTag = (attrName: 'name' | 'property', attrValue: string, content: string) => {
            let tag = document.querySelector(`meta[${attrName}="${attrValue}"]`);
            if (!tag) {
              tag = document.createElement('meta');
              tag.setAttribute(attrName, attrValue);
              document.head.appendChild(tag);
            }
            tag.setAttribute('content', content);
          };

          updateMetaTag('property', 'og:title', result.businessName);
          const description = result.components?.about?.description
            || (result.conversion === 'lead' ? result.businessName : `Book an appointment at ${result.businessName}`);
          updateMetaTag('name', 'description', description);

          if (result.logoImageName) {
            const logoUrl = ImagesService.getInstance().getImage(result.logoImageName);
            updateMetaTag('property', 'og:image', logoUrl);
          }
        }
      } catch (err: any) {
        // LT-200: a 403 is a site that is not live yet (the owner has not
        // confirmed their email) — an expected state with its own page, not a
        // crash to report. A 404 is no business at all. Anything else is.
        const failure = classifyConfigFailure(err);
        if (failure === 'inactive') setInactive(true);
        if (!isPreviewRef.current && failure === 'error' && process.env.NODE_ENV === 'production') {
          void reportClientError({ error: err.message, stack: err.stack, kind: 'error' });
        }
      } finally {
        if (!isPreviewRef.current) setLoading(false);
      }
    };

    loadConfig();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // LT-513: framed, a hand scrolling in here ends the signup's scroll hint.
  // LT-764 (2026-12-08): reported all the while it goes on (throttled, the
  // glide after the finger included), so the signup's phone screen can hide
  // its floating buttons while the visitor scrolls. Hands only, so the site's
  // own scrolling to a section does not count. Nothing when not framed: the
  // listener's file is fetched only by a framed site (LT-764, the main
  // script's budget).
  useEffect(() => {
    if (window.self === window.top) return;
    let stop: (() => void) | null = null;
    let gone = false;
    void import('./services/handScroll').then(({ reportHandScrolling }) => {
      if (!gone) stop = reportHandScrolling(window, () => postToEditor({ type: 'LT_USER_SCROLL' }, null));
    }).catch(() => undefined);
    return () => { gone = true; stop?.(); };
  }, []);

  useTheme(config, isPreview);
  // LT-603: once the page shows, the parts a visitor is likely to reach next
  // (the products' pages, the contact window) load in the quiet after.
  useEffect(() => {
    if (!config) return;
    const { soon } = partsFor(config, location.pathname);
    if (!soon.length) return;
    const timer = window.setTimeout(() => { void preloadParts(soon); }, 1500);
    return () => window.clearTimeout(timer);
  }, [config, location.pathname]);
  // LT-569: a leads site's visits - one per visitor's half hour, never from a preview or the editor.
  const visitSite = config && !isPreview && !editing && config.conversion === 'lead' ? config.subDomain : null;
  useEffect(() => {
    if (visitSite && countsHere()) noteVisit(visitSite);
  }, [visitSite, location.pathname]);
  // LT-346: <html lang> names the owner's language, whatever the visitor's
  // menu language; the menu's choices apply only where the menu is shown.
  useEffect(() => {
    setContentLanguage?.((config?.defaultLanguage as Language) || null);
    setA11yMenuEnabled(config ? config.accessibilityMenu !== false : true);
  }, [config, setContentLanguage]);
  // LT-222: a shared `/#schedule` lands on its section once the site is drawn.
  useSectionDeepLinks(!loading && !!config && atHome);

  const editState = useMemo(() => ({ editing }), [editing]);
  // LT-658: a post with no picture of its own shows one of the site's.
  const sitePictures = useMemo(() => sitePicturesOf(config), [config]);
  // LT-545: the page in the frame, for the editor's page switcher (a tile clicked there moves it too).
  useEffect(() => {
    if (editing) postToEditor({ type: 'LT_PAGE', path: location.pathname }, editorOriginRef.current);
  }, [editing, location.pathname]);
  useEffect(() => {
    if (!editing || !layoutRef.current || layoutRef.current === sentLayoutRef.current) return;
    sentLayoutRef.current = layoutRef.current;
    postToEditor({ type: 'LT_LAYOUT', blocks: JSON.parse(layoutRef.current) as LayoutBlock[] }, editorOriginRef.current);
  });
  // A click in the editor: select it here at once, and tell the editor.
  const onPick = useCallback((message: SiteToEditor) => {
    if (message.type === 'LT_SELECT') {
      setSelection(message.kind === 'section' ? { path: null, section: message.section } : { path: message.path, section: message.section });
    } else if (message.type === 'LT_DESELECT') {
      setSelection(null);
    }
    postToEditor(message, editorOriginRef.current);
  }, []);

  if (loading) return <Loading isLoading={true} />;
  if (!config) return inactive ? <SiteNotActive /> : <NotFound />;
  // LT-610: the blog's pages exist while the config carries a blog (Pro, a post out).
  const blogPage = page.kind === 'blog' || page.kind === 'post';
  const draftShown = isPreview && page.kind === 'post'
    ? (previewPost?.slug === page.slug ? previewPost : previewPosts.find((post) => post.slug === page.slug))
    : undefined;
  if (page.kind === 'missing' || (blogPage ? !config.blog && !draftShown : !atHome && !config.products?.pages)) return <NotFound />;

  // Build the in-flow content sections with their solid background "tone".
  // The page alternates bg <-> surface; dividers are interleaved between
  // consecutive visible sections (see SectionDivider).
  const divider = config.design?.sectionDivider ?? 'none';
  // Deterministic per-site jitter: same subdomain always renders the same,
  // two same-preset sites still differ (LT-053).
  const jitter = getSiteJitter(config.subDomain);
  const flow: { key: string; tone: SectionTone; node: ReactNode; hidden?: boolean }[] = [];
  // LT-249: a section the owner hid still shows in the site editor — faded,
  // so it can be clicked and shown again. Nowhere else.
  const showSection = (visible: boolean | undefined) => !!visible || editing;
  // LT-167: nothing to book → no schedule, no booking band. LT-199: nor on a leads site.
  const bookable = takesBookings(config.conversion, config.appointmentTypes);
  // LT-763: what the home page really holds; a button or a link only leads there.
  const onPage = sectionsOnPage(config);
  // Vibe sites (LT-093+) opt into every seeded page-level variation; legacy
  // presets and unpresetted sites never reorder or restyle.
  const isVibeSite = (config.design?.sectionHeader ?? 'centered') !== 'centered'
    || config.design?.bookingBand === 'band';

  if (config.components?.hero && showSection(config.components.hero.visible)) {
    flow.push({
      key: 'hero', tone: 'bg', hidden: !config.components.hero.visible, node: (
        <Hero
          config={config.components.hero}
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
          design={config.design}
          jitter={{ posterAlt: jitter.posterAlt, flipPosterSplit: jitter.flipPosterSplit, decorStart: jitter.decorStart }}
          headlineItems={headlineItemsOf(config)}
        />
      )
    });
  }

  if (config.components?.about && showSection(config.components.about.visible)) {
    flow.push({
      key: 'about', tone: 'surface', hidden: !config.components.about.visible, node: (
        <About
          config={config.components.about}
          websiteConfig={{
            address: config.address,
            contact: config.contact,
            social: config.social,
            workingDays: config.workingDays
          }}
          layout={config.design?.aboutLayout}
          featureStyle={config.design?.featureStyle}
          flipSplit={jitter.flipAboutSplit}
          showVisit={!isVibeSite || !config.components?.contact?.visible}
        />
      )
    });
  }

  // LT-109: the vibe-template price ledger, from the business's real
  // services. Only when the preset asks for it and priced services exist.
  if (config.design?.servicesLayout === 'ledger' && (config.appointmentTypes ?? []).some((a) => a?.name)) {
    const tone = flow.length && flow[flow.length - 1].tone === 'bg' ? 'surface' as const : 'bg' as const;
    flow.push({
      key: 'services', tone,
      node: <ServicesLedger appointmentTypes={config.appointmentTypes} tone={tone} title={config.components?.services?.title} currency={config.currency} bookable={onPage.schedule} contact={onPage.contact} />
    });
  }

  if (config.components?.portfolio && showSection(config.components.portfolio.visible)) {
    flow.push({
      key: 'portfolio', tone: 'bg', hidden: !config.components.portfolio.visible,
      node: <Portfolio config={config.components.portfolio} layout={config.design?.portfolioLayout} masonryPhase={jitter.masonryPhase} />
    });
  }

  // LT-540: a page from before blocks shows its products where the gallery stands.
  if (config.products?.total) {
    flow.push({
      key: 'products', tone: 'bg',
      node: <Products summary={config.products} config={config.components?.products} layout={config.design?.productsLayout} card={config.design?.productCard} currency={config.currency} phone={config.contact?.phone} />
    });
  }

  // LT-610: a page from before blocks shows the blog's newest after its products.
  if (config.blog) {
    flow.push({
      key: 'blog', tone: 'surface',
      node: <BlogSection blog={config.blog} config={config.components?.blog} layout={blogSectionLayoutOf(undefined, config.design)} businessName={config.businessName} logo={config.logoImageName} timeZone={config.timeZone} />
    });
  }

  // Optional sections (LT-086) — absent/invisible on older configs. Their
  // tone is the opposite of the previous section's, so the bg/surface rhythm
  // and the dividers keep working wherever they slot in.
  if (config.components?.testimonials && showSection(config.components.testimonials.visible) && (config.components.testimonials.items?.length ?? 0) > 0) {
    const tone = flow.length && flow[flow.length - 1].tone === 'bg' ? 'surface' as const : 'bg' as const;
    flow.push({
      key: 'testimonials', tone, hidden: !config.components.testimonials.visible,
      node: <Testimonials config={config.components.testimonials} tone={tone} layout={config.design?.testimonialsLayout} />
    });
  }

  // --- SENSITIVE SECTION: Turnstile protects the Schedule only ---
  if (config.components?.schedule && bookable) {
    flow.push({
      key: 'schedule', tone: 'surface', node: (
        <div id="booking-section" className="relative min-h-[25rem]">
          <Schedule
            hideDescription={config.design?.bookingBand === 'band' && !!config.components?.schedule?.description?.trim()}
            config={config.components.schedule}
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
            header={config.design?.sectionHeader}
            scheduleStyle={config.design?.scheduleStyle}
            headerScale={isVibeSite ? scaleOf('schedule', jitter) : undefined}
          />
        </div>
      )
    });
  }

  if (config.components?.faq && showSection(config.components.faq.visible) && (config.components.faq.items?.length ?? 0) > 0) {
    const tone = flow.length && flow[flow.length - 1].tone === 'bg' ? 'surface' as const : 'bg' as const;
    flow.push({
      key: 'faq', tone, hidden: !config.components.faq.visible,
      node: <Faq config={config.components.faq} tone={tone} faqStyle={config.design?.faqStyle} />
    });
  }

  if (config.components?.contact && showSection(config.components.contact.visible)) {
    flow.push({
      key: 'contact', tone: 'bg', hidden: !config.components.contact.visible, node: (
        <Contact
          config={config.components.contact}
          address={config.address}
          contact={config.contact}
          workingDays={config.workingDays}
          layout={config.design?.contactLayout}
          leadFields={config.leadFields}
          leadsOpen={config.leadsOpen}
          conversion={config.conversion}
          isPreview={isPreview}
        />
      )
    });
  }

  layoutRef.current = '';

  // LT-346: where the statement link can live when the footer is not drawn.
  const footerShown = config.blocks?.length
    ? !!config.components?.footer && config.blocks.some((b) => b.type === 'footer' && !b.mod?.hidden)
    : !!config.components?.footer?.visible;
  const lightyDemo = isPreview && assistantDemo && !editing;
  const assistant = config.assistant || lightyDemo;
  const contactButtonShown = !assistant && !!config.components?.contactButton?.visible;

  // LT-164: `overflow-x-clip` so nothing a tenant's design does (wide
  // containers, vw-scaled poster headings, drifting decor) can widen the page
  // and put a horizontal scroll under it. `clip` rather than `hidden` so this
  // never becomes a scroll container — sticky and anchors keep working.
  return (
    <EditContext.Provider value={editState}>
    <SiteNavContext.Provider value={siteNav}>
    <SitePicturesContext.Provider value={sitePictures}>
    <ProductInquiryContext.Provider value={inquiryState}>
    <SiteCountryContext.Provider value={siteCountry(config.contact?.phone)}>
    <MotionConfig reducedMotion={still ? 'always' : 'user'}>
    <div className="min-h-screen overflow-x-clip bg-light-bg dark:bg-dark-bg transition-colors duration-300">
      {/* LT-346: the first stop for a keyboard: straight past the menu. */}
      {!editing && (
        <a
          href="#main-content"
          onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[70] focus:rounded-lg focus:bg-light-surface focus:dark:bg-dark-surface focus:text-light-text focus:dark:text-dark-text focus:px-4 focus:py-2 focus:shadow-lg"
        >
          {t('a11y.skip')}
        </a>
      )}
      {/* LT-243: the popup would cover the page the owner is editing; the
          editor edits its text from its own list instead. */}
      {config.components?.introPopup?.visible && !editing && (
        <ErrorBoundary><IntroPopup config={config.components.introPopup} /></ErrorBoundary>
      )}

      {config.components?.navbar && showSection(config.components.navbar.visible) && (
        <EditSection id="navbar" type="navbar" hidden={!config.components.navbar.visible}>
          <ErrorBoundary><Navbar websiteConfig={config} isPreview={isPreview} /></ErrorBoundary>
        </EditSection>
      )}

      {/* LT-133: a composed page (blocks present) replaces the section flow
          and the standalone footer; the legacy flow below is untouched. */}
      {!atHome ? (<>
        <main id="main-content" tabIndex={-1} className="outline-none">
          <Suspense fallback={null}>
          {page.kind === 'blog' ? (
            <BlogPage
              businessName={config.businessName}
              logo={config.logoImageName}
              title={config.components?.blog?.title}
              description={config.components?.blog?.description}
              layout={blogLooksOf(config.design).page}
              timeZone={config.timeZone}
              drafts={isPreview ? config.blog?.latest : undefined}
            />
          ) : page.kind === 'post' ? (
            <PostPage
              key={page.slug}
              slug={page.slug}
              draft={draftShown}
              businessName={config.businessName}
              logo={config.logoImageName}
              timeZone={config.timeZone}
              layout={blogLooksOf(config.design).post}
              blogTitle={config.components?.blog?.title}
              cta={(() => {
                const main = mainCta({ conversion: config.conversion, types: config.appointmentTypes, own: config.components?.hero?.cta, onPage }, t);
                // A booking site with nothing to book yet keeps the way to get in touch (as its hero does),
                // where the home page has it (LT-763); else no button.
                return main ? { href: linkFrom(main.href, false), label: main.label } : onPage.contact ? { href: '/#contact', label: t('hero.contact') } : null;
              })()}
            />
          ) : page.kind === 'product' ? (
            <ProductPage
              slug={page.slug}
              businessName={config.businessName}
              logo={config.logoImageName}
              phone={config.contact?.phone}
              currency={config.currency}
              listTitle={config.components?.products?.title}
              cta={config.components?.products?.cta}
              layout={config.design?.productPageLayout}
              card={config.design?.productCard}
              drafts={isPreview ? draftProducts(config.products) : undefined}
              contact={config.components?.contact ? (
                <Contact
                  config={config.components.contact}
                  address={config.address}
                  contact={config.contact}
                  workingDays={config.workingDays}
                  layout="stacked"
                  tone="surface"
                  leadFields={config.leadFields}
                  leadsOpen={config.leadsOpen}
                  conversion="lead"
                  isPreview={isPreview}
                />
              ) : null}
            />
          ) : (
            <ProductsPage
              businessName={config.businessName}
              title={config.components?.products?.title}
              description={config.components?.products?.description}
              // LT-545: its own layout, else the home section's (its block's look first).
              layout={config.design?.productsPageLayout ?? (config.blocks?.find((b) => b.type === 'products')?.variant as ProductsLayout | undefined) ?? config.design?.productsLayout}
              card={config.design?.productCard}
              cta={config.components?.products?.cta}
              currency={config.currency}
              drafts={isPreview ? draftProducts(config.products) : undefined}
            />
          )}
          </Suspense>
        </main>
        {/* The page's own footer block, in its own look: these pages have no blocks. */}
        {config.components?.footer && footerShown && (
          <ErrorBoundary>
            <Footer
              config={config.components.footer}
              appointmentsType={config.appointmentTypes}
              conversion={config.conversion}
              social={config.social}
              businessName={config.businessName}
              logoImageName={config.logoImageName}
              websiteConfig={config.components}
              layout={(config.blocks?.find((b) => b.type === 'footer')?.variant as FooterLayout | undefined) ?? config.design?.footerLayout}
              city={config.address?.city}
              blocks={shownBlocks(config)}
              productsPage={productsHavePage(config.products)}
              onPage={onPage}
              phone={config.contact?.phone}
              products={config.products?.total ? { count: config.products.total, names: (config.products.items ?? []).map((item) => item.name) } : undefined}
            />
          </ErrorBoundary>
        )}
      </>) : config.blocks?.length ? (
        <main id="main-content" tabIndex={-1} className="outline-none">
          <ComposedPage config={config} jitter={jitter} isPreview={isPreview} generateSeq={generateSeq} />
        </main>
      ) : (<>
      <main id="main-content" tabIndex={-1} className="outline-none">
      {(() => {
        // LT-115: seeded page-order variation — some sites lead with the
        // work. Vibe presets only: legacy sites must never reorder (the
        // review caught the ungated draw touching ~40% of old sites).
        // Hidden sections (the editor only) take no part in the seeded layout
        // below: they go back in beside their usual neighbour at the end, so
        // the page around them is drawn exactly as it is live.
        const ordered = flow.filter((e) => !e.hidden);
        if (isVibeSite) {
          // LT-126: a seeded permutation of the middle sections, so the page
          // skeleton itself differs between two same-vibe sites (supersedes
          // the LT-115 about/portfolio swap on vibe sites). The business
          // introduction stays within the first two middle slots; tones stay
          // position-stable so the bg/surface rhythm and dividers survive.
          const MIDDLE = new Set(['about', 'services', 'portfolio', 'testimonials']);
          const slots = ordered.map((e, i) => (MIDDLE.has(e.key) ? i : -1)).filter((i) => i !== -1);
          if (slots.length > 1) {
            const rng = createRng(Math.floor(jitter.orderSeed * 4294967296));
            const perm = slots.map((i) => ordered[i]);
            for (let i = perm.length - 1; i > 0; i--) {
              const j = Math.floor(rng() * (i + 1));
              [perm[i], perm[j]] = [perm[j], perm[i]];
            }
            const a = perm.findIndex((e) => e.key === 'about');
            if (a > 1) {
              const [about] = perm.splice(a, 1);
              perm.splice(rng() < 0.5 ? 0 : 1, 0, about);
            }
            slots.forEach((slot, k) => { ordered[slot] = { ...perm[k], tone: ordered[slot].tone }; });
          }
        }
        // LT-126: one or two middle sections carry the page backdrop (a
        // tinted band, a faded photo bleed, or a stripe pattern) so the page
        // stops being a stack of same-width blocks. Vibe sites only.
        const backdrop = isVibeSite ? (config.design?.backdrop ?? 'none') : 'none';
        const backdropKeys = new Set<string>();
        if (backdrop !== 'none') {
          const candidates = ordered.map((e) => e.key).filter((k) => ['about', 'services', 'portfolio', 'testimonials', 'faq'].includes(k));
          if (candidates.length) {
            const first = Math.floor(jitter.backdropPick * candidates.length) % candidates.length;
            backdropKeys.add(candidates[first]);
            if (candidates.length >= 4) backdropKeys.add(candidates[(first + 2) % candidates.length]);
          }
        }
        // LT-131: one middle section inverts into a dark color block on light
        // pages (a nested `dark` class flips every dark: utility inside it).
        const invertKey = isVibeSite && config.design?.defaultTheme !== 'dark'
          ? pickInvert(ordered.map((e) => e.key), jitter.invertPick, backdropKeys)
          : null;
        // LT-131: a photo interlude between sections — the mission line over
        // a full-bleed photo, or a split photo/statement block.
        if (isVibeSite) {
          const interludeImage = config.components?.portfolio?.items?.[1]?.url || config.components?.hero?.heroImageSrc;
          const slot = interludeImage ? pickInterludeSlot(ordered.map((e) => e.key), jitter.interludePick) : null;
          if (slot !== null && interludeImage) {
            const tone = (ordered[slot] ?? ordered[slot - 1]).tone;
            ordered.splice(slot, 0, {
              key: 'interlude',
              tone,
              node: (
                <Interlude
                  image={interludeImage}
                  imagePath={config.components?.portfolio?.items?.[1]?.url ? 'components.portfolio.items.1.url' : 'components.hero.heroImageSrc'}
                  statement={config.components?.about?.paragraphs?.mission?.trim() || config.components?.hero?.subtitle?.trim() || undefined}
                  statementPath={config.components?.about?.paragraphs?.mission?.trim() ? 'components.about.paragraphs.mission' : 'components.hero.subtitle'}
                  variant={jitter.interludeVariant < 0.5 ? 0 : 1}
                  tone={tone}
                />
              ),
            });
          }
        }
        const hiddenKeys = new Set(flow.filter((e) => e.hidden).map((e) => e.key));
        const noDivider = (key: string) => key === 'booking-band' || key === 'interlude' || backdropKeys.has(key) || key === invertKey || hiddenKeys.has(key);
        // The canvas full-bleed CTA band. LT-119: at a seeded slot that is
        // never directly above (or below) the schedule — there it merely
        // announced the widget beneath it, on every site alike. Only with a
        // real statement to show — an empty band heading is worse than no
        // band.
        // LT-763: the band only leads to the calendar, so only beside it.
        if (config.design?.bookingBand === 'band' && onPage.schedule && config.components?.schedule?.description?.trim()) {
          const slot = pickBandSlot(ordered.map((e) => e.key), jitter.bandSlot);
          if (slot !== null) {
            ordered.splice(slot, 0, {
              key: 'booking-band',
              // Same tone as its neighbour so no divider is drawn against it —
              // the band paints its own primary background edge to edge.
              tone: (ordered[slot] ?? ordered[slot - 1]).tone,
              node: <BookingBand statement={config.components.schedule.description} statementPath="components.schedule.description" label={config.components.hero?.cta} />,
            });
          }
        }
        // Every section learns the vibe's header chrome. (Sections used to
        // also receive a sequential 01/02/03 for the 'label' chrome; the
        // numbers read as clutter next to the title and were dropped.)
        // LT-126: page column width — narrow editorial or wide poster runs.
        const WIDTH_CLASS: Record<string, string> = {
          contained: '',
          narrow: '[&_.container]:max-w-5xl',
          wide: '[&_.container]:max-w-none [&_.container]:px-6 lg:[&_.container]:px-16',
        };
        const widthClass = isVibeSite ? (WIDTH_CLASS[config.design?.sectionWidth ?? 'contained'] ?? '') : '';
        flow.forEach((entry, at) => {
          if (!entry.hidden) return;
          const before = flow.slice(0, at).reverse().find((e) => !e.hidden);
          ordered.splice(before ? ordered.findIndex((e) => e.key === before.key) + 1 : 0, 0, entry);
        });
        if (editing) {
          layoutRef.current = JSON.stringify(legacyLayout(
            ordered.map((e) => ({ key: e.key, hidden: 'hidden' in e && !!e.hidden })),
            {
              aboutLayout: config.design?.aboutLayout,
              hasFeatures: (config.components?.about?.features?.length ?? 0) > 0,
              interludeSplit: jitter.interludeVariant >= 0.5,
              invertKey,
              backdropKeys,
              backdrop,
              spacing: isVibeSite ? (key) => spacingOf(key, jitter) : undefined,
              scale: isVibeSite ? (key) => scaleOf(key, jitter) : undefined,
              footer: config.components?.footer ? { hidden: !config.components.footer.visible } : null,
            },
          ));
        }
        const rendered = ordered.map((s, i) => {
          return (
            <Fragment key={s.key}>
              {/* No shaped divider against the band — it paints its own
                  saturated primary edge to edge (review finding). */}
              {i > 0 && !noDivider(s.key) && !noDivider(ordered[i - 1].key) && (
                <SectionDivider variant={divider} aboveTone={ordered[i - 1].tone} belowTone={s.tone} mirror={jitter.mirrorDividers} />
              )}
              <EditSection id={s.key} type={s.key} hidden={'hidden' in s && !!s.hidden}>
              {(() => {
                const inner = (
                  <GenerateReveal seq={generateSeq} index={i}>
                    <ErrorBoundary>
                      <Suspense fallback={null}>
                      {isValidElement(s.node) && typeof (s.node as ReactElement).type !== 'string'
                        ? cloneElement(s.node as ReactElement, { header: config.design?.sectionHeader, tone: s.tone, reveal: config.design?.revealStyle, headerScale: isVibeSite ? scaleOf(s.key, jitter) : undefined } as Record<string, unknown>)
                        : s.node}
                      </Suspense>
                    </ErrorBoundary>
                  </GenerateReveal>
                );
                // LT-131: breathing room and the inverted color block wrap the
                // section too (the same wrapper carries the backdrop below).
                const extra = [
                  isVibeSite && s.key !== 'interlude' ? SPACING_CLASS[spacingOf(s.key, jitter)] : '',
                  invertKey === s.key ? 'dark' : '',
                ].filter(Boolean).join(' ');
                if (!backdropKeys.has(s.key)) return extra ? <div className={extra}>{inner}</div> : inner;
                // The section paints its own tone; the wrapper overrides it to
                // transparent and supplies the backdrop underneath (isolate
                // keeps -z-10 inside this stacking context).
                return (
                  <div className={`relative isolate bg-light-bg dark:bg-dark-bg [&>section]:!bg-transparent ${extra}`}>
                    {backdrop === 'photo' && config.components?.hero?.heroImageSrc && (
                      <img
                        src={ImagesService.getInstance().getImage(config.components.hero.heroImageSrc)}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 -z-10 w-full h-full object-cover opacity-[0.08] dark:opacity-[0.12]"
                      />
                    )}
                    {backdrop === 'tinted' && <div className="absolute inset-0 -z-10 bg-primary/[0.06] dark:bg-primary-dark/[0.09]" aria-hidden="true" />}
                    {backdrop === 'pattern' && <div className="absolute inset-0 -z-10 lt-pattern" aria-hidden="true" />}
                    {inner}
                  </div>
                );
              })()}
              </EditSection>
            </Fragment>
          );
        });
        return widthClass ? <div className={widthClass}>{rendered}</div> : rendered;
      })()}
      </main>

      {config.components?.footer && showSection(config.components.footer.visible) && (
        <EditSection id="footer" type="footer" hidden={!config.components.footer.visible}>
        <ErrorBoundary>
          <Footer
            config={config.components.footer}
            appointmentsType={config.appointmentTypes}
            conversion={config.conversion}
            social={config.social}
            businessName={config.businessName}
            logoImageName={config.logoImageName}
            websiteConfig={config.components}
            layout={config.design?.footerLayout}
            city={config.address?.city}
            phone={config.contact?.phone}
            products={config.products?.total ? { count: config.products.total, names: (config.products.items ?? []).map((item) => item.name) } : undefined}
            onPage={onPage}
          />
        </ErrorBoundary>
        </EditSection>
      )}
      </>)}

      {/* Free-plan badge — deliberately outside the footer conditional, so
          hiding the footer does not hide it (LT-032). LT-346: the same strip
          carries the accessibility statement's link when there is no footer. */}
      {(config.branding || !footerShown) && (
        <ErrorBoundary><LightorBadge badge={config.branding} statementLink={!footerShown} /></ErrorBoundary>
      )}

      {/* LT-312: the floating corner by plan. Free: the contact button, which the
          owner can hide in the editor. Plus: Lighty, the site's assistant
          (LT-302), with its call and WhatsApp — in the editor and previews only
          his picture, since he talks to visitors only on the live site. The
          register wizard's preview has him as a demo (LT-387). */}
      {!assistant && config.components?.contactButton && showSection(config.components.contactButton.visible) && (
        <EditSection id="contactButton" type="contactButton" hidden={!config.components.contactButton.visible}>
          <ErrorBoundary><ContactButton phone={config.contact.phone} /></ErrorBoundary>
        </EditSection>
      )}
      {config.assistant && (isPreview || editing) && !lightyDemo && (
        <img src="/lighty-support.webp" alt="" aria-hidden="true" className="fixed bottom-3 end-3 z-50 w-20 h-20 object-contain pointer-events-none [filter:drop-shadow(0_6px_10px_rgba(0,0,0,0.25))]" data-testid="site-lighty-still" />
      )}
      {((config.assistant && !isPreview && !editing) || lightyDemo) && (
        <ErrorBoundary><SiteLighty businessName={config.businessName} leadsSite={!bookable} phone={config.contact?.phone} demo={lightyDemo} /></ErrorBoundary>
      )}

      {/* LT-346: the accessibility menu (the owner may hide it) and the
          statement, which every site has. */}
      {config.accessibilityMenu && !editing && (
        <ErrorBoundary><AccessibilityMenu aboveContactButton={contactButtonShown} /></ErrorBoundary>
      )}
      <ErrorBoundary>
        <AccessibilityStatement businessName={config.businessName} phone={config.contact?.phone} bookable={bookable} />
      </ErrorBoundary>

      {editing && <EditOverlay selected={selection} onPick={onPick} />}
    </div>
    </MotionConfig>
    </SiteCountryContext.Provider>
    </ProductInquiryContext.Provider>
    </SitePicturesContext.Provider>
    </SiteNavContext.Provider>
    </EditContext.Provider>
  );
}

// App stays simple, handling routing and global theme
function App() {
  useEffect(() => {
    const savedMode = localStorage.getItem('darkMode');
    if (savedMode === 'true') document.documentElement.classList.add('dark');

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (localStorage.getItem('darkMode') === null) {
        e.matches ? document.documentElement.classList.add('dark') : document.documentElement.classList.remove('dark');
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return (
    <Routes>
      <Route path="/manage/:appointment-id" element={<Suspense fallback={<Loading isLoading={true} />}><ManageAppointment /></Suspense>} />
      {/* The short manage link (LT-336). */}
      <Route path="/m/:code" element={<ShortManageLink />} />
      <Route path="*" element={<MainContent />} />
    </Routes>
  );
}

export default App;