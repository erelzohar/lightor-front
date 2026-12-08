import i18next, { type i18n as I18n } from 'i18next';
import en from '../../i18n/locales/en/translation.json';
import he from '../../i18n/locales/he/translation.json';
import ar from '../../i18n/locales/ar/translation.json';
import fr from '../../i18n/locales/fr/translation.json';
import es from '../../i18n/locales/es/translation.json';

/**
 * The site's five languages in a real i18next of their own (the app's
 * fallback and interpolation), for tests that read the words a visitor reads,
 * plural forms included ("a la 1:00" beside "a las 9:00").
 */
export const realI18n = async (): Promise<I18n> => {
  const instance = i18next.createInstance();
  await instance.init({
    resources: { en: { translation: en }, he: { translation: he }, ar: { translation: ar }, fr: { translation: fr }, es: { translation: es } },
    lng: 'he',
    fallbackLng: 'he',
    interpolation: { escapeValue: false },
  });
  return instance;
};
