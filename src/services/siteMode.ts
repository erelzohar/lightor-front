import { hasBookableServices } from '../models/AppointmentType';

/**
 * What the site asks visitors to do (LT-199). `book`: the calendar, with the
 * contact form beside it — every site before LT-199. `lead`: a leads site —
 * no calendar; the contact form is the conversion and the main button points
 * at it. One resolver for every component, never re-derived inline.
 */
export type Conversion = 'book' | 'lead';

type Named = { name?: string | null; durationMS?: string | number | null } | null | undefined;

/** The calendar is on the page: a booking site with something bookable. */
export const takesBookings = (conversion: Conversion | undefined, types?: ReadonlyArray<Named> | null): boolean =>
  conversion !== 'lead' && hasBookableServices(types);

export interface MainCta {
  target: 'schedule' | 'contact' | 'products';
  href: '#schedule' | '#contact' | '#products';
  /** The owner's own words when they wrote some, else the mode's default. */
  label: string;
}

/**
 * The site's main button — the hero's, the navbar's, the booking band's.
 * `own` is `components.hero.cta`, the owner's text (rendered raw, never
 * translated). `onPage` is what the home page really holds (LT-763,
 * `sectionsOnPage`): the button only ever points at a section that is there.
 * Null on a booking site with nothing to book yet (it keeps the plain
 * "Contact us" button it always had, where the contact section is), and on a
 * leads site with neither products nor a contact section to lead to. A
 * booking site whose owner removed the calendar's section leads to the contact
 * section instead (labelled as such), else has none.
 */
export const mainCta = (
  input: { conversion?: Conversion; types?: ReadonlyArray<Named> | null; own?: string | null; onPage: { schedule: boolean; contact: boolean; products: boolean } },
  t: (key: string) => string
): MainCta | null => {
  const own = input.own?.trim();
  if (takesBookings(input.conversion, input.types)) {
    if (input.onPage.schedule) return { target: 'schedule', href: '#schedule', label: own || t('hero.book') };
    // LT-763: the owner removed the calendar's section: the way to get in touch, in its own
    // words (the owner's were written for booking), else no button.
    return input.onPage.contact ? { target: 'contact', href: '#contact', label: t('hero.contact') } : null;
  }
  if (input.conversion !== 'lead') return null;
  // LT-540: a site that shows products leads to them, an inquiry comes from there.
  if (input.onPage.products) {
    return { target: 'products', href: '#products', label: own || t('hero.products') };
  }
  // LT-763: the owner removed the contact section: no button at all.
  if (input.onPage.contact) {
    return { target: 'contact', href: '#contact', label: own || t('hero.contact') };
  }
  return null;
};
