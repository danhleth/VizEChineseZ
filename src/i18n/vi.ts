// Vietnamese interface catalogues: a separate chunk, loaded by setUiLanguage('vi') (resources.ts).

import type { Namespace } from './resources';
import viCharacter from './locales/vi/character.json';
import viCommon from './locales/vi/common.json';
import viCredits from './locales/vi/credits.json';
import viFoundation from './locales/vi/foundation.json';
import viLesson from './locales/vi/lesson.json';
import viProgress from './locales/vi/progress.json';
import viReview from './locales/vi/review.json';
import viSettings from './locales/vi/settings.json';
import viToday from './locales/vi/today.json';
import viWords from './locales/vi/words.json';

export const vi = {
  common: viCommon,
  today: viToday,
  lesson: viLesson,
  review: viReview,
  foundation: viFoundation,
  character: viCharacter,
  words: viWords,
  progress: viProgress,
  settings: viSettings,
  credits: viCredits,
} satisfies Record<Namespace, object>;
