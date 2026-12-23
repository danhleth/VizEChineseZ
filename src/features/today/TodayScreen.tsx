// Today (route /, US1; design.md §6 "/ Today", contracts/ui-routes.md).
//
// One screen, one job: say what to do now. Hierarchy: date line (h1), streak, the current task
// (the only raised sheet, holding the single primary action), the next lesson (flat), the daily
// new-word meter. States (core/today.ts), in priority order:
//   first run            → "English / Tiếng Việt" switch, hero first word, primary "Start with
//                          sounds and tones"
//   reviews due          → due count, review-time estimate, preview, primary "Start review"
//                          ("Review 30 now" for a backlog). The next lesson sits beside it as a
//                          secondary action: on a busy review day (the day's reviews leave no
//                          room for a lesson in the learner's study time) it is optional and can
//                          wait until tomorrow; with the daily limit reached it says so
//   all lessons complete → celebration; reviews continue
//   daily limit reached  → "Done for today", no primary, secondary "Learn anyway"
//   busy day, reviews cleared → "that was a full day", no primary, secondary "Learn it anyway"
//   otherwise            → the next lesson is the task, primary "Start Lesson N: …"
// Storage unavailable adds a plain notice that progress cannot be saved here.

import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { to } from '@/app/paths';
import type { Lesson } from '@/content';
import type { TodaySummary } from '@/db';
import { useSettings, useStorageStatus, useToday, useTodaySummary } from '@/db/hooks';
import { getServiceContext, updateSettings } from '@/db';
import type { UiLanguage } from '@/core/types';
import { setUiLanguage } from '@/i18n';
import { useAudio } from '@/audio';
import { fullLesson, lessonNumber, useLessonTitle, wordsOf } from '@/features/lesson/labels';
import {
  AudioButton,
  ButtonLink,
  Card,
  DailyMeter,
  DateHeading,
  GlossBlock,
  Icon,
  markHanzi,
  MiniWordStrip,
  Page,
  Seal,
  SegmentedControl,
  StreakBadge,
  Toast,
  WordCells,
  type StreakState,
} from '@/ui';
import { formatLongDate, useContentLanguage, useFormatWhen } from './format';
import { StorageNotice } from './StorageNotice';
import { useDueWords } from './useDueWords';
import styles from './Today.module.css';

type ToastKey = 'lessonExit' | 'reviewExit';

export function TodayScreen() {
  const { t } = useTranslation('today');
  const lang = useContentLanguage();
  const summary = useTodaySummary();
  const storage = useStorageStatus();
  const day = useToday();
  const location = useLocation();
  const navigate = useNavigate();
  const toastKey = (location.state as { toast?: ToastKey } | null)?.toast;

  const { clock } = getServiceContext();
  const date = formatLongDate(clock.now(), lang, clock.timeZone());
  // Re-render the date line when the local day changes.
  void day;

  useEffect(() => {
    document.title = `${t('dateHeading', { date })} · EChineseZ`;
  }, [t, date]);

  const unavailable = storage.state === 'unavailable';

  return (
    <Page>
      <header className={styles.head}>
        <DateHeading>{t('dateHeading', { date })}</DateHeading>
        {summary ? <Streak summary={summary} /> : unavailable ? <StreakBadge count={0} state="zero" /> : null}
      </header>
      {unavailable && <StorageNotice />}
      {summary ? <TodayBody summary={summary} /> : unavailable ? <UnavailableBody /> : null}
      <Toast
        message={toastKey ? t(`toast.${toastKey}`) : null}
        onDismiss={() => void navigate(location.pathname, { replace: true, state: null })}
      />
    </Page>
  );
}

function Streak({ summary }: { summary: TodaySummary }) {
  const { current, best, activeToday } = summary.streak;
  const state: StreakState = activeToday ? 'active' : current > 0 ? 'pending' : best > 0 ? 'broken' : 'zero';
  return <StreakBadge count={current} state={state} />;
}

function TodayBody({ summary }: { summary: TodaySummary }) {
  const nextLesson = fullLesson(summary.nextLesson);
  switch (summary.state) {
    case 'first-run':
      if (nextLesson) return <FirstRun lesson={nextLesson} foundation={fullLesson(summary.nextFoundation)} />;
      break;
    case 'review':
      return (
        <div className={styles.grid}>
          {summary.allLessonsComplete && <AllDone flat />}
          <DueTask summary={summary} />
          {nextLesson && <NextLessonBlock summary={summary} lesson={nextLesson} />}
        </div>
      );
    case 'done-limit':
      if (nextLesson) {
        return (
          <div className={styles.grid}>
            <DoneForToday summary={summary} lesson={nextLesson} />
          </div>
        );
      }
      break;
    case 'done-busy':
      if (nextLesson) {
        return (
          <div className={styles.grid}>
            <DoneBusyDay summary={summary} lesson={nextLesson} />
          </div>
        );
      }
      break;
    case 'lesson':
      if (nextLesson) {
        return (
          <div className={styles.grid}>
            <LessonTask summary={summary} lesson={nextLesson} />
            <aside className={styles.aside}>
              <ReviewsLine summary={summary} />
            </aside>
          </div>
        );
      }
      break;
    case 'all-done':
      break;
  }
  return (
    <div className={styles.grid}>
      <AllDone>
        <ReviewsLine summary={summary} />
      </AllDone>
    </div>
  );
}

// ── Reviews line ────────────────────────────────────────────────────────────────────────────

/** The reviews status when nothing is due (carries today-due-count = 0). */
function ReviewsLine({ summary }: { summary: TodaySummary }) {
  const { t } = useTranslation('today');
  const when = useFormatWhen();
  let text: string;
  if (summary.nextDueAt === null) text = t('reviews.noneYet');
  else if (summary.reviewsDoneToday > 0) text = t('reviews.done', { when: when(summary.nextDueAt) });
  else text = t('reviews.notYet', { when: when(summary.nextDueAt) });
  return (
    <p className={styles.quiet} data-testid="today-due-count" data-count={summary.dueCount}>
      {text}
    </p>
  );
}

// ── Reviews due ─────────────────────────────────────────────────────────────────────────────

function DueTask({ summary }: { summary: TodaySummary }) {
  const { t } = useTranslation('today');
  const settings = useSettings();
  const words = useDueWords(summary.dueCount);
  const backlog = summary.backlog;
  // Review time for everything due today at the learner's own pace (core/pace.ts), not just
  // the next session; the line says it counts reviews (a lesson is extra).
  const minutes = Math.max(1, Math.round(summary.reviewMinutes));
  return (
    <Card className={styles.task} aria-labelledby="today-due-h">
      <div>
        <h2 id="today-due-h" className={styles.taskTitle}>
          <span data-testid="today-due-count" data-count={summary.dueCount}>
            <span className={styles.dueN}>{summary.dueCount}</span> {t('due.words', { count: summary.dueCount })}
          </span>
        </h2>
        <p className={styles.sub} data-testid="today-due-minutes" data-minutes={minutes}>
          {t('due.minutes', { count: minutes })}
          {backlog && <> {t('due.backlog', { size: settings.sessionSize })}</>}
        </p>
      </div>
      {words.length > 0 && (
        <div className={styles.mini}>
          <MiniWordStrip words={words} total={summary.dueCount} />
        </div>
      )}
      <ButtonLink to={to.review()} variant="primary" block data-testid="today-primary-action">
        {backlog ? t('due.startSome', { count: summary.nextSessionSize }) : t('due.start')}
      </ButtonLink>
    </Card>
  );
}

// ── Next lesson ─────────────────────────────────────────────────────────────────────────────

function LessonFacts({ lesson, titleId, optional = false }: { lesson: Lesson; titleId: string; optional?: boolean }) {
  const { t } = useTranslation('today');
  const title = useLessonTitle();
  const words = wordsOf(lesson);
  return (
    <>
      <div>
        <p className={styles.kicker}>{optional ? t('next.optionalLabel') : t('next.label')}</p>
        <h2 id={titleId} className={styles.taskTitle}>
          {title(lesson)}
        </h2>
        <p className={styles.sub}>{t('next.newWords', { count: words.length })}</p>
      </div>
      <div className={styles.mini}>
        <MiniWordStrip words={words.map((w) => w.hanzi)} moreLabel={(n) => `+${n}`} />
      </div>
    </>
  );
}

/**
 * The next foundation unit: recommended first before any vocabulary lesson; once lessons are
 * under way, offered as a revisit of the sounds. Nothing when every unit is done.
 */
function RecommendedFirst({ summary }: { summary: TodaySummary }) {
  const { t } = useTranslation('today');
  const title = useLessonTitle();
  const foundation = fullLesson(summary.nextFoundation);
  if (!foundation?.unitId) return null;
  return (
    <p className={styles.quiet}>
      <Link to={to.foundationUnit(foundation.unitId)} className={styles.link} data-testid="today-foundation-link">
        {summary.vocabularyStarted ? t('next.revisitSounds', { title: title(foundation) }) : t('next.recommendedFirst', { title: title(foundation) })}
      </Link>
    </p>
  );
}

function Meter({ summary }: { summary: TodaySummary }) {
  const { t } = useTranslation('today');
  const { newWordsToday, limit } = summary.newWords;
  return (
    <div className={styles.meter}>
      <DailyMeter count={newWordsToday} total={limit} label={t('next.newToday', { count: newWordsToday, total: limit })} />
    </div>
  );
}

/** Nothing due: the next lesson is the task and holds the primary action. */
function LessonTask({ summary, lesson }: { summary: TodaySummary; lesson: Lesson }) {
  const { t } = useTranslation('today');
  const title = useLessonTitle();
  return (
    <Card className={styles.task} aria-labelledby="today-next-h">
      <LessonFacts lesson={lesson} titleId="today-next-h" />
      <ButtonLink to={to.lesson(lesson.id)} variant="primary" block data-testid="today-primary-action">
        {t('next.startNamed', { title: title(lesson) })}
      </ButtonLink>
      <RecommendedFirst summary={summary} />
      <Meter summary={summary} />
    </Card>
  );
}

/**
 * Reviews are the task: the next lesson sits flat beside it with a secondary action. With the
 * daily new-word limit reached it says so (learning it is still possible). On a busy review day
 * it is marked optional and says it can wait until tomorrow (never blocked).
 */
function NextLessonBlock({ summary, lesson }: { summary: TodaySummary; lesson: Lesson }) {
  const { t } = useTranslation('today');
  const { reached, newWordsToday, limit } = summary.newWords;
  const busy = summary.busyReviewDay;
  const optional = busy || reached;
  return (
    <section className={styles.flat} aria-labelledby="today-next-h" data-testid="today-next-lesson" data-optional={optional || undefined}>
      <LessonFacts lesson={lesson} titleId="today-next-h" optional={optional} />
      {reached ? (
        <p className={styles.quiet} data-testid="today-limit-reached">
          {t('next.limitReached', { count: newWordsToday, limit })}
        </p>
      ) : (
        busy && (
          <p className={styles.quiet} data-testid="today-busy-day">
            {t('next.busyDay', { count: Math.max(1, Math.round(summary.dayReviewMinutes)) })}
          </p>
        )
      )}
      <ButtonLink
        to={to.lesson(lesson.id)}
        state={reached ? { limitAcknowledged: true } : undefined}
        variant={optional ? 'quiet' : 'secondary'}
        block
      >
        {reached ? t('done.learnAnyway') : busy ? t('next.startOptional') : t('next.start')}
      </ButtonLink>
      <RecommendedFirst summary={summary} />
      <Meter summary={summary} />
    </section>
  );
}

// ── Done for today ──────────────────────────────────────────────────────────────────────────

function DoneForToday({ summary, lesson }: { summary: TodaySummary; lesson: Lesson }) {
  const { t } = useTranslation('today');
  const { newWordsToday, limit } = summary.newWords;
  return (
    <Card className={styles.task} aria-labelledby="today-done-h" data-testid="today-done" data-reason="limit">
      <div className={styles.doneHead}>
        <Seal size="lg">好</Seal>
        <h2 id="today-done-h" className={styles.taskTitle}>
          {t('done.title')}
        </h2>
      </div>
      <p className={styles.body}>{t('done.body', { count: newWordsToday })}</p>
      <p className={styles.meta}>{t('done.rest', { limit })}</p>
      <ReviewsLine summary={summary} />
      <ButtonLink to={to.lesson(lesson.id)} state={{ limitAcknowledged: true }} variant="secondary" block data-testid="today-learn-anyway">
        {t('done.learnAnyway')}
      </ButtonLink>
      <Meter summary={summary} />
    </Card>
  );
}

/** Reviews cleared on a busy day: the day was full; the lesson waits for tomorrow (or now, if wanted). */
function DoneBusyDay({ summary, lesson }: { summary: TodaySummary; lesson: Lesson }) {
  const { t } = useTranslation('today');
  const title = useLessonTitle();
  return (
    <Card className={styles.task} aria-labelledby="today-done-h" data-testid="today-done" data-reason="busy">
      <div className={styles.doneHead}>
        <Seal size="lg">好</Seal>
        <h2 id="today-done-h" className={styles.taskTitle}>
          {t('busyDone.title')}
        </h2>
      </div>
      <p className={styles.body}>
        {t('busyDone.body', { count: Math.max(1, Math.round(summary.dayReviewMinutes)), budget: summary.dailyStudyMinutes })}
      </p>
      <p className={styles.meta}>{t('busyDone.tomorrow', { title: title(lesson) })}</p>
      <ReviewsLine summary={summary} />
      <ButtonLink to={to.lesson(lesson.id)} variant="secondary" block data-testid="today-learn-anyway">
        {t('busyDone.learnAnyway')}
      </ButtonLink>
      <Meter summary={summary} />
    </Card>
  );
}

// ── All lessons complete ────────────────────────────────────────────────────────────────────

function AllDone({ children, flat = false }: { children?: ReactNode; flat?: boolean }) {
  const { t } = useTranslation('today');
  return (
    <Card
      className={styles.task}
      elevation={flat ? 'flat' : 'raised'}
      aria-labelledby="today-all-h"
      data-testid={flat ? undefined : 'today-done'}
      data-reason={flat ? undefined : 'all'}
    >
      <div className={styles.allDone}>
        <Seal size="xl" label={t('allDone.seal')}>
          一
        </Seal>
        <h2 id="today-all-h" className={styles.taskTitle}>
          {t('allDone.title')}
        </h2>
        <p className={styles.meta}>{t('allDone.body')}</p>
      </div>
      {children}
    </Card>
  );
}

// ── First run ───────────────────────────────────────────────────────────────────────────────

function FirstRun({ lesson, foundation }: { lesson: Lesson; foundation: Lesson | null }) {
  const { t } = useTranslation('today');
  const { t: tl } = useTranslation('lesson');
  const title = useLessonTitle();
  const settings = useSettings();
  const words = wordsOf(lesson);
  const n = lessonNumber(lesson.id);
  const hero = words[0];
  const audio = useAudio(hero ? { kind: 'word', hanzi: hero.hanzi, audio: hero.audio, syllableAudio: hero.syllableAudio } : null);
  if (!hero) return null;
  const lessonTitle = title(lesson);
  return (
    <div className={styles.firstWrap}>
      <FirstRunLanguage />
      <Card className={styles.first} aria-label={lessonTitle}>
        <WordCells hanzi={hero.hanzi} syllables={hero.syllables} pinyinText={hero.pinyin} size="first" />
        <div className={styles.heroAudio}>
          <AudioButton status={audio.status} onPlay={audio.play} text={hero.hanzi} />
        </div>
        <GlossBlock gloss={hero.gloss} languages={settings.glossLanguages} size="card" align="center" className={styles.heroGloss} />
        <p className={styles.lead}>
          {markHanzi(t('first.lead', { word: hero.hanzi, count: words.length - 1, lesson: n == null ? lessonTitle : tl('lessonShort', { n }) }))}
        </p>
        {foundation?.unitId ? (
          <>
            <ButtonLink to={to.foundationUnit(foundation.unitId)} variant="primary" block data-testid="today-primary-action">
              {t('first.startSounds')}
            </ButtonLink>
            <ButtonLink to={to.lesson(lesson.id)} variant="quiet" className={styles.quietLink}>
              {t('first.skipToLesson', { title: lessonTitle })}
            </ButtonLink>
          </>
        ) : (
          <ButtonLink to={to.lesson(lesson.id)} variant="primary" block data-testid="today-primary-action">
            {t('first.startLesson', { title: lessonTitle })}
          </ButtonLink>
        )}
      </Card>
      <FirstRunNotes />
    </div>
  );
}

/**
 * First run: a small, obvious interface-language switch (the install started in the browser's
 * language). The choice is stored like the Settings one; without storage it applies for now.
 */
function FirstRunLanguage() {
  const { i18n } = useTranslation();
  const current: UiLanguage = i18n.resolvedLanguage === 'vi' ? 'vi' : 'en';
  const choose = (uiLanguage: UiLanguage) => {
    updateSettings({ uiLanguage }).catch(() => setUiLanguage(uiLanguage).catch(() => undefined));
  };
  return (
    <div className={styles.language}>
      <SegmentedControl<UiLanguage>
        label="Language · Ngôn ngữ"
        data-testid="today-ui-language"
        value={current}
        onChange={choose}
        options={[
          { value: 'en', label: 'English', lang: 'en' },
          { value: 'vi', label: 'Tiếng Việt', lang: 'vi' },
        ]}
      />
    </div>
  );
}

function FirstRunNotes() {
  const { t } = useTranslation('today');
  return (
    <>
      <div className={styles.info}>
        <span className={styles.infoGlyph} aria-hidden="true" />
        <p className={styles.quiet}>
          <span data-testid="today-due-count" data-count={0}>
            {t('reviews.noneYet')}
          </span>{' '}
          {t('reviews.noneYetHint')}
        </p>
      </div>
      <div className={styles.info}>
        <Icon name="device" size="sm" className={styles.infoIcon} />
        <p className={styles.quiet}>
          {t('first.deviceOnly')}{' '}
          <Link to={to.settings()} className={styles.link}>
            {t('first.restore')}
          </Link>
        </p>
      </div>
      <p className={styles.credits}>
        <Link to={to.credits()} className={styles.link}>
          {t('first.credits')}
        </Link>
      </p>
    </>
  );
}

/** Storage unavailable: the summary cannot load, so offer the course start (nothing is kept). */
function UnavailableBody() {
  const lessonId = getServiceContext().content.lessons.find((l) => l.stage === 'hsk1')?.id;
  const lesson = lessonId ? fullLesson({ id: lessonId }) : null;
  if (!lesson) return null;
  return <FirstRun lesson={lesson} foundation={null} />;
}
