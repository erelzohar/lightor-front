import { useProductInquiry, choiceText } from '../../services/productAction';
import React, { useCallback, useState } from 'react';
import ImagesService from '../../services/ImagesService';
import { useStill } from '../../hooks/useA11yPrefs';
import { X, Mail, Phone, MapPin, Send, User, MessageSquare, CheckCircle, XCircle, MessageCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../../contexts/LanguageContext';
import { ContactConfig } from '../../models/ContactConfig';
import { ContactLayout, SectionHeader, RevealStyle } from '../../models/DesignConfig';
import { revealVariants } from '../../services/reveal';
import { useEdit, editAttrs } from '../../services/editMode';
import SectionHeading from './SectionHeading';
import type { HeadingScale } from '../../services/artDirection';
import type { SectionTone } from '../SectionDivider';
import { TONE_BG } from '../blocks/blockUtils';
import { ContactModal } from '../../components/ContactModal';
import { useContactHandler } from '../../hooks/useContactHandler';
import smsService from '../../services/SmsService';
import { displayPhone, telHref, whatsAppHref, phoneExampleInText } from '../../utils/phone';
import { formatsForPhone } from '../../utils/siteFormats';
import { usePhoneInput } from '../../hooks/usePhoneInput';
import { LEADING_FIELD_CLASS, LEADING_CELL_CLASS, LEADING_SLOT_CLASS, LABEL_CLASS, CONTROL_BOX_CLASS, FIELD_ICON_CLASS } from './Schedule/ScheduleForms';
import { BookingField, AnswerValue, answerProblem, answersForRequest } from '../../models/BookingField';
import { QuestionField } from '../common/QuestionField';
import { googleMapsHref } from '../../utils/navigation';
import WazeLink from '../WazeLink';
import type { Conversion } from '../../services/siteMode';
import SiteTurnstile from '../SiteTurnstile';
import { visitorPass, useVisitorPass } from '../../services/visitorPass';
import { siteName, siteNameNow } from '../../services/site';

// Optional throughout: a business may have no premises, and the API stores an
// address only when it carries real values.
interface Address {
  state?: string;
  city?: string;
  street?: string;
  other?: string;
}

interface ContactInfo {
  phone: string;
  mail: string;
}

interface ContactProps {
  config: ContactConfig;
  address?: Address;
  contact: ContactInfo;
  workingDays: (string | null)[];
  isPreview?: boolean;
  layout?: ContactLayout;
  header?: SectionHeader;
  /** LT-131: per-section heading scale (seeded). */
  headerScale?: HeadingScale;
  /** LT-126: per-site motion profile. */
  reveal?: RevealStyle;
  /** LT-167: section background tone from the page flow. Without it each
   *  plain layout keeps its own default (poster: surface, the rest: bg), which
   *  is what the legacy flow draws; the composer alternates it. */
  tone?: SectionTone;
  /** The owner's own questions on the lead form (LT-197). */
  leadFields?: BookingField[];
  /**
   * False once a free plan has had this month's leads (LT-197): the form
   * gives way to call / WhatsApp buttons, so no visitor fills a form that
   * reaches nobody.
   */
  leadsOpen?: boolean;
  /** LT-199: on a leads site every layout carries the form — it is the conversion. Since LT-769
   *  every layout carries it on every site, so Contact no longer reads this. */
  conversion?: Conversion;
  /** LT-591: the picture behind the 'bubbles' layout (the gallery's first, else the hero's). */
  picture?: string;
}

const NO_LEAD_FIELDS: BookingField[] = [];

/** LT-591: where each bubble starts, how big, how slow, when: fixed, so the page draws the same each time. */
export const BUBBLES = Array.from({ length: 15 }, (_, i) => ({
  size: 10 + ((i * 7) % 20),
  left: (i * 37 + 11) % 100,
  top: 40 + ((i * 23) % 60),
  delay: (i * 1.7) % 10,
  duration: 12 + ((i * 5) % 16),
  drift: i % 2 ? 1 : -1,
}));

/** Bubbles rising over the contact picture; their animation sleeps while the section is off screen. */
const Bubbles: React.FC = () => {
  const ref = React.useRef<HTMLDivElement>(null);
  const [awake, setAwake] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAwake(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" data-asleep={awake ? undefined : ''} data-testid="contact-bubbles-layer">
      {BUBBLES.map((b, i) => (
        <span
          key={i}
          className="lt-bubble absolute rounded-full bg-white/20"
          style={{ width: b.size, height: b.size, left: `${b.left}%`, top: `${b.top}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.duration}s`, ['--drift' as string]: b.drift }}
        />
      ))}
    </div>
  );
};
/** How long a send waits for the visitor check to finish. */
const PASS_WAIT_MS = 20_000;

const MaterialInput = ({
  icon: Icon,
  label,
  value,
  onChange,
  error,
  type = "text",
  required = true,
  multiline = false,
  name,
  id,
  // LT-677: the phone field's country chip, in place of the icon, and what
  // its input needs beside it. Without them the field is exactly as it was.
  leading = undefined as React.ReactNode,
  inputProps = undefined as React.InputHTMLAttributes<HTMLInputElement> | undefined
}) => {
  const control = multiline ? (
      <textarea
        id={id}
        value={value}
        onChange={onChange}
        required={required}
        name={name}
        rows={4}
        className={`w-full ps-10 pe-4 py-3 bg-transparent border-2 ${error
          ? 'border-red-500 dark:border-red-500'
          : 'border-primary/30 dark:border-primary-dark/30 focus:border-primary dark:focus:border-primary-dark'
          } rounded-design-box transition-all outline-none text-light-text dark:text-dark-text resize-none`}
        aria-required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    ) : (
      <input
        {...inputProps}
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        name={name}
        className={`w-full ps-10 pe-4 py-3 bg-transparent border-2 ${error
          ? 'border-red-500 dark:border-red-500'
          : 'border-primary/30 dark:border-primary-dark/30 focus:border-primary dark:focus:border-primary-dark'
          } rounded-design-sm transition-all outline-none text-light-text dark:text-dark-text${leading ? `${LEADING_CELL_CLASS} placeholder-light-text/50 dark:placeholder-dark-text/50` : ''}`}
        aria-required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    );
  return (
  <div className="relative pt-2">
    <label htmlFor={id} className={LABEL_CLASS}>
      {label}
    </label>
    {/* LT-688: the icon is centred on the control alone, so the error line
        under it no longer pulls the icon down. One box either way, with the
        input always its second child: a chip that arrives later (LT-677)
        must not remount the input. */}
    <div className={`${CONTROL_BOX_CLASS}${leading ? LEADING_FIELD_CLASS : ''}`}>
      {leading ? (
        <div className={LEADING_SLOT_CLASS} dir="ltr">{leading}</div>
      ) : (
        <div className={FIELD_ICON_CLASS}>
          <Icon className="h-5 w-5 text-primary dark:text-primary-dark" aria-hidden="true" />
        </div>
      )}
      {control}
    </div>
    {error && (
      <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-500 dark:text-red-400">{error}</p>
    )}
  </div>
  );
};

const Contact: React.FC<ContactProps> = ({ config, address, contact, workingDays, isPreview, layout = 'split', header, headerScale, reveal, tone, leadFields = NO_LEAD_FIELDS, leadsOpen = true, picture}) => {
  const { editing } = useEdit();
  const still = useStill();
  // 'split' = info column beside the form; 'stacked' = one narrow centered
  // column with the info as a chip row above the form.
  const isStacked = layout === 'stacked';
  // Plain layouts take the flow's tone; statement and band paint their own.
  const plainBg = TONE_BG[tone ?? (layout === 'poster' ? 'surface' : 'bg')];
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    message: ''
  });
  const [formErrors, setFormErrors] = useState({
    name: '',
    phone: '',
    message: ''
  });
  const { t, language } = useLanguage();
  const { isModalOpen, setIsModalOpen, modalType, handleContactClick } = useContactHandler();
  const { inquiry, setInquiry } = useProductInquiry();

  // The owner's questions (LT-197), answered like the booking form's.
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});
  // Address questions whose Google suggestions are live (LT-191): only then
  // is a typed-but-not-chosen address refused.
  const [liveAddressFields, setLiveAddressFields] = useState<Record<string, boolean>>({});
  // The server said the month's leads are used up (LT-197). The config's
  // `leadsOpen` can lag behind it by the edge cache's minute.
  const [capReached, setCapReached] = useState(false);
  // The visitor pass (LT-199): asked for once the visitor starts on the form.
  const hasPass = useVisitorPass();
  const [wantsPass, setWantsPass] = useState(false);
  const formOpen = leadsOpen && !capReached;

  // LT-677: the phone field's country (a chip, once the site takes numbers
  // from abroad) and the reading of what was typed. With Israel alone the
  // field and what it sends are what they always were. The API is asked
  // which countries are open when the form comes near the screen, or is
  // touched: not on every page view.
  const formRef = React.useRef<HTMLFormElement>(null);
  const [formNear, setFormNear] = useState(false);
  React.useEffect(() => {
    const el = formRef.current;
    if (!el || formNear) return;
    if (typeof IntersectionObserver === 'undefined') {
      setFormNear(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setFormNear(true);
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [formNear, formOpen]);
  const setPhoneText = useCallback((text: string) => {
    setFormData(prev => ({ ...prev, phone: text }));
    setFormErrors(prev => ({ ...prev, phone: '' }));
    setError(null);
  }, []);
  const phoneInput = usePhoneInput({
    text: formData.phone,
    onText: setPhoneText,
    sitePhone: contact.phone,
    active: formNear || wantsPass,
    anyPlus: true,
  });

  const handleAnswerChange = useCallback((key: string, value: AnswerValue) => {
    setAnswers(prev => ({ ...prev, [key]: value }));
    setAnswerErrors(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setError(null);
  }, []);
  const handleAddressActive = useCallback((key: string, active: boolean) => {
    setLiveAddressFields(prev => (prev[key] === active ? prev : { ...prev, [key]: active }));
  }, []);

  // Address is optional and any individual part may be missing — a business
  // can have no premises at all. Join only what exists, so an absent address
  // yields '' rather than ", , , " plus a maps link to nowhere.
  const getFullAddress = () => {
    if (!address) return '';
    return [address.street, address.other, address.city, address.state]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ');
  };

  // LT-702: one helper for every site's hours (Hebrew keeps the raw 24h
  // ranges, an American site the 12-hour clock in every language).
  const formats = formatsForPhone(contact.phone, language);
  const formatWorkingHours = () => {
    return workingDays
      .map((hours, index) => ({
        day: t(`day.${index}`),
        hours: formats.hours(hours, language === 'he') ?? t('time.closed'),
      }))
      .filter(schedule => schedule.hours !== t('time.closed'));
  };

  const validateForm = () => {
    const errors = {
      name: '',
      phone: '',
      message: ''
    };

    if (formData.name.length < 2 || formData.name.length > 50) {
      errors.name = t('contact.validation.name');
    }

    // An Israeli number by the three checks the form always made; a number
    // abroad (LT-677) by its own country's shape, or any number written
    // with "+" and a country code.
    const number = phoneInput.reading;
    if ('problem' in number) {
      if (number.problem === 'start') errors.phone = t('contact.validation.phone.start');
      else if (number.problem === 'length') errors.phone = t('contact.validation.phone.length');
      else if (number.problem === 'digits') errors.phone = t('contact.validation.phone.digits');
      else errors.phone = t('phone.validation.invalid', { example: phoneExampleInText(phoneInput.country) });
    }

    // The message is optional since LT-197: the owner's questions, or a
    // name and a number to call back, may be the whole lead.

    const nextAnswerErrors: Record<string, string> = {};
    for (const field of leadFields) {
      const problem = answerProblem(field, answers[field.key], { chooseAddress: liveAddressFields[field.key] });
      if (problem === 'required') nextAnswerErrors[field.key] = t('schedule.validation.answer.required');
      else if (problem === 'invalid') nextAnswerErrors[field.key] = t('schedule.validation.answer.invalid');
      else if (problem === 'chooseAddress') nextAnswerErrors[field.key] = t('schedule.validation.answer.chooseAddress');
    }

    setFormErrors(errors);
    setAnswerErrors(nextAnswerErrors);
    return !Object.values(errors).some(error => error !== '') && Object.keys(nextAnswerErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!validateForm()) {
      return;
    }

    // What the lead carries: an Israeli number as typed, as always; a number
    // abroad in E.164 (LT-677).
    const number = phoneInput.reading;
    if ('problem' in number) return;

    setIsSubmitting(true);
    try {
      if (!isPreview) {
        // The server finds the owner by subdomain, stores the lead and tells
        // them; nothing about the recipient travels from the browser.
        // (LT-035, LT-197)
        const subdomain = siteNameNow() ?? await siteName();
        const message = formData.message.trim();
        const send = () => smsService.sendContactMessage(subdomain, {
          name: formData.name,
          phone: number.value,
          ...(message ? { message } : {}),
          ...(inquiry ? { productId: inquiry.id, ...(inquiry.choice ? { productOptions: inquiry.choice } : {}) } : {}),
          answers: answersForRequest(leadFields, answers),
        });

        // The visitor pass (LT-199, G1): on a page without a calendar this
        // form runs the Turnstile check itself, once a field is focused.
        setWantsPass(true);
        if (!(await visitorPass.wait(PASS_WAIT_MS))) throw new Error('NO_VISITOR_PASS');
        let res = await send();
        // The pass lives an hour: an expired one is asked for again, once.
        if (!res.ok && res.status === 401) {
          visitorPass.invalidate();
          if (!(await visitorPass.wait(PASS_WAIT_MS))) throw new Error('NO_VISITOR_PASS');
          res = await send();
        }

        if (!res.ok) {
          if (res.code === 'LEADS_CAP_REACHED') {
            setCapReached(true);
            return;
          }
          if (res.code === 'ANSWER_REQUIRED' || res.code === 'ANSWER_INVALID') {
            const text = res.code === 'ANSWER_REQUIRED'
              ? t('schedule.validation.answer.required')
              : t('schedule.validation.answer.invalid');
            const key = res.details?.key;
            // A question this form does not know (added while it was open)
            // falls back to the general line.
            if (key && leadFields.some(field => field.key === key)) {
              setAnswerErrors(prev => ({ ...prev, [key]: text }));
            } else {
              setError(text);
            }
            return;
          }
          // The server knows a number abroad better than this form (LT-677):
          // its refusal is said on the field.
          if (number.abroad && res.code === 'PHONE_INVALID') {
            setFormErrors(prev => ({ ...prev, phone: t('phone.validation.invalid', { example: phoneExampleInText(phoneInput.country) }) }));
            return;
          }
          throw new Error(res.code ?? 'CONTACT_FAILED');
        }
      }
      setIsSuccess(true);
      // Reset form after showing success message
      setTimeout(() => {
        setIsSuccess(false);
        setFormData({ name: '', phone: '', message: '' });
        phoneInput.setCountry(null);
        setAnswers({});
        setInquiry(null);
      }, 3000);
    } catch (err) {
      setError(t('schedule.genericError')); // LT-169: 'schedule.error' is an object, the key itself was shown
      setTimeout(() => {
        setError(null)
      }, 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    let processedValue = value;

    if (field === 'phone') {
      processedValue = value.replace(/\D/g, '').slice(0, 10);
    } else if (field === 'name') {
      processedValue = value.slice(0, 50);
    }

    setFormData(prev => ({ ...prev, [field]: processedValue }));
    setFormErrors(prev => ({ ...prev, [field]: '' }));
    setError(null);
  };

  const fullAddress = getFullAddress();

  // The full one-line join runs long (street, floor, room, city, country), so
  // the card shows it as two lines: premises details, then city + state. The
  // single-line form still feeds the maps link and the aria-label.
  const addressLines = address
    ? [
      [address.street, address.other].map((part) => part?.trim()).filter(Boolean).join(', '),
      [address.city, address.state].map((part) => part?.trim()).filter(Boolean).join(', ')
    ].filter(Boolean)
    : [];

  const hasPhone = !!contact.phone?.trim();
  // LT-769: a wizard draft has no mail either; then no mail line, card or empty mailto: link.
  const mail = contact.mail?.trim() ?? '';
  const hasMail = !!mail;
  const contactInfo = [
    // Location card only when there is an address to point at.
    ...(fullAddress ? [{
      icon: MapPin,
      title: t('about.location'),
      content: fullAddress,
      action: googleMapsHref(fullAddress),
      isLink: true,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    }] : []),
    // LT-724: a site may have no phone; then no phone card.
    ...(hasPhone ? [{
      icon: Phone,
      title: t('about.phone'),
      content: displayPhone(contact.phone),
      action: () => handleContactClick('phone', telHref(contact.phone)),
      isLink: false,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    }] : []),
    ...(hasMail ? [{
      icon: Mail,
      title: t('about.email'),
      content: mail,
      action: `mailto:${mail}`,
      isLink: true,
      color: 'bg-primary/10 text-primary dark:bg-primary-dark/10 dark:text-primary-dark'
    }] : [])
  ];

  const { container: containerVariants, item: itemVariants } = revealVariants(reveal, {
    container: {
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: {
          staggerChildren: 0.2
        }
      }
    },
    item: {
      hidden: { opacity: 0, y: 20 },
      visible: {
        y: 0,
        opacity: 1,
        transition: {
          duration: 0.5
        }
      }
    },
  });


  // LT-124: the canvas lower halves. The form is one node reused by every
  // variant; the info side is plain text lines (address · phone · mail ·
  // hours) instead of the legacy icon tiles.
  const { language: lang } = useLanguage();
  const displayFont = lang === 'he' || lang === 'ar' ? 'var(--font-heading-rtl)' : 'var(--font-heading)';
  const noTrack = lang === 'ar';
  const phoneTel = telHref(contact.phone);
  const phoneText = displayPhone(contact.phone);
  // A landline has no WhatsApp (LT-404): no chat button for it.
  const waHref = whatsAppHref(contact.phone);
  const mapsHref = fullAddress ? googleMapsHref(fullAddress) : undefined;
  const hours = formatWorkingHours();
  // LT-769: nothing at all (no empty box and its margin) when the site has none of these.
  const plainLines = (cls = '', opts: { skipPhone?: boolean } = {}) => (!fullAddress && !(hasPhone && !opts.skipPhone) && !hasMail && hours.length === 0) ? null : (
    <div className={`space-y-1 text-lg leading-loose ${cls}`}>
      {fullAddress && (
        <>
          <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="block hover:underline" aria-label={`${t('about.location')}: ${fullAddress}`}>
            {addressLines.map((line) => <span key={line} className="block">{line}</span>)}
          </a>
          <WazeLink address={fullAddress} />
        </>
      )}
      {!opts.skipPhone && hasPhone && (
        <button type="button" onClick={() => handleContactClick('phone', phoneTel)} className="block hover:underline">
          <span dir="ltr">{phoneText}</span>
        </button>
      )}
      {hasMail && <a href={`mailto:${mail}`} className="block hover:underline">{mail}</a>}
      {hours.length > 0 && (
        <div className="pt-4 opacity-80">
          {hours.map((schedule, i) => <div key={i}>{`${schedule.day}: ${schedule.hours}`}</div>)}
        </div>
      )}
    </div>
  );
  const formNode = (
    <motion.form
      ref={formRef}
      onSubmit={handleSubmit}
      onFocus={() => setWantsPass(true)}
      className="card-design space-y-6 p-8"
      variants={itemVariants}
      aria-labelledby="contact-form-title"
    >
      {/* LT-540: the product the visitor came from, which travels with the form. */}
      {inquiry && (
        <p className="flex items-center justify-between gap-3 rounded-design-sm bg-primary/10 dark:bg-primary-dark/15 px-4 py-3 text-light-text dark:text-dark-text" data-testid="contact-product">
          <span className="min-w-0 break-words">{t('products.inquiryAbout', { name: choiceText(inquiry.choice) ? `${inquiry.name} (${choiceText(inquiry.choice)})` : inquiry.name })}</span>
          <button type="button" onClick={() => setInquiry(null)} aria-label={t('products.inquiryClear')} className="shrink-0 rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </p>
      )}
      {/* LT-484: read by screen readers in the site's language, not English. */}
      <h3 id="contact-form-title" className="sr-only">{t('contact.form.title')}</h3>

      <MaterialInput
        icon={User}
        label={t('contact.form.name')}
        value={formData.name}
        onChange={(e) => handleInputChange('name', e.target.value)}
        name="name"
        id="contact-name"
        error={formErrors.name}
      />

      <MaterialInput
        icon={Phone}
        label={t('contact.form.phone')}
        value={formData.phone}
        onChange={phoneInput.onChange}
        type="tel"
        name="phone"
        id="contact-phone"
        error={formErrors.phone}
        leading={phoneInput.leading}
        inputProps={phoneInput.inputProps}
      />

      {/* The owner's questions (LT-197), under name and phone. */}
      {leadFields.map((field) => (
        <QuestionField
          key={field.key}
          field={field}
          value={answers[field.key]}
          error={answerErrors[field.key]}
          onChange={handleAnswerChange}
          onAddressActive={handleAddressActive}
          idPrefix="contact-answer"
        />
      ))}

      {/* LT-688: the message is not a fixed part of the form. A form with
          the owner's own questions asks exactly those (a free-text one is
          a "note" question); only a form with none keeps a place to write. */}
      {leadFields.length === 0 && (
        <MaterialInput
          icon={MessageSquare}
          label={`${t('contact.form.message')} (${t('schedule.form.answer.optional')})`}
          value={formData.message}
          onChange={(e) => handleInputChange('message', e.target.value.slice(0, 2000))}
          multiline
          required={false}
          name="message"
          id="contact-message"
          error={formErrors.message}
        />
      )}

      {/* The visitor check (LT-199): only on a page that has no pass yet —
          a booking page already ran one in its calendar. Usually invisible. */}
      {!isPreview && wantsPass && !hasPass && (
        <div className="flex justify-center" data-testid="contact-turnstile">
          <SiteTurnstile
            onSuccess={(token) => void visitorPass.handshake(token)}
            options={{ theme: 'auto', size: 'flexible', appearance: 'interaction-only' }}
          />
        </div>
      )}

      <motion.button
        type="submit"
        className="w-full bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark py-4 px-6 rounded-design transition-all relative overflow-hidden shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        disabled={isSubmitting || !formData.name || !formData.phone}
        aria-disabled={isSubmitting || !formData.name || !formData.phone}
        aria-busy={isSubmitting}
      >
        <motion.span
          initial={false}
          animate={{
            opacity: isSubmitting ? 0 : 1,
            y: isSubmitting ? -20 : 0
          }}
          className="flex items-center justify-center gap-2"
        >
          <span>{t('contact.form.send')}</span>
          <Send className="h-5 w-5" aria-hidden="true" />
        </motion.span>
        {isSubmitting && (
          <motion.div
            className="absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            aria-hidden="true"
          >
            <div className="w-6 h-6 border-3 border-on-primary dark:border-on-primary-dark border-t-transparent rounded-full animate-spin" />
          </motion.div>
        )}
      </motion.button>

      <AnimatePresence>
        {isSuccess && (
          <motion.div
            className="text-emerald-500 dark:text-emerald-400 text-center flex items-center justify-center gap-2"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            aria-live="polite"
          >
            <CheckCircle className="h-5 w-5" aria-hidden="true" />
            <span>{t('contact.form.success')}</span>
          </motion.div>
        )}
        {error && (
          <motion.div
            className="text-red-500 dark:text-red-400 text-center flex items-center justify-center gap-2"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            aria-live="polite"
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.form>
  );
  // The month's leads are used up (LT-197): the visitor still reaches the
  // business, by phone or WhatsApp, instead of filling a form nobody gets.
  const closedNode = (
    <motion.div
      className="card-design space-y-6 p-8 text-center"
      variants={itemVariants}
      data-testid="contact-closed"
    >
      <p className="text-lg text-light-text dark:text-dark-text">{t(hasPhone ? 'contact.closed' : 'contact.closedNoPhone')}</p>
      {/* LT-724: no phone, no buttons (WhatsApp needs a mobile, so it goes too). */}
      {hasPhone && (
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button
          type="button"
          onClick={() => handleContactClick('phone', phoneTel)}
          className="flex items-center justify-center gap-2 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark py-3 px-6 rounded-design shadow-lg hover:shadow-xl transition-all"
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
          <span>{t('contact.option.call')}</span>
        </button>
        {waHref && (
          <button
            type="button"
            onClick={() => handleContactClick('whatsapp', waHref)}
            className="flex items-center justify-center gap-2 border-2 border-primary dark:border-primary-dark text-primary-readable dark:text-primary-dark-readable py-3 px-6 rounded-design transition-all"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span>{t('contact.option.whatsapp')}</span>
          </button>
        )}
      </div>
      )}
    </motion.div>
  );
  const formOrButtons = formOpen ? formNode : closedNode;
  const modal = (
    <ContactModal
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      contactLink={modalType === 'whatsapp' && waHref ? waHref : phoneTel}
      type={modalType}
    />
  );

  if (layout === 'poster') {
    return (
      <>
        <section id="contact" aria-label={config.title || t('nav.contact')} className={`section-y ${plainBg} transition-colors duration-300`}>
          <div className="container mx-auto px-4">
            <SectionHeading titlePath="components.contact.title" descriptionPath="components.contact.description" title={config.title} description={config.description || undefined} variant={header} scale={headerScale} mb="mb-10" titleId="contact-title" />
            <div className="grid md:grid-cols-2 border-t border-light-text/15 dark:border-dark-text/15">
              <div className="py-12 md:pe-12 md:border-e border-light-text/15 dark:border-dark-text/15">
                {/* LT-724: no phone, no big number; the lines start at the top. */}
                {hasPhone && (
                <button
                  type="button"
                  onClick={() => handleContactClick('phone', phoneTel)}
                  className="font-bold leading-none text-light-text dark:text-dark-text hover:text-primary-readable dark:hover:text-primary-dark-readable transition-colors break-all"
                  style={{ fontFamily: displayFont, fontSize: 'clamp(2.5rem, 7vw, 5.5rem)' }}
                >
                  <span dir="ltr">{phoneText}</span>
                </button>
                )}
                {plainLines(`${hasPhone ? 'mt-8 ' : ''}text-light-text/80 dark:text-dark-text/80`, { skipPhone: true })}
              </div>
              <div className="py-12 md:ps-12">{formOrButtons}</div>
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  if (layout === 'editorial') {
    return (
      <>
        <section id="contact" aria-label={config.title || t('nav.contact')} className={`section-y ${plainBg} transition-colors duration-300`}>
          <div className="container mx-auto px-4">
            <SectionHeading titlePath="components.contact.title" descriptionPath="components.contact.description" title={config.title} description={config.description || undefined} variant={header} scale={headerScale} mb="mb-12" titleId="contact-title" />
            <div className="grid md:grid-cols-2 gap-16 max-w-6xl">
              {plainLines('text-light-text/80 dark:text-dark-text/80')}
              {formOrButtons}
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  if (layout === 'statement') {
    const statementLine: [string, React.ReactNode][] = [];
    if (hasMail) statementLine.push(['mail', <a href={`mailto:${mail}`} className="hover:underline">{mail}</a>]);
    if (hasPhone) statementLine.push(['phone', <button type="button" onClick={() => handleContactClick('phone', phoneTel)} className="hover:underline"><span dir="ltr">{phoneText}</span></button>]);
    if (fullAddress) statementLine.push(['address', <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="hover:underline">{fullAddress}</a>]);
    return (
      <>
        <section id="contact" aria-labelledby="contact-title" className="section-y bg-light-text text-light-bg dark:bg-dark-text dark:text-dark-bg transition-colors duration-300">
          <div className="container mx-auto px-4">
            {config.description && (
              <p {...editAttrs(editing, 'components.contact.description')} className={`text-xs font-bold uppercase opacity-60 ${noTrack ? '' : 'tracking-[0.3em]'}`}>{config.description}</p>
            )}
            <h2 {...editAttrs(editing, 'components.contact.title')} id="contact-title" className="font-bold leading-none mt-4" style={{ fontFamily: displayFont, fontSize: 'clamp(3rem, 9vw, 7rem)' }}>
              {config.title}
            </h2>
            {/* LT-769 (Erel 2026-12-10): each piece of the line only when the site has it,
                a dot only between two of them, and no line at all when there is none
                (a wizard draft has no phone, mail or address). */}
            {statementLine.length > 0 && (
              <div className="mt-10 flex flex-wrap items-baseline gap-x-4 gap-y-2 text-lg opacity-90">
                {statementLine.map(([key, node], i) => (
                  <React.Fragment key={key}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    {node}
                  </React.Fragment>
                ))}
              </div>
            )}
            {/* LT-199 gave a leads site the form here. LT-769 (Erel 2026-12-10): every
                site gets it, as in every other layout; on a booking site whose draft has
                no phone, mail or address the section showed only its title. */}
            <div className="mt-12 max-w-2xl bg-light-surface dark:bg-dark-surface text-light-text dark:text-dark-text rounded-design-card shadow-card">
              {formOrButtons}
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  // LT-591 'bubbles' (festive's own, from Erel's contact section; a paid design: the bubbles
  // float by themselves): the section's picture behind it, darkened for the words, bubbles
  // rising over it; the title at the foot of one side, the form in a card on the other.
  // The bubbles are CSS on the compositor, asleep while off screen, none when still or editing.
  if (layout === 'bubbles') {
    const backdrop = picture ? ImagesService.getInstance().getImage(picture) : '';
    const bubbleLines = plainLines('text-base leading-relaxed text-light-text/80 dark:text-dark-text/80');
    return (
      <>
        <section id="contact" aria-labelledby="contact-title" className="relative overflow-hidden bg-light-text text-white transition-colors duration-300 dark:bg-dark-bg" data-testid="contact-bubbles">
          {backdrop && <img src={backdrop} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/25" />
          {!still && !editing && <Bubbles />}
          <div className="container relative mx-auto grid min-h-[80vh] items-end gap-10 px-4 py-16 md:py-24 lg:grid-cols-2">
            <div className="lg:pb-6">
              <h2 {...editAttrs(editing, 'components.contact.title')} id="contact-title" className="max-w-lg font-extrabold leading-tight drop-shadow-lg" style={{ fontFamily: displayFont, fontSize: 'clamp(2.25rem, 1.5rem + 3vw, 4rem)' }}>{config.title}</h2>
              {config.description && <p {...editAttrs(editing, 'components.contact.description')} className="mt-4 max-w-md text-lg opacity-90">{config.description}</p>}
            </div>
            <div className="rounded-design-card border border-white/20 bg-light-bg/[0.96] p-6 text-light-text shadow-xl dark:bg-dark-surface/[0.96] dark:text-dark-text md:p-8">
              {bubbleLines}
              {bubbleLines && <hr className="my-6 border-light-text/15 dark:border-dark-text/15" />}
              {formOrButtons}
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  if (layout === 'band') {
    return (
      <>
        <section id="contact" aria-labelledby="contact-title" className="section-y bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark transition-colors duration-300">
          <div className="container mx-auto px-4 grid md:grid-cols-2 gap-12 items-center max-w-6xl">
            <div>
              <h2 {...editAttrs(editing, 'components.contact.title')} id="contact-title" className="font-bold leading-tight" style={{ fontFamily: displayFont, fontSize: 'clamp(2.25rem, 5vw, 4rem)' }}>{config.title}</h2>
              {config.description && <p {...editAttrs(editing, 'components.contact.description')} className="mt-4 text-lg opacity-90 max-w-xl">{config.description}</p>}
              {plainLines('mt-8')}
            </div>
            <div className="bg-light-surface dark:bg-dark-surface text-light-text dark:text-dark-text rounded-design-card shadow-card p-6 md:p-8">
              {formOrButtons}
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  if (layout === 'cards') {
    return (
      <>
        <section id="contact" aria-label={config.title || t('nav.contact')} className={`section-y ${plainBg} transition-colors duration-300`}>
          <div className="container mx-auto px-4">
            <SectionHeading titlePath="components.contact.title" descriptionPath="components.contact.description" title={config.title} description={config.description || undefined} variant={header} scale={headerScale} mb="mb-12" titleId="contact-title" />
            <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto">
              <div className="card-design p-6 md:p-8">{formOrButtons}</div>
              <div className="card-design p-6 md:p-8 flex flex-col gap-6">
                {plainLines('text-light-text/80 dark:text-dark-text/80')}
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto h-36 rounded-design-sm bg-light-gray/40 dark:bg-dark-gray/40 flex items-center justify-center gap-3 text-light-text/70 dark:text-dark-text/70 hover:text-primary-readable dark:hover:text-primary-dark-readable transition-colors"
                  >
                    <MapPin className="h-8 w-8" aria-hidden="true" />
                    <span>{t('about.location')}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
        {modal}
      </>
    );
  }

  return (
    <>
      <section
        id="contact"
        className={`section-y ${plainBg} transition-colors duration-300 relative overflow-hidden`}
        aria-label={config.title || t('nav.contact')}
      >
        {/* LT-759: still. It used to move its background-position for good, but the
            picture is the box's own size, so no position moves it: the frame loop ran
            every frame (and repainted the section) for nothing on screen. */}
        <div
          className="absolute inset-0 opacity-30"
          data-testid="contact-glow"
          style={{
            // Glow follows the site's palette — this was a hardcoded violet
            // that ignored the configured colors entirely.
            backgroundImage: 'radial-gradient(circle at center, rgb(var(--color-primary) / 0.18) 0%, transparent 50%)',
            backgroundSize: '100% 100%',
          }}
        />

        <motion.div
          className="container mx-auto px-4 relative"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={containerVariants}
        >
          <motion.div variants={itemVariants}>
            <SectionHeading titlePath="components.contact.title" descriptionPath="components.contact.description"
              title={config.title}
              description={config.description}
              variant={header} scale={headerScale}
              mb="mb-20"
              descClass="text-xl text-light-text/80 dark:text-dark-text/80 max-w-2xl mx-auto"
              titleId="contact-title"
            />
          </motion.div>

          <div className={isStacked ? 'max-w-2xl mx-auto flex flex-col gap-12' : 'grid md:grid-cols-2 gap-12 max-w-6xl mx-auto'}>
            <motion.div variants={containerVariants}>
              <div
                className={isStacked ? 'flex flex-wrap justify-center gap-x-12 gap-y-8' : 'space-y-8'}
                role="list"
                aria-label={t('nav.contact')}
              >
                {contactInfo.map((item, index) => (
                  <motion.div
                    key={index}
                    className={isStacked ? 'flex flex-col items-center text-center gap-3' : 'flex items-start gap-8'}
                    variants={itemVariants}
                    whileHover={{ scale: 1.02 }}
                    role="listitem"
                  >
                    <div
                      className={`w-12 h-12 ${item.color} rounded-design-sm flex items-center justify-center flex-shrink-0`}
                      aria-hidden="true"
                    >
                      <item.icon className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg mb-1 text-light-text dark:text-dark-text">
                        {item.title}
                      </h4>
                      {item.isLink ? (
                        <>
                        <a
                          href={item.action}
                          className="text-light-text/80 dark:text-dark-text/80 hover:text-primary dark:hover:text-primary-dark transition-colors"
                          target={item.icon === MapPin ? "_blank" : undefined}
                          rel={item.icon === MapPin ? "noopener noreferrer" : undefined}
                          aria-label={`${item.title}: ${item.content}`}
                        >
                          {item.icon === MapPin && addressLines.length > 1
                            ? addressLines.map((line) => (
                              <span key={line} className="block">{line}</span>
                            ))
                            : item.content}
                        </a>
                        {item.icon === MapPin && fullAddress && (
                          <div className="mt-2"><WazeLink address={fullAddress} /></div>
                        )}
                        </>
                      ) : (
                        <button
                          onClick={item.action}
                          className="text-light-text/80 dark:text-dark-text/80 hover:text-primary dark:hover:text-primary-dark transition-colors"
                        >
                          {item.content}
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* LT-279: no card when no day is open (an event, a landing page). */}
              {hours.length > 0 && (
                <motion.div
                  className="card-design mt-12 p-6"
                  variants={itemVariants}
                >
                  <h4 className="font-semibold text-lg mb-4 text-light-text dark:text-dark-text">
                    {t('about.hours')}
                  </h4>
                  <div className="space-y-2">
                    {hours.map((schedule, index) => (
                      <p key={index} className="text-light-text/80 dark:text-dark-text/80">
                        {`${schedule.day}: ${schedule.hours}`}
                      </p>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>

            <motion.div variants={containerVariants}>
              {formOrButtons}
            </motion.div>
          </div>
        </motion.div>
      </section>

      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        contactLink={modalType === 'whatsapp' && waHref ? waHref : phoneTel}
        type={modalType}
      />
    </>
  );
};

export default Contact;