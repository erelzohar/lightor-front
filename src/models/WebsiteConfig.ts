import { Social } from './Social';
import { Block, parseBlocks } from './Block';
import { HeroConfig } from './HeroConfig';
import { AboutConfig } from './AboutConfig';
import { PortfolioConfig } from './PortfolioConfig';
import { ScheduleConfig } from './ScheduleConfig';
import { ContactConfig } from './ContactConfig';
import { Vacation } from './Vacation';
import { AppointmentType } from './AppointmentType';
import { DesignConfig } from './DesignConfig';
import { TestimonialsConfig } from './TestimonialsConfig';
import { FaqConfig } from './FaqConfig';
import { DateOverride } from '../utils/workingHours';
import { BookingField, parseBookingFields } from './BookingField';
import type { Conversion } from '../services/siteMode';
import { DEFAULT_TIME_ZONE, resolveTimeZone } from '../utils/businessTime';
import { Currency, DEFAULT_CURRENCY, currencyOf } from '../utils/currency';
import { ProductsSummary, parseProducts } from './Product';
import { parseBlog, type BlogSummary } from './Post';
import { withoutPaidDesigns } from '../services/paidDesigns';

/**
 * Every part is optional, and the whole address may be absent — a business can
 * legitimately have no premises (online therapy, mobile or at-home services).
 * The API stores an address only when it carries real values.
 */
export class Address {
  constructor(
    public state?: string,
    public city?: string,
    public street?: string,
    public other?: string
  ) {}

  static fromJSON(json: any): Address {
    if (!json) return new Address();
    return new Address(
      json.state,
      json.city,
      json.street,
      json.other
    );
  }
}

export class Contact {
  constructor(
    public phone: string,
    public mail: string
  ) {}

  static fromJSON(json: any): Contact {
    return new Contact(
      json.phone,
      json.mail
    );
  }
}

export class Palette {
  constructor(
    public colorPrimary: string,
    public colorPrimaryDark: string,
    public colorLightBg: string,
    public colorLightSurface: string,
    public colorLightGray: string,
    public colorLightText: string,
    public colorDarkBg: string,
    public colorDarkSurface: string,
    public colorDarkGray: string,
    public colorDarkText: string
  ) {}

  static fromJSON(json: any): Palette {
    return new Palette(
      json.colorPrimary,
      json.colorPrimaryDark,
      json.colorLightBg,
      json.colorLightSurface,
      json.colorLightGray,
      json.colorLightText,
      json.colorDarkBg,
      json.colorDarkSurface,
      json.colorDarkGray,
      json.colorDarkText
    );
  }
}

export class NavbarConfig {
  constructor(
    public visible: boolean,
    public darkMode: boolean,
    public languageSwitcher: boolean,
    /** LT-758 (round 6): the "open now" pill beside the business name; absent = off. */
    public openNow: boolean = false
  ) {}

  static fromJSON(json: any): NavbarConfig {
    return new NavbarConfig(
      json.visible,
      json.darkMode,
      json.languageSwitcher,
      json.openNow === true
    );
  }
}

export class IntroPopupConfig {
  constructor(
    public visible: boolean,
    public value: string
  ) {}

  static fromJSON(json: any): IntroPopupConfig {
    return new IntroPopupConfig(
      json.visible,
      json.value
    );
  }
}

export class ContactButtonConfig {
  constructor(
    public visible: boolean
  ) {}

  static fromJSON(json: any): ContactButtonConfig {
    return new ContactButtonConfig(
      json.visible
    );
  }
}

export class Components {
  constructor(
    public navbar: NavbarConfig,
    public hero: HeroConfig,
    public about: AboutConfig,
    public portfolio: PortfolioConfig,
    public schedule: ScheduleConfig,
    public contact: ContactConfig,
    public footer: { visible: boolean; description: string },
    public introPopup: IntroPopupConfig,
    public contactButton: ContactButtonConfig,
    /** Optional sections (LT-086) — absent on older configs = invisible. */
    public testimonials: TestimonialsConfig,
    public faq: FaqConfig,
    /** LT-220: the services / price list heading; '' = the default by prices. */
    public services: { title: string } = { title: '' },
    /** LT-540: the products section's heading and button; '' = the default. */
    public products: { title: string; description: string; cta: string } = { title: '', description: '', cta: '' },
    /** LT-610: the blog's name (menu, its page, the home section) and its page's line; '' = the default. */
    public blog: { title: string; description: string } = { title: '', description: '' }
  ) {}

  static fromJSON(json: any): Components {
    return new Components(
      NavbarConfig.fromJSON(json.navbar),
      HeroConfig.fromJSON(json.hero),
      AboutConfig.fromJSON(json.about),
      PortfolioConfig.fromJSON(json.portfolio),
      ScheduleConfig.fromJSON(json.schedule),
      ContactConfig.fromJSON(json.contact),
      json.footer,
      IntroPopupConfig.fromJSON(json.introPopup),
      ContactButtonConfig.fromJSON(json.contactButton),
      TestimonialsConfig.fromJSON(json.testimonials),
      FaqConfig.fromJSON(json.faq),
      { title: typeof json.services?.title === 'string' ? json.services.title : '' },
      {
        title: typeof json.products?.title === 'string' ? json.products.title : '',
        description: typeof json.products?.description === 'string' ? json.products.description : '',
        cta: typeof json.products?.cta === 'string' ? json.products.cta : '',
      },
      {
        title: typeof json.blog?.title === 'string' ? json.blog.title : '',
        description: typeof json.blog?.description === 'string' ? json.blog.description : '',
      }
    );
  }
}

export class WebsiteConfig {
  constructor(
    public user_id: string,
    public businessName: string,
    public logoImageName: string,
    public vacations: Vacation[],
    public appointmentTypes: AppointmentType[],
    public subDomain: string,
    public minCancelTimeMS: number,
    // public minsPerSlot: number,
    public defaultLanguage: string,
    public workingDays: (string | null)[],
    public address: Address,
    public contact: Contact,
    public social: Social,
    public pallete: Palette,
    public components: Components,
    public design: DesignConfig,
    /** "Built with Lightor" badge — true for free-plan tenants (LT-032). */
    public branding: boolean = false,
    /**
     * Per-date working-hours overrides (LT-057). Each entry fully replaces
     * workingDays[weekday] for its calendar date. Absent on older payloads.
     */
    public dateOverrides: DateOverride[] = [],
    /** LT-133: composed page — empty means the legacy section flow. */
    public blocks: Block[] = [],
    /**
     * How many days ahead a customer may book (LT-156), chosen by the
     * owner. Sixty when absent: what every site did before the choice existed.
     */
    public bookingHorizonDays: number = 60,
    /**
     * The questions the booking form asks beyond name and phone (LT-178),
     * written by the owner. Empty for every site that never added one.
     */
    public bookingFields: BookingField[] = [],
    /**
     * The contact form's own questions (LT-197): a separate list on the same
     * mechanism, never scoped to a service.
     */
    public leadFields: BookingField[] = [],
    /**
     * False once a free plan has had this month's leads (LT-197): the form
     * gives way to call / WhatsApp buttons. Absent reads as open — older
     * payloads and the register preview.
     */
    public leadsOpen: boolean = true,
    /**
     * LT-199: 'lead' = a leads site — no calendar, the contact form is the
     * conversion. Anything else reads as a booking site.
     */
    public conversion: Conversion = 'book',
    /**
     * LT-302: Lighty, the site's assistant (subscribers' sites). Set by the
     * server only; absent reads as off.
     */
    public assistant: boolean = false,
    /**
     * LT-318: the business's IANA time zone. Booking times are its wall
     * clock, not the visitor's device clock. Absent reads as Israel.
     */
    public timeZone: string = DEFAULT_TIME_ZONE,
    /**
     * LT-346: the accessibility menu, on unless the owner hid it
     * (`accessibility.widgetHidden`). The statement shows either way.
     */
    public accessibilityMenu: boolean = true,
    /** LT-395: the money its prices are in. Absent reads as shekels. */
    public currency: Currency = DEFAULT_CURRENCY,
    /**
     * LT-458: false while the site is not taking bookings online (the
     * server's `bookingClosed`): call / WhatsApp buttons in the form's place.
     * Absent reads as open - older payloads and the register preview.
     */
    public bookingOpen: boolean = true,
    /** LT-540: the products the home page draws; absent on a site without any. */
    public products?: ProductsSummary,
    /**
     * LT-570: false on the free plan, whose site shows each paid design as
     * its section's default (services/paidDesigns.ts), already swapped in by
     * fromJSON. Set by the server, and by the editor's preview on that plan;
     * absent reads as every design - older payloads and the register preview.
     */
    public motion: boolean = true,
    /** LT-610: the blog's newest few; absent unless the plan shows a blog (Pro) and a post is out. */
    public blog?: BlogSummary
  ) {}

  static fromJSON(served: any): WebsiteConfig {
    // LT-570: a plan without the paid designs shows their sections' defaults.
    const json = served?.motion === false ? withoutPaidDesigns(served) : served;
    // Defensive on the array fields (LT-104): the register preview posts the
    // RAW AI response, which carries no `vacations` — the old unguarded
    // `.map` threw here, App's silent catch fell back to the unparsed object,
    // and the stylePreset never expanded. Result: every onboarding preview
    // rendered the generic default look while the saved site rendered its
    // real design. Stored configs always have these arrays.
    return new WebsiteConfig(
      json.user_id,
      json.businessName,
      json.logoImageName,
      (Array.isArray(json.vacations) ? json.vacations : []).map((vacation: any) => Vacation.fromJSON(vacation)),
      (Array.isArray(json.appointmentTypes) ? json.appointmentTypes : []).map((type: any) => AppointmentType.fromJSON(type)),
      json.subDomain,
      json.minCancelTimeMS,
      // json.minsPerSlot,
      json.defaultLanguage,
      json.workingDays,
      Address.fromJSON(json.address),
      Contact.fromJSON(json.contact),
      Social.fromJSON(json.social),
      Palette.fromJSON(json.pallete),
      Components.fromJSON(json.components),
      DesignConfig.fromJSON(json.design),
      json.branding === true,
      Array.isArray(json.dateOverrides) ? json.dateOverrides : [],
      parseBlocks(json.blocks),
      Number.isInteger(json.bookingHorizonDays) && json.bookingHorizonDays >= 1 && json.bookingHorizonDays <= 365
        ? json.bookingHorizonDays
        : 60,
      parseBookingFields(json.bookingFields),
      // The server stores them with no service scope.
      parseBookingFields(json.leadFields),
      json.leadsOpen !== false,
      json.conversion === 'lead' ? 'lead' : 'book',
      json.assistant === true,
      resolveTimeZone(json.timeZone),
      json.accessibility?.widgetHidden !== true,
      currencyOf(json.currency),
      !json.bookingClosed,
      parseProducts(json.products),
      json.motion !== false,
      parseBlog(json.blog)
    );
  }
}