import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import postcss, { type AtRule, type Rule } from 'postcss';
import Announcement from '../../components/blocks/Announcement';
import { WebsiteConfig } from '../../models/WebsiteConfig';
import { EditContext } from '../../services/editMode';
import { withoutPaidDesigns } from '../../services/paidDesigns';
import { RAW_AI_RESPONSE_SHAPE } from '../fixtures/rawAiConfig';
import { sourceText } from '../helpers/sourceText';

/**
 * LT-758 (round 3, Erel's pick, Magic UI's "Animated Shiny Text"): the notice's
 * second look, 'shine': the note in a soft pill, and every few seconds a shine
 * sweeps across its words. A paid design (it moves by itself): the free plan
 * shows the plain strip, which is every notice's look until its owner picks.
 */

let still = false;
vi.mock('../../hooks/useA11yPrefs', async (orig) => ({ ...(await orig<object>()), useStill: () => still }));

let observers: FakeIO[] = [];
class FakeIO {
  cb: IntersectionObserverCallback;
  els: Element[] = [];
  constructor(cb: IntersectionObserverCallback) { this.cb = cb; observers.push(this); }
  observe(el: Element) { this.els.push(el); }
  unobserve() {}
  disconnect() { this.els = []; }
  takeRecords(): IntersectionObserverEntry[] { return []; }
}
const seen = (el: Element, on: boolean) => act(() => {
  for (const io of observers.filter((o) => o.els.includes(el))) io.cb([{ isIntersecting: on, target: el } as unknown as IntersectionObserverEntry], io as unknown as IntersectionObserver);
});

const TEXT = 'חנייה חינם בחצר, הכניסה מהרחוב הצדדי';
const notice = (look?: string, { editing = false, tone }: { editing?: boolean; tone?: 'bg' | 'surface' } = {}) => (
  <EditContext.Provider value={{ editing }}>
    <Announcement text={TEXT} basePath="blocks.b2.props" look={look} tone={tone} />
  </EditContext.Provider>
);

beforeEach(() => {
  still = false;
  observers = [];
  vi.stubGlobal('IntersectionObserver', FakeIO);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the plain strip (the default)', () => {
  it.each([undefined, 'plain', 'sparkle'])('look %s: the strip as it always was', (look) => {
    const { container } = render(notice(look));
    const section = container.firstElementChild as HTMLElement;
    expect(section.tagName).toBe('SECTION');
    expect(section.className).toBe('bg-light-text text-light-bg dark:bg-dark-text dark:text-dark-bg text-sm md:text-base font-semibold text-center py-3 px-4 transition-colors duration-300');
    expect(section.innerHTML).toBe(`<p class="m-0">${TEXT}</p>`);
    expect(observers).toHaveLength(0);
  });
});

describe("'shine': a shine sweeping across the notice's words (paid)", () => {
  it('stands in a soft pill on the page, the bright copy of the words over the dimmed ones, hidden from screen readers', () => {
    render(notice('shine', { tone: 'surface' }));
    const band = screen.getByTestId('announcement-shine');
    expect(band.className).toContain('bg-light-surface');
    const words = band.querySelector('p') as HTMLElement;
    expect(words.textContent).toBe(TEXT);
    // Dimmed between sweeps, never under 4.5:1 (the muted text's floor, LT-356).
    expect(words.className).toContain('text-light-text/70');
    const win = band.querySelector('.lt-shine-win') as HTMLElement;
    expect(win).toHaveAttribute('aria-hidden', 'true');
    expect(win.querySelector('.lt-shine-words')?.textContent).toBe(TEXT);
    expect(win.querySelector('.lt-shine-words')?.className).toContain('text-light-text');
    expect(band.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    // A screen reader reads the words once.
    expect(screen.getAllByText(TEXT).filter((el) => !el.closest('[aria-hidden="true"]'))).toHaveLength(1);
  });

  it('on the page\'s own tone: the pill takes the other one', () => {
    render(notice('shine', { tone: 'bg' }));
    const band = screen.getByTestId('announcement-shine');
    expect(band.className).toContain('bg-light-bg');
    expect(band.firstElementChild?.className).toContain('bg-light-surface');
  });

  it('waits off screen and in a hidden tab', () => {
    render(notice('shine'));
    const band = screen.getByTestId('announcement-shine');
    seen(band, false);
    expect(band).toHaveAttribute('data-asleep');
    seen(band, true);
    expect(band).not.toHaveAttribute('data-asleep');
    act(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(band).toHaveAttribute('data-asleep');
    Reflect.deleteProperty(document, 'hidden');
  });

  it('held still and in the editor: the words whole and nothing sweeps; the editor can pick them', () => {
    still = true;
    const { unmount } = render(notice('shine'));
    let band = screen.getByTestId('announcement-shine');
    expect(band).toHaveAttribute('data-still');
    expect(band.querySelector('.lt-shine-win')).toBeNull();
    expect(band.querySelector('p')?.className).toContain('text-light-text dark:text-dark-text');
    expect(band.querySelector('p')?.className).not.toContain('/70');
    unmount();
    still = false;
    render(notice('shine', { editing: true }));
    band = screen.getByTestId('announcement-shine');
    expect(band.querySelector('.lt-shine-win')).toBeNull();
    expect(band.querySelector('p')).toHaveAttribute('data-lt-edit', 'blocks.b2.props.text');
    expect(observers.flatMap((o) => o.els)).not.toContain(band);
  });
});

// Read from disk: under vitest a CSS import (even ?raw) comes back empty.
const cssText = await sourceText('src/components/blocks/Announcement.css');

describe('its CSS: transforms only, the window and the words in step', () => {
  const css = postcss.parse(cssText);
  const decls = (node: Rule | AtRule) => {
    const out: Record<string, string> = {};
    node.walkDecls((d) => { out[d.prop] = d.value; });
    return out;
  };
  const rule = (selector: string): Rule => {
    let found: Rule | undefined;
    css.walkRules((r) => { if (r.selector === selector && !(r.parent?.type === 'atrule' && (r.parent as AtRule).name === 'keyframes')) found = found ?? r; });
    return found as Rule;
  };
  const frames = (name: string) => {
    let at: AtRule | undefined;
    css.walkAtRules('keyframes', (a) => { if (a.params === name) at = a; });
    return (at!.nodes as Rule[]).map((r): Record<string, string> => ({ at: r.selector, ...decls(r) }));
  };

  it('the window and the words run the same timing, so on screen the words stand still', () => {
    const win = decls(rule('.lt-shine-win')).animation.split(/\s+/);
    const words = decls(rule('.lt-shine-words')).animation.split(/\s+/);
    expect(win.slice(1)).toEqual(words.slice(1));
    const w = frames('lt-shine-win');
    const v = frames('lt-shine-words');
    expect(w.map((f) => f.at)).toEqual(v.map((f) => f.at));
    // Each step the words go back exactly as far as the window goes.
    const flip = (t: string) => t.replace('-100%', '+X').replace('100%', '-100%').replace('+X', '100%');
    w.forEach((f, i) => expect(flip(f.transform)).toBe(v[i].transform));
    for (const f of [...w, ...v]) expect(Object.keys(f).filter((k) => k !== 'at')).toEqual(['transform']);
  });

  it('both wait together off screen; the window shows only its band (no repeat)', () => {
    expect(decls(rule('.lt-shine[data-asleep] .lt-shine-win,\n.lt-shine[data-asleep] .lt-shine-words'))).toMatchObject({ 'animation-play-state': 'paused' });
    expect(decls(rule('.lt-shine-win'))).toMatchObject({ 'mask-repeat': 'no-repeat', '-webkit-mask-repeat': 'no-repeat' });
  });

  it('sweeps the way the page reads', () => {
    expect(decls(rule('[dir="rtl"] .lt-shine'))).toMatchObject({ '--dir': '-1' });
  });

  it('nothing old phones cannot draw', () => {
    const bare = css.clone();
    bare.walkComments((c) => { c.remove(); });
    expect(bare.toString()).not.toMatch(/color-mix|@property|\d(cqw|cqh|cqi|cqb|svh|dvh)\b/);
  });
});

describe('the plan', () => {
  const served = (motion?: boolean) => ({
    ...RAW_AI_RESPONSE_SHAPE,
    ...(motion === undefined ? {} : { motion }),
    blocks: [{ id: 'h', type: 'hero' }, { id: 'a', type: 'announcement', variant: 'shine', props: { text: TEXT } }],
  });

  it('without the paid designs the shining notice is the plain strip; the owner\'s pick is kept', () => {
    const json = served(false);
    expect(WebsiteConfig.fromJSON(json).blocks.find((b) => b.type === 'announcement')?.variant).toBe('plain');
    expect(json.blocks[1].variant).toBe('shine');
    expect(withoutPaidDesigns({ blocks: [{ type: 'announcement', variant: 'plain' }] }).blocks).toEqual([{ type: 'announcement', variant: 'plain' }]);
  });

  it('with them, or in the wizard, it shines', () => {
    expect(WebsiteConfig.fromJSON(served(true)).blocks.find((b) => b.type === 'announcement')?.variant).toBe('shine');
    expect(WebsiteConfig.fromJSON(served()).blocks.find((b) => b.type === 'announcement')?.variant).toBe('shine');
  });
});
