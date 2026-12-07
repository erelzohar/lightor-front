import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { renderHook } from '@testing-library/react';
import { FONT_STACK, RTL_BODY_STACK, RTL_HEADING_STACK, bodyFontOf, headingFontOf, useTheme } from '../../hooks/useTheme';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { WebsiteConfig } from '../../models/WebsiteConfig';

// Read from disk: under vitest a CSS import (even ?raw) comes back empty.
const indexCss = fs.readFileSync(path.resolve(__dirname, '../../index.css'), 'utf8');

/**
 * LT-755: Space Mono drew Hebrew in a typewriter face (Cousine) with wide gaps
 * between the letters. No stack draws a monospace face, and a site saved with
 * the retired token renders a sans.
 */
describe('retired fonts', () => {
  afterEach(() => {
    for (const v of ['--font-heading', '--font-body', '--font-heading-rtl', '--font-body-rtl']) document.documentElement.style.removeProperty(v);
  });

  it('no stack draws a monospace face, in any direction', () => {
    for (const stack of [...Object.values(FONT_STACK), ...Object.values(RTL_HEADING_STACK), ...Object.values(RTL_BODY_STACK)]) {
      expect(stack).not.toMatch(/mono|Cousine|Courier/i);
    }
  });

  it('maps the retired token to a sans: archivo for headings, inter for the body', () => {
    expect(headingFontOf('spacemono')).toBe('archivo');
    expect(bodyFontOf('spacemono')).toBe('inter');
    expect(headingFontOf('anton')).toBe('anton');
    expect(bodyFontOf('raleway')).toBe('raleway');
  });

  it('renders a site saved with Space Mono in normal faces', () => {
    const config = WebsiteConfig.fromJSON({
      ...RAW_AI_RESPONSE_SHAPE,
      design: { ...(RAW_AI_RESPONSE_SHAPE as { design?: object }).design, headingFont: 'spacemono', bodyFont: 'spacemono' },
    });
    renderHook(() => useTheme(config));
    const css = document.documentElement.style;
    expect(css.getPropertyValue('--font-heading')).toBe(FONT_STACK.archivo);
    expect(css.getPropertyValue('--font-body')).toBe(FONT_STACK.inter);
    expect(css.getPropertyValue('--font-heading-rtl')).toBe(RTL_HEADING_STACK.archivo);
    expect(css.getPropertyValue('--font-body-rtl')).toBe(RTL_BODY_STACK.inter);
  });

  it('no longer loads Space Mono or Cousine', () => {
    const imports = indexCss.match(/@import url\([^)]*\)/g) ?? [];
    expect(imports.length).toBeGreaterThan(0);
    for (const line of imports) expect(line).not.toMatch(/Space\+Mono|Cousine/);
  });
});

/** LT-755: Hebrew and Arabic are never tracked out. */
describe('letter-spacing on right-to-left pages', () => {
  const css = indexCss;
  const rule = css.match(/html:is\(\[lang\|="he"\][^{]*\{[^}]*\}/)?.[0] ?? '';

  const spacingOf = (lang: string, cls: string, dir?: string) => {
    document.documentElement.lang = lang;
    document.head.innerHTML = `<style>.tracking-widest{letter-spacing:0.1em}.tracking-\\[0\\.3em\\]{letter-spacing:0.3em}.lt-stage-hint{letter-spacing:0.12em}</style><style>${rule}</style>`;
    document.body.innerHTML = `<span id="t" class="${cls}" ${dir ? `dir="${dir}"` : ''}>מבט</span>`;
    return getComputedStyle(document.getElementById('t')!).letterSpacing;
  };

  afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.lang = '';
  });

  it('is in index.css', () => {
    expect(rule).toContain('letter-spacing: normal');
  });

  it('draws positive tracking at normal spacing on Hebrew and Arabic pages', () => {
    for (const lang of ['he', 'ar', 'he-IL']) {
      for (const cls of ['tracking-widest', 'tracking-[0.3em] uppercase', 'lt-stage-hint']) {
        expect({ lang, cls, spacing: spacingOf(lang, cls) }).toEqual({ lang, cls, spacing: 'normal' });
      }
    }
  });

  it('keeps tracking on other languages and on a left-to-right run', () => {
    expect(spacingOf('en', 'tracking-widest')).toBe('0.1em');
    expect(spacingOf('fr', 'tracking-[0.3em]')).toBe('0.3em');
    expect(spacingOf('he', 'tracking-widest', 'ltr')).toBe('0.1em');
  });
});
