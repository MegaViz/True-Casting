/**
 * English, Telugu and Hindi (docs/plans/PHASE_3_MOBILE.md §5.6).
 *
 * Keys are the English source strings, so an untranslated string falls back
 * to English. Translators fill `te.json` / `hi.json` with
 * `{ "<English>": "<translation>" }`. Server texts (catalog labels,
 * notifications, error messages) follow the same locale via Accept-Language.
 */
import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { prefs } from '@/lib/storage';
import hi from './hi.json';
import te from './te.json';

export type AppLanguage = 'en' | 'te' | 'hi';

export const LANGUAGES: { code: AppLanguage; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
];

const LANGUAGE_KEY = 'pref.language';
const CHOSEN_KEY = 'pref.languageChosen';

function isLanguage(value: string | null | undefined): value is AppLanguage {
  return value === 'en' || value === 'te' || value === 'hi';
}

export function initialLanguage(): AppLanguage {
  const saved = prefs.getString(LANGUAGE_KEY);
  if (isLanguage(saved)) return saved;
  const device = getLocales()[0]?.languageCode;
  return isLanguage(device) ? device : 'en';
}

export function saveLanguage(language: AppLanguage) {
  prefs.setString(LANGUAGE_KEY, language);
  prefs.setString(CHOSEN_KEY, '1');
}

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: initialLanguage(),
  fallbackLng: 'en',
  resources: {
    en: { translation: {} },
    te: { translation: te },
    hi: { translation: hi },
  },
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  returnEmptyString: false,
});

export default i18n;
