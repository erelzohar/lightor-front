import React from 'react';
import { motion } from 'framer-motion';
import { Clock } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { AppointmentType } from '../../models/AppointmentType';
import type { SectionTone } from '../SectionDivider';
import { TONE_BG } from './blockUtils';
import ImagesService from '../../services/ImagesService';
import { useEditAttrs, servicePath } from '../../services/editMode';
import { handleWideImageError } from '../../utils/imageFallback';
import { servicesHeading } from '../../utils/servicesHeading';
import { formatPrice } from '../../utils/currency';

interface Props {
  appointmentTypes: AppointmentType[];
  tone?: SectionTone;
  title?: string;
  /** LT-199: without a calendar on the page a card leads to the contact form. */
  bookable?: boolean;
  /** LT-763: the contact section is on the page; without it (and no calendar) a card is no link. */
  contact?: boolean;
  /** LT-395: the business's currency; absent reads as shekels. */
  currency?: string;
}

const minutes = (ms: string | number | undefined): number | null => {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? Math.round(n / 60000) : null;
};

/** LT-136: services as cards with duration and price; the first is highlighted. */
const PriceCards: React.FC<Props> = ({ appointmentTypes, tone = 'bg', title, bookable = true, contact = true, currency }) => {
  const { t, language } = useLanguage();
  const ed = useEditAttrs();
  const rows = (appointmentTypes ?? []).filter((a) => a?.name).slice(0, 6);
  if (!rows.length) return null;
  const heading = servicesHeading(title, rows, t, language);
  // LT-763: a card leads to the calendar, else the contact form; with neither on the page it is no link (an <a> without href).
  const href = bookable ? '#schedule' : contact ? '#contact' : undefined;
  return (
    <section id="services" className={`section-y ${TONE_BG[tone]} transition-colors duration-300`} aria-label={heading}>
      <div className="container mx-auto px-4">
        <h2 {...ed('components.services.title')} className="text-4xl font-bold text-light-text dark:text-dark-text mb-12">
          {heading}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rows.map((a, i) => {
            const mins = minutes(a.durationMS);
            const featured = i === 0;
            return (
              <motion.a
                key={a._id ?? i}
                href={href}
                className={`block rounded-design-card p-7 transition-transform hover:-translate-y-1 ${featured ? 'bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark shadow-card' : 'card-design'}`}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06 }}
              >
                {/* The owner's picture for this service (LT-157), when there is one. */}
                {a.image && (
                  <img {...ed(servicePath(a._id, 'image'), 'image')}
                    src={ImagesService.getInstance().getImage(a.image)}
                    alt=""
                    loading="lazy"
                    onError={handleWideImageError}
                    className="w-full aspect-[4/3] object-cover rounded-design-sm mb-5"
                  />
                )}
                <h3 {...ed(servicePath(a._id, 'name'))} className="text-xl font-semibold mb-4">{a.name}</h3>
                <div {...ed(servicePath(a._id, 'price'))} className={`text-3xl font-bold ${featured ? '' : 'text-light-text dark:text-dark-text'}`} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatPrice(a.price, currency)}</div>
                {mins && (
                  <div className={`mt-3 flex items-center gap-2 text-sm ${featured ? 'opacity-90' : 'text-light-text/70 dark:text-dark-text/70'}`}>
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>{mins} {t('time.minutes', { defaultValue: language === 'he' ? "דק'" : 'min' })}</span>
                  </div>
                )}
              </motion.a>
            );
          })}
        </div>
      </div>
    </section>
  );
};
export default PriceCards;
