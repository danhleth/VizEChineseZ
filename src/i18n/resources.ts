// Every interface-string catalogue. English (also the fallback language) is bundled with the
// app's entry; Vietnamese is its own chunk (./vi.ts), loaded by setUiLanguage before it is
// applied — before the first render when it is the stored language. Both are precached by the
// service worker, so the app still works offline in either language.
//
// One namespace per feature so parallel work never edits the same file. Feature engineers edit
// only src/i18n/locales/{en,vi}/<their namespace>.json; this file does not need to change.
// Keys are type-checked against the English catalogue (see i18next.d.ts): add a key to
// en/<ns>.json first, then the same key to vi/<ns>.json.

import enCharacter from './locales/en/character.json';
import enCommon from './locales/en/common.json';
import enCredits from './locales/en/credits.json';
import enFoundation from './locales/en/foundation.json';
import enLesson from './locales/en/lesson.json';
import enProgress from './locales/en/progress.json';
import enReview from './locales/en/review.json';
import enSettings from './locales/en/settings.json';
import enToday from './locales/en/today.json';
import enWords from './locales/en/words.json';

export const namespaces = [
  'common',
  'today',
  'lesson',
  'review',
  'foundation',
  'character',
  'words',
  'progress',
  'settings',
  'credits',
] as const;

export type Namespace = (typeof namespaces)[number];

export const resources = {
  en: {
    common: enCommon,
    today: enToday,
    lesson: enLesson,
    review: enReview,
    foundation: enFoundation,
    character: enCharacter,
    words: enWords,
    progress: enProgress,
    settings: enSettings,
    credits: enCredits,
  },
} satisfies Record<'en', Record<Namespace, object>>;

/** Catalogues of the other interface languages, loaded on demand. */
export const loadResources = {
  vi: () => import('./vi').then((m) => m.vi),
} satisfies Record<string, () => Promise<Record<Namespace, object>>>;
