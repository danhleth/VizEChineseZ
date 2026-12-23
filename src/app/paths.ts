// URL patterns (from contracts/ui-routes.md) and link builders. Link with these instead of
// hand-writing URLs, e.g. <Link to={to.lesson(lesson.id)}>, so routes can never drift.

export const patterns = {
  today: '/',
  learn: '/learn',
  lesson: '/learn/lesson/:lessonId',
  review: '/review',
  foundationUnit: '/learn/foundation/:unitId',
  foundationDrill: '/learn/foundation/:unitId/drill',
  character: '/character/:char',
  words: '/words',
  word: '/words/:wordId',
  progress: '/progress',
  settings: '/settings',
  credits: '/credits',
  devGallery: '/dev/gallery',
} as const;

const seg = encodeURIComponent;

export const to = {
  today: () => patterns.today,
  learn: () => patterns.learn,
  lesson: (lessonId: string) => `/learn/lesson/${seg(lessonId)}`,
  review: () => patterns.review,
  foundationUnit: (unitId: string) => `/learn/foundation/${seg(unitId)}`,
  foundationDrill: (unitId: string) => `/learn/foundation/${seg(unitId)}/drill`,
  character: (char: string) => `/character/${seg(char)}`,
  words: () => patterns.words,
  word: (wordId: string) => `/words/${seg(wordId)}`,
  progress: () => patterns.progress,
  settings: () => patterns.settings,
  credits: () => patterns.credits,
} as const;
