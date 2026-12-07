import { useEffect } from 'react';
import { WebsiteConfig } from '../models/WebsiteConfig';
import type { CardStyle, FontFamily } from '../models/DesignConfig';
import { ensureReadable, bestTextOn, mutedAlphaFloor, MUTED_ALPHAS } from '../services/contrast';

// LT-755: Space Mono is retired. Its Hebrew face (Cousine) drew Hebrew as a
// typewriter with wide gaps between the letters, and a mono body looked odd in
// every language. No build draws it any more; a site saved with it shows the
// sans its style pairs with instead (no data migration).
type LiveFont = Exclude<FontFamily, 'spacemono'>;
const RETIRED_HEADING: Record<'spacemono', LiveFont> = { spacemono: 'archivo' };
const RETIRED_BODY: Record<'spacemono', LiveFont> = { spacemono: 'inter' };
/** The family a stored font token draws: a retired one maps to its replacement. */
export const headingFontOf = (font: FontFamily | undefined): LiveFont | undefined =>
    font === 'spacemono' ? RETIRED_HEADING[font] : font;
export const bodyFontOf = (font: FontFamily | undefined): LiveFont | undefined =>
    font === 'spacemono' ? RETIRED_BODY[font] : font;

export const FONT_STACK: Record<LiveFont, string> = {
    inter: "'Inter', sans-serif",
    raleway: "'Raleway', sans-serif",
    playfair: "'Playfair Display', serif",
    montserrat: "'Montserrat', sans-serif",
    poppins: "'Poppins', sans-serif",
    anton: "'Anton', 'Arial Narrow', sans-serif",
    archivo: "'Archivo', 'Helvetica Neue', sans-serif",
    cormorant: "'Cormorant Garamond', Georgia, serif",
    bellefair: "'Bellefair', Georgia, serif",
    secularone: "'Secular One', sans-serif",
    varela: "'Varela Round', sans-serif",
    sora: "'Sora', sans-serif",
};

// Hebrew-capable counterpart per family, so RTL sites keep the preset's
// typographic personality instead of all collapsing to Rubik (LT-039).
// Rubik stays in every stack as the fallback: it covers Arabic, which the
// Hebrew-focused families do not, so Arabic glyphs fall through per-character.
// Bellefair, Secular One and Varela Round ship Hebrew natively (LT-093).
// Every family draws its own Hebrew face (LT-320): archivo, sora and
// montserrat used to share Heebo, Assistant and Secular One with inter,
// raleway and secularone, so picking them in the editor changed nothing.
export const RTL_HEADING_STACK: Record<LiveFont, string> = {
    inter: "'Heebo', 'Rubik', sans-serif",
    raleway: "'Assistant', 'Rubik', sans-serif",
    playfair: "'Frank Ruhl Libre', 'Rubik', serif",
    montserrat: "'Miriam Libre', 'Rubik', sans-serif",
    poppins: "'Rubik', sans-serif",
    anton: "'Karantina', 'Rubik', sans-serif",
    archivo: "'IBM Plex Sans Hebrew', 'Rubik', sans-serif",
    cormorant: "'David Libre', 'Rubik', serif",
    bellefair: "'Bellefair', 'Rubik', serif",
    secularone: "'Secular One', 'Rubik', sans-serif",
    varela: "'Varela Round', 'Rubik', sans-serif",
    sora: "'Alef', 'Rubik', sans-serif",
};

// Secular One is display-only (single weight), so secularone bodies get Heebo.
// Same reasoning for anton bodies (Karantina is condensed display).
export const RTL_BODY_STACK: Record<LiveFont, string> = {
    inter: "'Heebo', 'Rubik', sans-serif",
    raleway: "'Assistant', 'Rubik', sans-serif",
    playfair: "'Frank Ruhl Libre', 'Rubik', serif",
    montserrat: "'Miriam Libre', 'Rubik', sans-serif",
    poppins: "'Rubik', sans-serif",
    anton: "'Heebo', 'Rubik', sans-serif",
    archivo: "'IBM Plex Sans Hebrew', 'Rubik', sans-serif",
    cormorant: "'David Libre', 'Rubik', serif",
    bellefair: "'Bellefair', 'Rubik', serif",
    secularone: "'Heebo', 'Rubik', sans-serif",
    varela: "'Varela Round', 'Rubik', sans-serif",
    sora: "'Alef', 'Rubik', sans-serif",
};

// Card style → CSS-var bundle. `bgOpacity` < 1 is what makes "glass" read as
// translucent over the blurred backdrop.
const CARD_STYLES: Record<CardStyle, {
    shadow: string; borderWidth: string; borderColor: string; blur: string; bgOpacity: string;
}> = {
    flat:     { shadow: 'none',                          borderWidth: '0px', borderColor: 'transparent',          blur: '0px',  bgOpacity: '1' },
    elevated: { shadow: '0 4px 24px 0 rgba(0,0,0,0.10)', borderWidth: '0px', borderColor: 'transparent',          blur: '0px',  bgOpacity: '1' },
    glass:    { shadow: '0 4px 24px 0 rgba(0,0,0,0.08)', borderWidth: '1px', borderColor: 'rgba(255,255,255,0.18)', blur: '12px', bgOpacity: '0.55' },
    bordered: { shadow: 'none',                          borderWidth: '1px', borderColor: 'rgba(128,128,128,0.25)', blur: '0px',  bgOpacity: '1' },
};

export const useTheme = (config: WebsiteConfig | null, isPreview = false) => {
    useEffect(() => {
        if (!config) return;

        const root = document.documentElement;
        const { pallete, design } = config;

        const hexToRgb = (hex: string) => {
            const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return result
                ? `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}`
                : null;
        };

        // Palette colors
        root.style.setProperty('--color-primary', hexToRgb(pallete.colorPrimary));
        root.style.setProperty('--color-primary-dark', hexToRgb(pallete.colorPrimaryDark));
        root.style.setProperty('--color-light-bg', hexToRgb(pallete.colorLightBg));
        root.style.setProperty('--color-light-surface', hexToRgb(pallete.colorLightSurface));
        root.style.setProperty('--color-light-gray', hexToRgb(pallete.colorLightGray));
        root.style.setProperty('--color-light-text', hexToRgb(pallete.colorLightText));
        root.style.setProperty('--color-dark-bg', hexToRgb(pallete.colorDarkBg));
        root.style.setProperty('--color-dark-surface', hexToRgb(pallete.colorDarkSurface));
        root.style.setProperty('--color-dark-gray', hexToRgb(pallete.colorDarkGray));
        root.style.setProperty('--color-dark-text', hexToRgb(pallete.colorDarkText));

        // Contrast guardrails (LT-060): text roles never render raw primary.
        // "readable" = primary nudged (hue kept) until it clears WCAG 4.5:1
        // against the background it is drawn on; "on-primary" = the better of
        // white/near-black for content sitting on a primary fill. Decorative
        // fills, gradients and blobs keep the exact palette color.
        const primaryReadable = ensureReadable(pallete.colorPrimary, pallete.colorLightBg, 4.5);
        const primaryDarkReadable = ensureReadable(pallete.colorPrimaryDark, pallete.colorDarkBg, 4.5);
        root.style.setProperty('--color-primary-readable', hexToRgb(primaryReadable));
        root.style.setProperty('--color-primary-dark-readable', hexToRgb(primaryDarkReadable));
        root.style.setProperty('--color-on-primary', hexToRgb(bestTextOn(pallete.colorPrimary)));
        root.style.setProperty('--color-on-primary-dark', hexToRgb(bestTextOn(pallete.colorPrimaryDark)));

        // LT-356: muted text (`text-light-text/60` …) never fades below 4.5:1.
        // Each step reads max(its own alpha, the palette's floor) through the
        // --mt-* vars index.css puts on those classes; a step that already
        // passes keeps its own look.
        const floorLight = mutedAlphaFloor(pallete.colorLightText, [pallete.colorLightBg, pallete.colorLightSurface]);
        const floorDark = mutedAlphaFloor(pallete.colorDarkText, [pallete.colorDarkBg, pallete.colorDarkSurface]);
        for (const alpha of MUTED_ALPHAS) {
            const step = Math.round(alpha * 100);
            root.style.setProperty(`--mt-l-${step}`, String(Math.max(alpha, floorLight)));
            root.style.setProperty(`--mt-d-${step}`, String(Math.max(alpha, floorDark)));
        }

        if (!design) return;

        // Border radius
        const radiusMap: Record<string, string> = {
            none: '0px', sm: '0.25rem', md: '0.5rem', lg: '1rem', xl: '1.5rem', full: '9999px',
        };
        root.style.setProperty('--radius', radiusMap[design.borderRadius] ?? '1rem');

        // Card style
        const card = CARD_STYLES[design.cardStyle] ?? CARD_STYLES.elevated;
        root.style.setProperty('--card-shadow', card.shadow);
        root.style.setProperty('--card-border-width', card.borderWidth);
        root.style.setProperty('--card-border-color', card.borderColor);
        root.style.setProperty('--card-blur', card.blur);
        root.style.setProperty('--card-bg-opacity', card.bgOpacity);

        // Font pairing — heading and body resolved independently, with a
        // parallel RTL pair consumed by the [dir="rtl"] rules in index.css.
        const headingFont = headingFontOf(design.headingFont);
        const bodyFont = bodyFontOf(design.bodyFont);
        root.style.setProperty('--font-heading', (headingFont && FONT_STACK[headingFont]) || FONT_STACK.raleway);
        root.style.setProperty('--font-body', (bodyFont && FONT_STACK[bodyFont]) || FONT_STACK.inter);
        root.style.setProperty('--font-heading-rtl', (headingFont && RTL_HEADING_STACK[headingFont]) || RTL_HEADING_STACK.raleway);
        root.style.setProperty('--font-body-rtl', (bodyFont && RTL_BODY_STACK[bodyFont]) || RTL_BODY_STACK.inter);

        // Animation duration
        const animDurationMap: Record<string, string> = { none: '0s', minimal: '0.15s', full: '0.6s' };
        root.style.setProperty('--anim-duration', animDurationMap[design.animLevel] ?? '0.6s');

        // Density + type scale drive whitespace and heading sizes via CSS hooks.
        root.dataset.density = design.density;
        root.dataset.typeScale = design.typeScale;

        // Heading accent shape — consumed by the .heading-accent rules.
        root.dataset.headingAccent = design.headingAccent ?? 'bar';

        // Dark-first vibes (LT-093): the preset decides what a first-time
        // visitor sees; a visitor's own toggle (localStorage) wins on real
        // sites. In PREVIEW (the register/dashboard builders) the design's
        // default always applies — the owner must see the site as a
        // first-time visitor would, not through their own months-old toggle
        // stored on the shared preview origin (LT-098: that toggle was
        // silently forcing every dark-first vibe to render light).
        if (isPreview) {
            root.classList.toggle('dark', design.defaultTheme === 'dark');
        } else if (design.defaultTheme === 'dark' && localStorage.getItem('darkMode') === null) {
            root.classList.add('dark');
        }

    }, [config, isPreview]);
};
