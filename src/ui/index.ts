// EChineseZ design system ("Copybook", specs/001-beginner-hsk1-app/design/design.md).
// Import everything from '@/ui'. Components are presentational and props-driven: connect them
// to hooks in your feature; they never read the database, settings or content themselves.
// See every component in every state at /dev/gallery (dev builds).

// Types (structural, mirror data-model.md)
export type {
  AudioStatus,
  ExampleLike,
  GlossLanguage,
  GlossLike,
  Glosses,
  Provenance,
  StrokeData,
  Syllable,
  Tone,
  WordLike,
  WordStatus,
} from './types';

// Layout
export { AppShell, PrimaryNav, type AppShellProps, type NavItem, type PrimaryNavProps } from './layout/AppShell';
export { FooterRow, SessionFrame, type SessionFrameProps } from './layout/SessionFrame';
export { DateHeading, Page, PageHeader, SectionTitle, type PageHeaderProps } from './layout/Page';

// Generic components
export { Badge, type BadgeProps, type BadgeTone } from './components/Badge';
export { Button, ButtonLink, IconButton, type ButtonLinkProps, type ButtonProps, type ButtonVariant, type IconButtonProps } from './components/Button';
export { Card, Divider, SectionLabel, type CardProps } from './components/Card';
export { Dialog, type DialogProps } from './components/Dialog';
export { EmptyState, type EmptyStateProps } from './components/EmptyState';
export { Paragraphs, splitParagraphs } from './components/Paragraphs';
export { markHanzi } from './learning/markHanzi';
export { Icon, type IconName, type IconProps } from './components/Icon';
export { ListRow, RowList, RowMeta, type ListRowProps } from './components/ListRow';
export { ProgressBar, StepProgress, type ProgressBarProps, type StepProgressProps } from './components/ProgressBar';
export { FilterChip, FilterChips, SearchField, type FilterChipProps, type SearchFieldProps } from './components/SearchField';
export { SegmentedControl, type SegmentOption, type SegmentedControlProps } from './components/SegmentedControl';
export { SettingGroup, SettingRow, type SettingRowProps } from './components/SettingRow';
export { Slider, type SliderProps } from './components/Slider';
export { StatGrid, StatTile, type StatTileProps } from './components/StatTile';
export { StatusSquare, type StatusSquareProps } from './components/StatusSquare';
export { Stepper, type StepperProps } from './components/Stepper';
export { Toast, type ToastProps } from './components/Toast';
export { Toggle, type ToggleProps } from './components/Toggle';

// Learning components
export { AnswerFeedback, AnswerLine, type AnswerFeedbackProps, type AnswerLineProps } from './learning/AnswerFeedback';
export { AudioButton, type AudioButtonProps } from './learning/AudioButton';
export { GlossBlock, MtMarker, glossText, type GlossBlockProps, type GlossSize } from './learning/GlossBlock';
export { GradeButtons, RevealButton, type Grade, type GradeButtonsProps, type RevealButtonProps } from './learning/GradeButtons';
export { Hanzi, type HanziProps, type HanziSize } from './learning/Hanzi';
export { PinyinText, RevealPinyinButton, type PinyinTextProps } from './learning/PinyinText';
export { DailyMeter, MiniWordStrip, ProgressLegend, ProgressSheet, type DailyMeterProps, type MiniWordStripProps, type ProgressSheetProps } from './learning/ProgressSheet';
export {
  OptionGloss,
  OptionHanzi,
  OptionPinyin,
  OptionTone,
  QuizOption,
  QuizOptions,
  type QuizOptionProps,
  type QuizOptionState,
  type QuizOptionsProps,
} from './learning/QuizOption';
export { ReviewCard, RevealLine, type ReviewCardProps, type ReviewDirection } from './learning/ReviewCard';
export { Seal, type SealProps, type SealVariant } from './learning/Seal';
export { SoundGrid, SoundGroup, SoundHint, SoundTile, type SoundTileProps } from './learning/SoundGrid';
export { StreakBadge, type StreakBadgeProps, type StreakState } from './learning/StreakBadge';
export { loadStrokes, primeStrokes, strokeUrl, useStrokeData } from './learning/strokes';
export { TianzigeCell, type CellSize, type TianzigeCellProps } from './learning/TianzigeCell';
export { ToneList, ToneRow, type ToneRowProps } from './learning/ToneRow';
export { ToneShape, type ToneShapeProps } from './learning/ToneShape';
export { CharacterLink, ExampleBlock, LessonNote, WordCard, type CharacterLinkInfo, type ExampleBlockProps, type WordCardProps } from './learning/WordCard';
export { WordCells, type WordCellsProps } from './learning/WordCells';
export { WordRow, type WordRowProps } from './learning/WordRow';
export {
  CharacterHeader,
  ComponentChip,
  ComponentChips,
  WriterFrame,
  WriterStatus,
  WriterTools,
  hanziWriterOptions,
  type WriterFrameProps,
} from './learning/Writer';
export { focusHeading, focusWasLost, trackFocus } from './lib/focus';
