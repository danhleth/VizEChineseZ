// Public entry of on-device storage. Screens import services from here and hooks from
// '@/db/hooks' (kept separate so non-React code never pulls in React).
export { EChineseDB, DATABASE_NAME, SCHEMA_VERSION } from './schema';
export { configureServices, getServiceContext, resetServiceContext, type ServiceContext } from './context';
export { bundledContent, contentFromArrays, knownContentIds } from './content';
export {
  initStorage,
  requestPersistentStorage,
  getStorageStatus,
  subscribeStorageStatus,
  StorageUnavailableError,
  type StorageStatus,
  type InitStorageOptions,
} from './storage';
export {
  completeLesson,
  completeFoundationUnit,
  finishReviewSession,
  getSettings,
  getTodaySummary,
  gradeCard,
  gradeCardIfUnchanged,
  previewGrades,
  recordCharacterPractice,
  recordDrill,
  startLesson,
  startReviewSession,
  updateSettings,
  UnknownContentError,
  type CompleteLessonResult,
  type GradeCardResult,
} from './services';
export { exportBackup, importBackup, readSnapshot, type ExportedBackup, type ImportResult } from './backup';
export {
  becomesDueAt,
  queryHasLearnerState,
  queryNewWordLimit,
  queryTodaySummary,
  type DirectionStatus,
  type LessonStatus,
  type TodaySummary,
  type WordStatusDetail,
} from './queries';
export { InvalidSettingsError } from './repos/settings';
