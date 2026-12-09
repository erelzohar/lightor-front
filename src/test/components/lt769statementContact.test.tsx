import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Contact from '../../components/Layout/Contact';
import { ContactConfig } from '../../models/ContactConfig';
import type { ContactLayout } from '../../models/DesignConfig';

/**
 * LT-769 (Erel 2026-12-10) - a restaurant built in the wizard (a booking site) showed a
 * 'statement' contact section with only its small description and its big title: that
 * layout drew its form only on a leads site, and a wizard draft has no phone, mail or
 * address for its details line. Now the form card is there on every site, the line
 * draws only the pieces the site has, and no layout draws an empty mail link.
 */

vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));
vi.mock('../../services/SmsService', () => ({ default: { sendContactMessage: vi.fn() } }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key, language: 'en' }),
}));

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): unknown[] { return []; }
}

beforeEach(() => {
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = NoopObserver;
});

const MOBILE = '+972501234567';
const NO_DAYS: (string | null)[] = Array(7).fill(null);
const ADDRESS = { street: 'Herzl 1', other: '', city: 'Haifa', state: '' };

type Opts = { phone?: string; mail?: string; address?: typeof ADDRESS; conversion?: 'book' | 'lead'; layout?: ContactLayout; leadsOpen?: boolean };
const draw = ({ phone = '', mail = '', address, conversion, layout = 'statement', leadsOpen }: Opts = {}) =>
  render(
    <Contact
      config={new ContactConfig(true, 'Book a table', 'Come eat with us')}
      contact={{ phone, mail }}
      address={address as never}
      workingDays={NO_DAYS}
      layout={layout}
      conversion={conversion}
      leadsOpen={leadsOpen}
    />
  );

/** The details line: the flex row right under the statement's title. */
const detailsLine = (container: HTMLElement) =>
  container.querySelector('#contact-title + div.flex') as HTMLElement | null;

describe('the statement contact layout (LT-769)', () => {
  it('a booking site with no phone, mail or address shows the form, and no empty details line', () => {
    const { container } = draw({ conversion: 'book' });
    expect(container.querySelector('form')).not.toBeNull();
    expect(screen.getByLabelText('contact.form.name')).toBeInTheDocument();
    expect(detailsLine(container)).toBeNull();
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(container.textContent).not.toContain('·');
  });

  it('a booking site with no conversion given (the default) shows the form too', () => {
    const { container } = draw();
    expect(container.querySelector('form')).not.toBeNull();
  });

  it('a leads site is unchanged: the form in its card', () => {
    const { container } = draw({ conversion: 'lead', phone: MOBILE, mail: 'a@b.co' });
    const form = container.querySelector('form') as HTMLElement;
    expect(form).not.toBeNull();
    expect(form.parentElement?.className).toContain('rounded-design-card');
  });

  it('a site whose leads are closed for the month shows the closed card, as the other layouts do', () => {
    const { container } = draw({ conversion: 'book', phone: MOBILE, leadsOpen: false });
    expect(container.querySelector('form')).toBeNull();
    expect(screen.getByTestId('contact-closed')).toBeInTheDocument();
  });

  it('all three pieces: mail, phone and address with a dot between each two', () => {
    const { container } = draw({ phone: MOBILE, mail: 'a@b.co', address: ADDRESS });
    const line = detailsLine(container) as HTMLElement;
    expect(line).not.toBeNull();
    expect(line.querySelector('a[href="mailto:a@b.co"]')?.textContent).toBe('a@b.co');
    expect(line.textContent).toContain('050-1234567');
    expect(line.textContent).toContain('Herzl 1, Haifa');
    expect(line.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
    expect(line.textContent).toBe('a@b.co·050-1234567·Herzl 1, Haifa');
  });

  it.each([
    [{ mail: 'a@b.co' }, 'a@b.co', 0],
    [{ phone: MOBILE }, '050-1234567', 0],
    [{ address: ADDRESS }, 'Herzl 1, Haifa', 0],
    [{ phone: MOBILE, address: ADDRESS }, '050-1234567·Herzl 1, Haifa', 1],
    [{ mail: 'a@b.co', address: ADDRESS }, 'a@b.co·Herzl 1, Haifa', 1],
  ] as const)('only the pieces that exist, dots only between them: %j', (opts, text, dots) => {
    const { container } = draw(opts);
    const line = detailsLine(container) as HTMLElement;
    expect(line.textContent).toBe(text);
    expect(line.querySelectorAll('[aria-hidden="true"]')).toHaveLength(dots);
    expect(container.querySelector('a[href="mailto:"]')).toBeNull();
  });

  it('a mail of spaces is no mail', () => {
    const { container } = draw({ mail: '   ', phone: MOBILE });
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(detailsLine(container)?.textContent).toBe('050-1234567');
  });
});

describe('no layout draws an empty mail link (LT-769)', () => {
  it.each(['split', 'stacked', 'poster', 'editorial', 'statement', 'band', 'cards', 'bubbles'] as const)('%s: no phone, mail or address', (layout) => {
    const { container } = draw({ layout });
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(container.textContent).not.toContain('about.email');
    // Every layout keeps its form on a booking site.
    expect(container.querySelector('form')).not.toBeNull();
  });

  it('bubbles: no divider over the form when there are no lines above it', () => {
    const { container } = draw({ layout: 'bubbles' });
    expect(container.querySelector('hr')).toBeNull();
    const withMail = draw({ layout: 'bubbles', mail: 'a@b.co' });
    expect(withMail.container.querySelector('hr')).not.toBeNull();
  });

  it.each(['split', 'stacked', 'poster', 'editorial', 'statement', 'band', 'cards', 'bubbles'] as const)('%s: a site with a mail keeps its mail link', (layout) => {
    const { container } = draw({ layout, mail: 'a@b.co' });
    expect(container.querySelector('a[href="mailto:a@b.co"]')).not.toBeNull();
  });
});
