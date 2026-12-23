// i18n setup. Importing this module initialises i18next synchronously with the English
// catalogues (bundled), so `t()` works on the first render. Other languages' catalogues are
// loaded by setUiLanguage before it switches (src/db/storage.ts awaits it before the first render).
//
// Usage in a feature:   const { t } = useTranslation('today');   t('someKey')
//                       const { t } = useTranslation();          t('nav.today')  // common
// Changing language:    await setUiLanguage('vi')   — called by the settings store (src/db)
//                       on start-up and whenever the learner changes the setting.

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { loadResources, namespaces, resources, type Namespace } from './resources';

export { namespaces, type Namespace } from './resources';

export const uiLanguages = ['en', 'vi'] as const;
export type UiLanguage = (typeof uiLanguages)[number];
export const defaultUiLanguage: UiLanguage = 'en';

export function isUiLanguage(value: unknown): value is UiLanguage {
  return typeof value === 'string' && (uiLanguages as readonly string[]).includes(value);
}

void i18n.use(initReactI18next).init({
  resources,
  lng: defaultUiLanguage,
  fallbackLng: defaultUiLanguage,
  supportedLngs: [...uiLanguages],
  ns: [...namespaces],
  defaultNS: 'common',
  initAsync: false,
  interpolation: { escapeValue: false }, // React already escapes output
  returnNull: false,
});

syncDocumentLanguage(defaultUiLanguage);

/**
 * Switch the interface language at runtime. Every mounted `useTranslation` re-renders; no reload.
 * Also updates `<html lang>` so screen readers and CJK/Vietnamese font fallback behave.
 */
export async function setUiLanguage(language: UiLanguage): Promise<void> {
  await loadCatalogues(language);
  await i18n.changeLanguage(language);
  syncDocumentLanguage(language);
}

/** The interface language currently in effect. */
export function getUiLanguage(): UiLanguage {
  return isUiLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : defaultUiLanguage;
}

/**
 * Load a language's catalogues once (setUiLanguage does this; a screen that shows a string in
 * a language other than the interface language — getFixedT — calls it first). If the chunk can't be loaded (it is precached, so this
 * should not happen), the switch still goes ahead and every string falls back to English.
 */
export async function loadCatalogues(language: UiLanguage): Promise<void> {
  if (language === 'en' || i18n.hasResourceBundle(language, 'common')) return;
  try {
    const bundle: Record<Namespace, object> = await loadResources[language]();
    for (const ns of namespaces) i18n.addResourceBundle(language, ns, bundle[ns], true, true);
  } catch (error) {
    if (import.meta.env.DEV) console.error(error);
  }
}

function syncDocumentLanguage(language: UiLanguage): void {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

export default i18n;
