// Gallery content: every component in every state, with a usage snippet beside each.
// Demo copy switches with the interface language and uses the longest Vietnamese strings from
// the prototype, so wrapping can be reviewed at 360 px.

import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button, ButtonLink, IconButton } from '../components/Button';
import { Card, Divider, SectionLabel } from '../components/Card';
import { Dialog } from '../components/Dialog';
import { EmptyState } from '../components/EmptyState';
import { ListRow, RowList, RowMeta } from '../components/ListRow';
import { ProgressBar, StepProgress } from '../components/ProgressBar';
import { FilterChip, FilterChips, SearchField } from '../components/SearchField';
import { SegmentedControl } from '../components/SegmentedControl';
import { SettingGroup, SettingRow } from '../components/SettingRow';
import { Slider } from '../components/Slider';
import { StatGrid, StatTile } from '../components/StatTile';
import { StatusSquare } from '../components/StatusSquare';
import { Stepper } from '../components/Stepper';
import { Toast } from '../components/Toast';
import { Toggle } from '../components/Toggle';
import { AppShell, PrimaryNav } from '../layout/AppShell';
import { DateHeading, PageHeader, SectionTitle } from '../layout/Page';
import { FooterRow, SessionFrame } from '../layout/SessionFrame';
import { AnswerFeedback, AnswerLine } from '../learning/AnswerFeedback';
import { AudioButton } from '../learning/AudioButton';
import { GlossBlock } from '../learning/GlossBlock';
import { GradeButtons, RevealButton } from '../learning/GradeButtons';
import { Hanzi } from '../learning/Hanzi';
import { PinyinText } from '../learning/PinyinText';
import { DailyMeter, MiniWordStrip, ProgressLegend, ProgressSheet } from '../learning/ProgressSheet';
import { OptionGloss, OptionHanzi, OptionPinyin, OptionTone, QuizOption, QuizOptions, type QuizOptionState } from '../learning/QuizOption';
import { ReviewCard, RevealLine } from '../learning/ReviewCard';
import { Seal } from '../learning/Seal';
import { SoundGrid, SoundGroup, SoundHint, SoundTile } from '../learning/SoundGrid';
import { StreakBadge } from '../learning/StreakBadge';
import { TianzigeCell } from '../learning/TianzigeCell';
import { ToneList, ToneRow } from '../learning/ToneRow';
import { ToneShape } from '../learning/ToneShape';
import { ExampleBlock, WordCard } from '../learning/WordCard';
import { WordCells } from '../learning/WordCells';
import { WordRow } from '../learning/WordRow';
import { CharacterHeader, ComponentChip, ComponentChips, WriterFrame, WriterStatus, WriterTools } from '../learning/Writer';
import type { AudioStatus, GlossLanguage, Tone } from '../types';
import { bukeqi, le, nar, nihao, rows, sheet, strokes, xiexie, xuexi, zaijian } from './sample';
import styles from './Gallery.module.css';

function useL() {
  const { i18n } = useTranslation();
  const vi = i18n.resolvedLanguage === 'vi';
  return (en: string, viText: string) => (vi ? viText : en);
}

function Demo({ id, title, usage, notes, children }: { id: string; title: string; usage?: string; notes?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.demo} id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className={styles.demoTitle} lang="en">
        {title}
      </h2>
      {notes && (
        <p className={styles.notes} lang="en">
          {notes}
        </p>
      )}
      <div className={styles.demoBody}>
        <div className={styles.specimen}>{children}</div>
        {usage && (
          <pre className={styles.code} lang="en">
            <code>{usage.trim()}</code>
          </pre>
        )}
      </div>
    </section>
  );
}

function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.state}>
      <p className={styles.stateLabel} lang="en">
        {label}
      </p>
      {children}
    </div>
  );
}

const NAV = (L: (en: string, vi: string) => string) => [
  { to: '/dev/gallery', label: L('Today', 'Hôm nay'), glyph: '今', end: true },
  { to: '/learn', label: L('Learn', 'Học'), glyph: '学' },
  { to: '/words', label: L('Words', 'Từ vựng'), glyph: '词' },
  { to: '/progress', label: L('Progress', 'Tiến độ'), glyph: '进' },
  { to: '/settings', label: L('Settings', 'Cài đặt'), glyph: '设' },
];

export function GallerySections({ glossLanguages }: { glossLanguages: GlossLanguage[] }) {
  const L = useL();
  const toc = [
    ['tokens', 'Tokens'],
    ['shell', 'AppShell'],
    ['session', 'SessionFrame'],
    ['page', 'PageHeader'],
    ['button', 'Button'],
    ['card', 'Card'],
    ['progress', 'Progress'],
    ['stat', 'StatTile'],
    ['dialog', 'Dialog'],
    ['toast', 'Toast'],
    ['search', 'SearchField'],
    ['row', 'ListRow'],
    ['controls', 'Settings controls'],
    ['empty', 'EmptyState'],
    ['badge', 'Badge'],
    ['status', 'StatusSquare'],
    ['cell', 'TianzigeCell'],
    ['cells', 'WordCells'],
    ['hanzi', 'Hanzi'],
    ['pinyin', 'PinyinText'],
    ['gloss', 'GlossBlock'],
    ['audio', 'AudioButton'],
    ['wordcard', 'WordCard'],
    ['wordrow', 'WordRow'],
    ['quiz', 'QuizOption'],
    ['feedback', 'AnswerFeedback'],
    ['review', 'ReviewCard'],
    ['grades', 'GradeButtons'],
    ['tone', 'ToneShape'],
    ['seal', 'Seal / StreakBadge'],
    ['sound', 'SoundGrid'],
    ['sheet', 'ProgressSheet'],
    ['writer', 'Writer'],
  ] as const;
  return (
    <div className={styles.page}>
      <header className={styles.pageHead} lang="en">
        <h1 className={styles.pageTitle}>Component gallery</h1>
        <p className={styles.notes}>
          Import from <code>@/ui</code>. Every component is presentational: pass data and callbacks from your feature&rsquo;s hooks. Meanings
          shown: <b>{glossLanguages.join(' + ')}</b>.
        </p>
        <nav aria-label="Gallery sections" className={styles.toc}>
          {toc.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <Tokens />
      <ShellDemos L={L} />
      <SessionDemos L={L} glossLanguages={glossLanguages} />
      <PageDemos L={L} />
      <ButtonDemos L={L} />
      <CardDemos L={L} />
      <ProgressDemos L={L} />
      <StatDemos L={L} />
      <DialogDemos L={L} />
      <ToastDemos L={L} />
      <SearchDemos L={L} glossLanguages={glossLanguages} />
      <RowDemos L={L} />
      <ControlDemos L={L} />
      <EmptyDemos L={L} />
      <BadgeDemos L={L} />
      <StatusDemos />
      <CellDemos />
      <WordCellsDemos />
      <HanziDemos />
      <PinyinDemos />
      <GlossDemos glossLanguages={glossLanguages} />
      <AudioDemos />
      <WordCardDemos L={L} glossLanguages={glossLanguages} />
      <WordRowDemos glossLanguages={glossLanguages} />
      <QuizDemos L={L} glossLanguages={glossLanguages} />
      <FeedbackDemos L={L} glossLanguages={glossLanguages} />
      <ReviewDemos glossLanguages={glossLanguages} />
      <GradeDemos L={L} />
      <ToneDemos L={L} />
      <SealDemos />
      <SoundDemos L={L} />
      <SheetDemos L={L} />
      <WriterDemos L={L} />
    </div>
  );
}

type LFn = (en: string, vi: string) => string;

/* ------------------------------------------------------------------ tokens */

function Tokens() {
  const swatches = [
    ['--c-paper', 'paper'],
    ['--c-sheet', 'sheet'],
    ['--c-sunk', 'sunk'],
    ['--c-rule', 'rule'],
    ['--c-rule-strong', 'rule-strong'],
    ['--c-grid-strong', 'grid-strong'],
    ['--c-ink', 'ink'],
    ['--c-ink-2', 'ink-2'],
    ['--c-ink-3', 'ink-3'],
    ['--c-focus', 'focus'],
    ['--c-seal', 'seal'],
    ['--c-tone-1', 'tone 1'],
    ['--c-tone-2', 'tone 2'],
    ['--c-tone-3', 'tone 3'],
    ['--c-tone-4', 'tone 4'],
    ['--c-tone-5', 'neutral'],
    ['--c-correct', 'correct'],
    ['--c-wrong', 'wrong'],
    ['--c-due', 'due'],
    ['--c-new', 'new'],
    ['--c-learning', 'learning'],
  ];
  return (
    <Demo
      id="tokens"
      title="Tokens: colour and type"
      notes="src/ui/tokens.css, copied unchanged from the design. Type specimens check that Vietnamese stacked marks and pinyin carons render in Andika / Charis SIL (not a fallback)."
    >
      <div className={styles.swatches}>
        {swatches.map(([v, name]) => (
          <span key={v} className={styles.swatch}>
            <i style={{ background: `var(${v})` }} />
            {name}
          </span>
        ))}
      </div>
      <div className={styles.specimens}>
        <p className={styles.specUi} lang="vi">
          Andika · Bắt đầu ôn tập · Thiết bị không phát được âm thanh · Ễ ặ ệ ữ ỹ đ ơ ư
        </p>
        <p className={styles.specUi} lang="zh-Latn-pinyin">
          ā á ǎ à · ē é ě è · ī í ǐ ì · ō ó ǒ ò · ū ú ǔ ù · ǖ ǘ ǚ ǜ ü · ɑ ɡ
        </p>
        <p className={styles.specGloss} lang="vi">
          Charis SIL · tạm biệt; hẹn gặp lại · Độ chính xác khi ôn · Nguồn dữ liệu và giấy phép
        </p>
        <p className={styles.specGloss} lang="en">
          Charis SIL · to study; to learn · You’ll get this one again — 18 words to review
        </p>
        <p>
          <Hanzi size="sentence">系统字体：你好，谢谢，学习，再见。</Hanzi> <Hanzi size="sentence" kai>楷体 再见</Hanzi>
        </p>
      </div>
    </Demo>
  );
}

/* ------------------------------------------------------------------ layout */

function ShellDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="shell"
      title="AppShell + PrimaryNav"
      notes="Bottom bar below 840 px, 96 px side rail from 840 px (switch the width). The live shell wraps every tab route — see / and /words. Hidden in session flows."
      usage={`
// src/app/Shell.tsx (already wired)
<AppShell nav={<PrimaryNav label={t('nav.label')} items={[
  { to: to.today(), label: t('nav.today'), glyph: '今', end: true },
  { to: to.learn(), label: t('nav.learn'), glyph: '学' }, …
]} />}>
  <Outlet />
</AppShell>`}
    >
      <div className={styles.viewport}>
        <AppShell nav={<PrimaryNav label="Primary (demo)" items={NAV(L)} />}>
          <PageHeader title={L('Words', 'Từ vựng')} aside={L('150 in HSK 1', '150 từ HSK 1')} />
          <p className={styles.notes}>{L('Screen content scrolls; the bar stays.', 'Nội dung cuộn; thanh điều hướng giữ nguyên.')}</p>
        </AppShell>
      </div>
    </Demo>
  );
}

function SessionDemos({ L, glossLanguages }: { L: LFn; glossLanguages: GlossLanguage[] }) {
  const [audio, setAudio] = useState<AudioStatus>('idle');
  return (
    <Demo
      id="session"
      title="SessionFrame"
      notes="Lesson / quiz / review / drill: × exit (Esc), progress + count, scrolling body, footer pinned in the thumb zone. Content max 640 px on wide screens."
      usage={`
<SessionFrame
  exitLabel={t('lesson:exit')}           // "Exit lesson (progress is kept)"
  onExit={() => { navigate(to.today()); showToast(t('lesson:saved')); }}
  progress={<StepProgress total={6} current={3} label={t('lesson:wordOf', { n: 3, total: 6 })} />}
  footer={<FooterRow>
    <IconButton … /> or <Button variant="secondary" icon="back" aria-label={t('lesson:previous')} />
    <Button variant="primary" data-testid="lesson-next">{t('lesson:nextWord')}</Button>
  </FooterRow>}
  feedback={answered && <AnswerFeedback … />}   // replaces the footer
>
  <WordCard … />
</SessionFrame>`}
    >
      <div className={styles.viewport}>
        <SessionFrame
          onExit={() => {}}
          escapeExits={false}
          exitLabel={L('Exit lesson (progress is kept)', 'Thoát bài học (tiến độ vẫn được giữ)')}
          progress={<StepProgress total={6} current={3} label={L('Word 3 of 6', 'Từ 3/6')} />}
          footer={
            <FooterRow>
              <Button variant="secondary" icon="back" aria-label={L('Previous word', 'Từ trước')} />
              <Button variant="primary" data-testid="lesson-next">
                {L('Next word', 'Từ tiếp theo')}
              </Button>
            </FooterRow>
          }
        >
          <WordCard
            word={xiexie}
            glossLanguages={glossLanguages}
            strokes={strokes}
            audioStatus={audio}
            onPlayAudio={() => setAudio(audio === 'playing' ? 'idle' : 'playing')}
            onPlayExample={() => {}}
          />
        </SessionFrame>
      </div>
    </Demo>
  );
}

function PageDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="page"
      title="Page, PageHeader, DateHeading, SectionTitle"
      usage={`
<Page width="narrow">                   // wide (72 rem, default) | narrow (640 px)
  <PageHeader title={t('words:title')} aside={t('words:count', { n: 150 })} />
  <PageHeader back={{ to: to.learn(), label: t('nav.learn') }} title={unit.title} intro={unit.body} />
</Page>
<DateHeading>{t('today:date', { date })}</DateHeading>   // Today's h1
<SectionTitle>HSK 1</SectionTitle>`}
    >
      <div className={styles.fakeH1}>
        <PageHeader title={L('Words', 'Từ vựng')} aside={L('150 in HSK 1', '150 từ HSK 1')} />
        <PageHeader
          back={{ to: '/learn', label: L('Learn', 'Học') }}
          title={L('Four tones and a light one', 'Bốn thanh điệu và thanh nhẹ')}
          intro={L(
            'Every syllable has a pitch shape. Same sounds, different tone, different word. Tap a row to hear ma in that tone.',
            'Mỗi âm tiết có một đường cao độ riêng. Cùng âm, khác thanh là khác từ. Chạm vào từng dòng để nghe “ma” với thanh đó.',
          )}
        />
        <DateHeading>{L('Today, Tuesday 22 December', 'Hôm nay, Thứ Ba 22 tháng 12')}</DateHeading>
        <SectionTitle>{L('Sounds of Mandarin', 'Âm tiếng Trung')}</SectionTitle>
      </div>
    </Demo>
  );
}

/* ------------------------------------------------------------------ generic */

function ButtonDemos({ L }: { L: LFn }) {
  const [write, setWrite] = useState(true);
  return (
    <Demo
      id="button"
      title="Button, ButtonLink, IconButton"
      notes="Primary = ink fill (one per screen). Min height 56 (quiet 48). Labels wrap, never truncate. Key hints show only with a fine pointer."
      usage={`
<ButtonLink to={to.review()} variant="primary" block data-testid="today-primary-action">
  {t('today:startReview')}
</ButtonLink>
<Button variant="secondary" block onClick={…}>…</Button>
<Button variant="quiet">…</Button>
<Button variant="danger" block>{t('settings:replace')}</Button>   // import confirm only
<Button variant="primary" block keyHint={t('ui.keys.enter')}>{t('actions.continue')}</Button>
<Button size="sm" icon="pen" pressed={writing}>…</Button>         // writing tools
<IconButton icon="close" label={t('lesson:exit')} onClick={…} />`}
    >
      <div className={styles.stack}>
        <ButtonLink to="/dev/gallery" variant="primary" block>
          {L('Start with sounds and tones', 'Bắt đầu với âm và thanh điệu')}
        </ButtonLink>
        <Button variant="secondary" block>
          {L('Start lesson', 'Bắt đầu bài học')}
        </Button>
        <Button variant="quiet">{L('Or go straight to Lesson 1: Greetings', 'Hoặc vào thẳng Bài 1: Chào hỏi')}</Button>
        <Button variant="primary" block keyHint="Enter">
          {L('Continue', 'Tiếp tục')}
        </Button>
        <Button variant="danger" block>
          {L('Replace progress', 'Thay thế tiến độ')}
        </Button>
        <Button variant="primary" block disabled>
          {L('Disabled', 'Không khả dụng')}
        </Button>
        <div className={styles.row}>
          <Button variant="primary">{L('Practise: hear and pick the tone', 'Luyện tập: nghe và chọn thanh')}</Button>
          <IconButton icon="close" label={L('Close', 'Đóng')} />
          <IconButton icon="back" label={L('Back', 'Quay lại')} />
        </div>
        <WriterTools>
          <Button size="sm" icon="play">
            {L('Watch', 'Xem')}
          </Button>
          <Button size="sm" icon="pen" pressed={write} onClick={() => setWrite((v) => !v)}>
            {L('Write', 'Viết')}
          </Button>
          <Button size="sm" icon="replay">
            {L('Restart', 'Làm lại')}
          </Button>
        </WriterTools>
      </div>
    </Demo>
  );
}

function CardDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="card"
      title="Card (sheet), Divider, SectionLabel"
      notes="Raised (level 1) only for the sheet holding the current task. Flat = sheet colour + hairline. In dark mode level 1 is a 1 px rule, no shadow."
      usage={`
<Card>…</Card>                         // raised, 20 px radius, 24 × 16 padding
<Card elevation="flat">…</Card>
<Divider />  <Divider dashed />  <SectionLabel>{t('ui.word.example')}</SectionLabel>`}
    >
      <div className={styles.stack}>
        <Card>
          <h3 className={styles.taskH}>
            <span className={styles.due}>18</span> {L('words to review', 'từ cần ôn')}
          </h3>
          <p className={styles.meta}>{L('About 6 minutes', 'Khoảng 6 phút')}</p>
          <Divider />
          <SectionLabel>{L('Example', 'Ví dụ')}</SectionLabel>
          <p className={styles.meta}>{L('Raised sheet', 'Tờ nổi')}</p>
        </Card>
        <Card elevation="flat">
          <SectionLabel>{L('Flat sheet', 'Tờ phẳng')}</SectionLabel>
          <Divider dashed />
        </Card>
      </div>
    </Demo>
  );
}

function ProgressDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="progress"
      title="ProgressBar, StepProgress"
      notes="Bars are decorative; the text is always present."
      usage={`
<StepProgress total={6} current={3} label={t('lesson:wordOf', …)} />
<ProgressBar value={12} max={30} label={t('ui.progress.count', { current: 12, total: 30 })}
             extra={again > 0 && t('review:toRepeat', { count: again })} />`}
    >
      <div className={styles.stack}>
        <StepProgress total={6} current={3} label={L('Word 3 of 6', 'Từ 3/6')} />
        <ProgressBar value={5} max={13} label={L('5 of 13', '5/13')} />
        <ProgressBar value={12} max={30} label={L('12 of 30', '12/30')} extra={L('2 to repeat', '2 thẻ ôn lại')} />
      </div>
    </Demo>
  );
}

function StatDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="stat"
      title="StatTile, StatGrid"
      notes="2 × 2 on phones, 4 across from 840 px. No icons, no arrows. The streak tile uses the seal as its number."
      usage={`
<StatGrid>
  <StatTile value={<Seal size="lg">{6}</Seal>} label={t('progress:currentStreak')} />
  <StatTile value="88" unit="%" label={t('progress:accuracy', { count: 214 })} />
  <StatTile value="—" label={t('progress:accuracyEmpty')} />
</StatGrid>`}
    >
      <div className={styles.stack}>
        <StatGrid>
          <StatTile value={<Seal size="lg">{6}</Seal>} label={L('Current streak, days', 'Chuỗi hiện tại (ngày)')} />
          <StatTile value="11" label={L('Best streak, days', 'Chuỗi dài nhất (ngày)')} />
          <StatTile value="88" unit="%" label={L('Review accuracy, 214 reviews', 'Độ chính xác khi ôn, 214 lượt')} />
          <StatTile value="21" label={L('Characters practised', 'Chữ đã tập viết')} />
        </StatGrid>
        <StatGrid>
          <StatTile value={<Seal size="lg" variant="empty">{0}</Seal>} label={L('Current streak, days', 'Chuỗi hiện tại (ngày)')} />
          <StatTile value="—" label={L('Review accuracy: after your first reviews', 'Độ chính xác: sau lượt ôn đầu tiên')} />
        </StatGrid>
      </div>
    </Demo>
  );
}

function DialogDemos({ L }: { L: LFn }) {
  const [open, setOpen] = useState<'none' | 'confirm' | 'error'>('none');
  const close = () => setOpen('none');
  return (
    <Demo
      id="dialog"
      title="Dialog"
      notes="Native <dialog> (focus trapped, Esc closes). Bottom sheet on phones, centred on wide. Safe action last; it gets focus."
      usage={`
<Dialog open={confirming} onClose={cancel} title={t('settings:replaceTitle')}
  actions={<>
    <Button variant="danger" block onClick={replace}>{t('settings:replace')}</Button>
    <Button variant="secondary" block onClick={cancel}>{t('actions.cancel')}</Button>
  </>}>
  <p>{t('settings:replaceBody', { words: 46, streak: 6 })}</p>
</Dialog>`}
    >
      <div className={styles.row}>
        <Button variant="secondary" onClick={() => setOpen('confirm')} data-testid="gallery-open-dialog">
          {L('Open import confirm', 'Mở hộp xác nhận')}
        </Button>
        <Button variant="secondary" onClick={() => setOpen('error')}>
          {L('Open import error', 'Mở thông báo lỗi')}
        </Button>
      </div>
      <Dialog
        open={open === 'confirm'}
        onClose={close}
        title={L('Replace your progress?', 'Thay thế tiến độ của bạn?')}
        actions={
          <>
            <Button variant="danger" block onClick={close}>
              {L('Replace progress', 'Thay thế tiến độ')}
            </Button>
            <Button variant="secondary" block onClick={close}>
              {L('Cancel', 'Hủy')}
            </Button>
          </>
        }
      >
        <p>
          {L(
            'Restoring this file replaces everything on this device: 46 words learned, a 6-day streak, your settings. Save your current progress first if you might want it back.',
            'Khôi phục tệp này sẽ thay thế mọi thứ trên thiết bị này: 46 từ đã học, chuỗi 6 ngày và phần cài đặt. Hãy lưu tiến độ hiện tại trước nếu bạn có thể muốn lấy lại.',
          )}
        </p>
      </Dialog>
      <Dialog
        open={open === 'error'}
        onClose={close}
        title={L('This file can’t be restored.', 'Không thể khôi phục tệp này.')}
        actions={
          <Button variant="primary" block onClick={close}>
            OK
          </Button>
        }
      >
        <p>
          {L(
            'It isn’t an EChineseZ backup, or it’s damaged. Your progress hasn’t changed.',
            'Đây không phải tệp sao lưu EChineseZ, hoặc tệp đã bị hỏng. Tiến độ của bạn không thay đổi.',
          )}
        </p>
      </Dialog>
    </Demo>
  );
}

function ToastDemos({ L }: { L: LFn }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Demo
      id="toast"
      title="Toast"
      notes="Ink fill, bottom, above the nav; 4 s, or until dismissed when it has an action. Mount one per screen; it is always a live region."
      usage={`
<Toast message={toast} onDismiss={() => setToast(null)} />
<Toast message={t('lesson:saved')} aboveNav={false} … />   // in session flows`}
    >
      <Button variant="secondary" onClick={() => setMsg(L('Saved. Pick up from Today.', 'Đã lưu. Tiếp tục từ trang Hôm nay.'))}>
        {L('Show toast', 'Hiện thông báo')}
      </Button>
      <Toast message={msg} onDismiss={() => setMsg(null)} />
    </Demo>
  );
}

function SearchDemos({ L, glossLanguages }: { L: LFn; glossLanguages: GlossLanguage[] }) {
  const [q, setQ] = useState('học');
  const [filter, setFilter] = useState<'all' | 'not-started' | 'learning' | 'known'>('all');
  return (
    <Demo
      id="search"
      title="SearchField, FilterChips"
      notes="52 px field, clear button when it has a value, ink border + focus ring on focus. Chips wrap onto two lines rather than scrolling."
      usage={`
<SearchField value={q} onChange={setQ} label={t('words:searchLabel')}
             placeholder={t('words:placeholder')} describedBy={countId} />   // data-testid="words-search"
<FilterChips label={t('words:filterLabel')}>
  <FilterChip pressed={f === 'all'} onClick={() => setF('all')}>{t('words:all')}</FilterChip>
  <FilterChip pressed={…} glyph={<StatusSquare status="learning" decorative />} …>{t('ui.status.learning')}</FilterChip>
</FilterChips>`}
    >
      <div className={styles.stack}>
        <SearchField
          value={q}
          onChange={setQ}
          label={L('Search words', 'Tìm từ')}
          placeholder={L('Search hanzi, pinyin or meaning', 'Tìm chữ Hán, pinyin hoặc nghĩa')}
        />
        <FilterChips label={L('Filter by status', 'Lọc theo trạng thái')}>
          <FilterChip pressed={filter === 'all'} onClick={() => setFilter('all')}>
            {L('All', 'Tất cả')}
          </FilterChip>
          <FilterChip pressed={filter === 'not-started'} onClick={() => setFilter('not-started')} glyph={<StatusSquare status="not-started" decorative />}>
            {L('Not started', 'Chưa học')}
          </FilterChip>
          <FilterChip pressed={filter === 'learning'} onClick={() => setFilter('learning')} glyph={<StatusSquare status="learning" decorative />}>
            {L('Learning', 'Đang học')}
          </FilterChip>
          <FilterChip pressed={filter === 'known'} onClick={() => setFilter('known')} glyph={<StatusSquare status="known" decorative />}>
            {L('Well known', 'Đã thuộc')}
          </FilterChip>
        </FilterChips>
        <p className={styles.meta} aria-live="polite">
          {L(`4 words match “${q}”`, `4 từ khớp với “${q}”`)}
        </p>
        <RowList>
          {rows.map(({ word, status }) => (
            <WordRow key={word.hanzi} word={word} status={status} glossLanguages={glossLanguages} to="/dev/gallery" highlight={q} />
          ))}
        </RowList>
      </div>
    </Demo>
  );
}

function RowDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="row"
      title="ListRow, RowList, RowMeta"
      notes="≥ 64 px, hairlines between rows, no cards. Link (to), button (onClick) or static. `emphasis` = the recommended next row (3 px ink rule)."
      usage={`
<RowList>
  <ListRow to={to.lesson(id)} leadingWidth="status" chevron emphasis={isNext}
    leading={done ? <Seal size="sm">{firstChar}</Seal> : <StatusSquare status="learning" size="lg" />}
    title={lesson.title[ui]}>
    <Hanzi>{preview}</Hanzi>
    <RowMeta>{t('learn:next')}</RowMeta>
  </ListRow>
</RowList>`}
    >
      <RowList>
        <ListRow to="/dev/gallery" leadingWidth="status" chevron leading={<Seal size="sm">你</Seal>} title={L('Lesson 1: Greetings', 'Bài 1: Chào hỏi')}>
          <Hanzi>你好 再见 谢谢 不客气</Hanzi>
        </ListRow>
        <ListRow to="/dev/gallery" leadingWidth="status" chevron leading={<StatusSquare status="learning" size="lg" />} title={L('Tones', 'Thanh điệu')}>
          <RowMeta>{L('Started', 'Đang học')}</RowMeta>
        </ListRow>
        <ListRow
          to="/dev/gallery"
          leadingWidth="status"
          chevron
          emphasis
          leading={<StatusSquare status="not-started" size="lg" />}
          title={L('Lesson 4: Family', 'Bài 4: Gia đình')}
        >
          <Hanzi>家 爸爸 妈妈 儿子</Hanzi>
          <RowMeta>{L('Next', 'Tiếp theo')}</RowMeta>
        </ListRow>
        <ListRow to="/dev/gallery" chevron title={L('Credits and licences', 'Nguồn dữ liệu và giấy phép')} />
      </RowList>
    </Demo>
  );
}

function ControlDemos({ L }: { L: LFn }) {
  const [gloss, setGloss] = useState<'en' | 'vi' | 'both'>('both');
  const [ui, setUi] = useState<'en' | 'vi'>('en');
  const [perDay, setPerDay] = useState(10);
  const [perSession, setPerSession] = useState(30);
  const [pinyin, setPinyin] = useState(true);
  const [speed, setSpeed] = useState<'0.5' | '0.75' | '1' | '1.25'>('1');
  const [slider, setSlider] = useState(1);
  return (
    <Demo
      id="controls"
      title="SettingGroup, SettingRow, SegmentedControl, Stepper, Toggle, Slider"
      notes="Segmented: labels stack above. Stepper and switch sit on the right, label and help wrap. Language names are written in their own language. Slider is not used by the approved screens."
      usage={`
<SettingGroup title={t('settings:language')}>
  <SettingRow label={t('settings:showMeanings')}>
    {({ labelId }) => <SegmentedControl labelledBy={labelId} data-testid="settings-gloss-language"
       value={v} onChange={set} options={[{ value: 'en', label: t('settings:english') }, …]} />}
  </SettingRow>
  <SettingRow layout="inline" label={t('settings:perDay')} help={t('settings:perDayHelp')}>
    {({ labelId }) => <Stepper labelledBy={labelId} value={n} min={1} max={50} onChange={setN} />}
  </SettingRow>
  <SettingRow layout="inline" label={t('settings:showPinyin')} help={…}>
    {({ labelId, helpId }) => <Toggle labelledBy={labelId} describedBy={helpId} checked={on} onChange={setOn} />}
  </SettingRow>
</SettingGroup>`}
    >
      <SettingGroup title={L('Language', 'Ngôn ngữ')}>
        <SettingRow label={L('Show meanings in', 'Hiển thị nghĩa bằng')}>
          {({ labelId }) => (
            <SegmentedControl
              labelledBy={labelId}
              data-testid="settings-gloss-language"
              value={gloss}
              onChange={setGloss}
              options={[
                { value: 'en', label: L('English', 'Tiếng Anh') },
                { value: 'vi', label: L('Vietnamese', 'Tiếng Việt') },
                { value: 'both', label: L('Both', 'Cả hai') },
              ]}
            />
          )}
        </SettingRow>
        <SettingRow label={L('App language', 'Ngôn ngữ ứng dụng')}>
          {({ labelId }) => (
            <SegmentedControl
              labelledBy={labelId}
              data-testid="settings-ui-language"
              value={ui}
              onChange={setUi}
              options={[
                { value: 'en', label: 'English', lang: 'en' },
                { value: 'vi', label: 'Tiếng Việt', lang: 'vi' },
              ]}
            />
          )}
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={L('Study', 'Học tập')}>
        <SettingRow layout="inline" label={L('New words per day', 'Số từ mới mỗi ngày')} help={L('You can always choose to learn more.', 'Bạn vẫn có thể chọn học thêm.')}>
          {({ labelId }) => <Stepper labelledBy={labelId} value={perDay} min={1} max={50} onChange={setPerDay} />}
        </SettingRow>
        <SettingRow layout="inline" label={L('Reviews per session', 'Số thẻ mỗi lượt ôn')}>
          {({ labelId }) => <Stepper labelledBy={labelId} value={perSession} min={10} max={100} step={10} onChange={setPerSession} />}
        </SettingRow>
        <SettingRow layout="inline" label={L('Show pinyin', 'Hiện pinyin')} help={L('When off, tap to reveal it.', 'Khi tắt, chạm để hiện.')}>
          {({ labelId, helpId }) => <Toggle labelledBy={labelId} describedBy={helpId} checked={pinyin} onChange={setPinyin} />}
        </SettingRow>
        <SettingRow label={L('Audio speed', 'Tốc độ âm thanh')}>
          {({ labelId }) => (
            <SegmentedControl
              labelledBy={labelId}
              value={speed}
              onChange={setSpeed}
              options={[
                { value: '0.5', label: '0.5×' },
                { value: '0.75', label: '0.75×' },
                { value: '1', label: '1×' },
                { value: '1.25', label: '1.25×' },
              ]}
            />
          )}
        </SettingRow>
        <SettingRow label={L('Slider (spare)', 'Thanh trượt (dự phòng)')}>
          {({ labelId }) => <Slider labelledBy={labelId} value={slider} min={0.5} max={1.25} step={0.25} onChange={setSlider} valueText={`${slider}×`} />}
        </SettingRow>
      </SettingGroup>
    </Demo>
  );
}

function EmptyDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="empty"
      title="EmptyState"
      notes="Always says what happens next and offers one action."
      usage={`
<EmptyState glyph="无" headingLevel={1} title={t('notFound.title')}
  action={<ButtonLink to={to.today()} variant="primary" block>{t('notFound.backToToday')}</ButtonLink>} />
<EmptyState align="start" title={t('words:noMatchTitle', { q })}>{t('words:noMatchHint')}</EmptyState>`}
    >
      <div className={styles.stack}>
        <EmptyState
          glyph="无"
          title={L('This page doesn’t exist', 'Trang này không tồn tại')}
          action={
            <ButtonLink to="/dev/gallery" variant="primary" block>
              {L('Go to Today', 'Về trang Hôm nay')}
            </ButtonLink>
          }
        />
        <Divider />
        <EmptyState align="start" title={L('No words match “xyz”.', 'Không có từ nào khớp với “xyz”.')}>
          {L(
            'Try pinyin without tones, like xuexi, or a meaning in English or Vietnamese.',
            'Hãy thử pinyin không dấu, như xuexi, hoặc nghĩa bằng tiếng Anh hay tiếng Việt.',
          )}
        </EmptyState>
        <EmptyState align="start" title={L('No well-known words yet.', 'Chưa có từ nào đã thuộc.')}>
          {L(
            'A word becomes well known after about three weeks of good reviews.',
            'Một từ được tính là đã thuộc sau khoảng ba tuần ôn tốt.',
          )}
        </EmptyState>
      </div>
    </Demo>
  );
}

function BadgeDemos({ L }: { L: LFn }) {
  return (
    <Demo id="badge" title="Badge (state chip)" notes="Word detail only, next to the text. The text carries the meaning." usage={`<Badge tone="due">{t('words:dueToday')}</Badge>   // due | new | learning | known | neutral`}>
      <div className={styles.row}>
        <Badge tone="due">{L('Due today', 'Đến hạn hôm nay')}</Badge>
        <Badge tone="new">{L('New', 'Mới')}</Badge>
        <Badge tone="learning">{L('Next: 4 Jan', 'Tiếp theo: 4 thg 1')}</Badge>
        <Badge tone="known">{L('Next: 2 Mar', 'Tiếp theo: 2 thg 3')}</Badge>
        <Badge>{L('Not started — unlocks after Recognition', 'Chưa bắt đầu — mở sau phần Nhận biết')}</Badge>
      </div>
    </Demo>
  );
}

function StatusDemos() {
  return (
    <Demo
      id="status"
      title="StatusSquare"
      notes="Fill amount only: □ not started, ◩ learning, ■ well known. role=img with the status name unless decorative."
      usage={`<StatusSquare status="learning" />   // size: sm 14 | md 16 | lg 22; decorative when the text is beside it`}
    >
      <div className={styles.row}>
        <StatusSquare status="not-started" />
        <StatusSquare status="learning" />
        <StatusSquare status="known" />
        <StatusSquare status="not-started" size="lg" />
        <StatusSquare status="learning" size="lg" />
        <StatusSquare status="known" size="lg" />
      </div>
    </Demo>
  );
}

/* ------------------------------------------------------------------ learning */

function CellDemos() {
  return (
    <Demo
      id="cell"
      title="TianzigeCell"
      notes="Hero sizes draw strokes as SVG (brush Kai on every device). While /hanzi/<char>.json loads, or when it is missing, the character is set in the system Kai stack in the same box (no layout shift). Mini cells use the system font."
      usage={`
<TianzigeCell char="谢" size="1" />                 // fetches /hanzi/谢.json
<TianzigeCell char="谢" size="2" strokeSrc={null} />  // Character.strokeData === null → Kai text
<TianzigeCell char="学" size="mini" />               // 36 px previews; "link" = 48 px`}
    >
      <div className={styles.row}>
        <State label="1 char · strokes">
          <TianzigeCell char="谢" size="1" strokes={strokes['谢']} />
        </State>
        <State label="fetched from /hanzi">
          <TianzigeCell char="好" size="quiz" />
        </State>
        <State label="missing → Kai text">
          <TianzigeCell char="谢" size="quiz" strokeSrc={null} />
        </State>
        <State label="quiz 96">
          <TianzigeCell char="学" size="quiz" strokes={strokes['学']} />
        </State>
        <State label="4-char size 76">
          <TianzigeCell char="再" size="4" strokes={strokes['再']} />
        </State>
        <State label="mini 36 / link 48">
          <span className={styles.row}>
            <TianzigeCell char="学" size="mini" />
            <TianzigeCell char="谢" size="link" />
          </span>
        </State>
      </div>
    </Demo>
  );
}

function WordCellsDemos() {
  return (
    <Demo
      id="cells"
      title="WordCells (practice squares + per-character pinyin)"
      notes="Pinyin is centred under the character(s) each syllable covers (Word.syllables): 谢谢 xiè | xie; erhua 哪儿 → one nǎr under both cells. Hidden pinyin is replaced by a “Show pinyin” button of the same height."
      usage={`
<WordCells hanzi={word.hanzi} syllables={word.syllables} pinyinText={word.pinyin} />
<WordCells … size="quiz" />                        // 96 px quiz prompt (21 px pinyin)
<WordCells … pinyin={showPinyin ? 'show' : 'hide'} /> // review / word detail
<WordCells hanzi={word.hanzi} pinyin="none" />      // prompt before reveal`}
    >
      <div className={styles.stack}>
        <State label="first run 120 px: 你好">
          <WordCells hanzi={nihao.hanzi} syllables={nihao.syllables} pinyinText={nihao.pinyin} size="first" strokes={strokes} />
        </State>
        <State label="2 chars 136 px: 谢谢 (neutral tone)">
          <WordCells hanzi={xiexie.hanzi} syllables={xiexie.syllables} strokes={strokes} />
        </State>
        <State label="erhua: 哪儿 nǎr">
          <WordCells hanzi={nar.hanzi} syllables={nar.syllables} strokes={strokes} />
        </State>
        <State label="3 chars 100 px: 不客气 bú kèqi">
          <WordCells hanzi={bukeqi.hanzi} syllables={bukeqi.syllables} pinyinText={bukeqi.pinyin} strokes={strokes} />
        </State>
        <State label="quiz 96: 再见">
          <WordCells hanzi={zaijian.hanzi} syllables={zaijian.syllables} size="quiz" strokes={strokes} />
        </State>
        <State label="pinyin hidden (tap to reveal): 学习">
          <WordCells hanzi={xuexi.hanzi} syllables={xuexi.syllables} pinyin="hide" strokes={strokes} />
        </State>
        <State label="1 char 168 px, capped at 42vw">
          <WordCells hanzi="学" syllables={[{ text: 'xué', tone: 2, chars: '学' }]} strokes={strokes} />
        </State>
      </div>
    </Demo>
  );
}

function HanziDemos() {
  return (
    <Demo
      id="hanzi"
      title="Hanzi"
      notes='System CJK stack with lang="zh-Hans" on the hanzi element only.'
      usage={`<Hanzi size="row">学习</Hanzi>   // inline 1.15em | sentence 21 | row 30 | option 40 | display 48 Kai`}
    >
      <div className={styles.row}>
        <span>
          Inline <Hanzi>谢谢</Hanzi> text
        </span>
        <Hanzi size="sentence">我在学习汉语。</Hanzi>
        <Hanzi size="row">学习</Hanzi>
        <Hanzi size="option">再见</Hanzi>
        <Hanzi size="display">谢</Hanzi>
      </div>
    </Demo>
  );
}

function PinyinDemos() {
  return (
    <Demo
      id="pinyin"
      title="PinyinText"
      notes="Word pinyin is tone-coloured per syllable, with tone numbers in the accessible text. Sentence pinyin is plain ink-2. Tone-recall options are never coloured (use OptionPinyin)."
      usage={`
<PinyinText syllables={word.syllables} text={word.pinyin} size="md" />
<PinyinText text={example.pinyin} variant="sentence" />
<PinyinText syllables={…} hidden={!showPinyin} onReveal={…} />`}
    >
      <div className={styles.stack}>
        <PinyinText syllables={bukeqi.syllables} text={bukeqi.pinyin} size="2xl" />
        <PinyinText syllables={xiexie.syllables} text={xiexie.pinyin} size="md" />
        <PinyinText text="Wǒ zài xuéxí Hànyǔ." variant="sentence" />
        <PinyinText syllables={xuexi.syllables} hidden size="2xl" />
        <PinyinText syllables={zaijian.syllables} toneColors={false} size="xl" />
      </div>
    </Demo>
  );
}

function GlossDemos({ glossLanguages }: { glossLanguages: GlossLanguage[] }) {
  return (
    <Demo
      id="gloss"
      title="GlossBlock, MtMarker"
      notes="One line per language, English first, always stacked. en / vi tags only when both show. ≈ marks a machine-translated gloss: tap for the explanation (inside buttons/links it is a static image with a tooltip)."
      usage={`
<GlossBlock gloss={word.gloss} languages={settings.glossLanguages} />   // size card 21 (default)
<GlossBlock … size="list" | "option" | "row" | "example" highlight={query} />`}
    >
      <div className={styles.stack}>
        <State label="card, current setting">
          <GlossBlock gloss={xiexie.gloss} languages={glossLanguages} />
        </State>
        <State label="en only">
          <GlossBlock gloss={zaijian.gloss} languages={['en']} />
        </State>
        <State label="vi only (MT)">
          <GlossBlock gloss={zaijian.gloss} languages={['vi']} />
        </State>
        <State label="longest Vietnamese gloss (了), list size">
          <GlossBlock gloss={le.gloss} languages={glossLanguages} size="list" />
        </State>
        <State label="highlight “hoc”">
          <GlossBlock gloss={xuexi.gloss} languages={glossLanguages} size="row" highlight="hoc" />
        </State>
      </div>
    </Demo>
  );
}

function AudioDemos() {
  const [s, setS] = useState<AudioStatus>('idle');
  return (
    <Demo
      id="audio"
      title="AudioButton"
      notes='Accessible name "Play 谢谢"; aria-pressed while playing. Unavailable stays focusable and explains how to fix it on tap.'
      usage={`
const { status, play } = useAudio(word);     // your hook
<AudioButton status={status} onPlay={play} text={word.hanzi} />          // 56 px, data-testid="audio-play"
<AudioButton size="sm" … label={t('ui.audio.playExample')} />           // 44 visual / 48 hit
<AudioButton size="lg" … />                                             // 88 px listening prompt`}
    >
      <div className={styles.row}>
        <State label="idle (tap: plays)">
          <AudioButton status={s} onPlay={() => setS(s === 'playing' ? 'idle' : 'playing')} text="谢谢" />
        </State>
        <State label="playing">
          <AudioButton status="playing" onPlay={() => {}} text="谢谢" />
        </State>
        <State label="small / large">
          <span className={styles.row}>
            <AudioButton size="sm" status="idle" onPlay={() => {}} text="学习" />
            <AudioButton size="lg" status="idle" onPlay={() => {}} text="再见" />
          </span>
        </State>
        <State label="unavailable (tap)">
          <AudioButton status="unavailable" onPlay={() => {}} text="谢谢" />
        </State>
      </div>
    </Demo>
  );
}

function WordCardDemos({ L, glossLanguages }: { L: LFn; glossLanguages: GlossLanguage[] }) {
  const [audio, setAudio] = useState<AudioStatus>('idle');
  return (
    <Demo
      id="wordcard"
      title="WordCard"
      notes="Cells, pinyin, audio, glosses, example, character links, optional note. Missing example → section absent. Missing stroke data → Kai text and “Stroke order not available”."
      usage={`
<WordCard
  word={word}                                  // a content Word
  glossLanguages={settings.glossLanguages}
  showPinyin                                   // lesson: always; review / detail: settings.showPinyin
  audioStatus={audio.status} onPlayAudio={audio.play}
  exampleAudioStatus={ex.status} onPlayExample={ex.play}
  characterLinks={uniqueChars.map((c) => ({ char: c, strokeCount: chars[c].strokeCount, to: to.character(c) }))}
  note={lesson.note?.[ui]}
/>`}
    >
      <div className={styles.cards}>
        <WordCard
          word={xiexie}
          glossLanguages={glossLanguages}
          strokes={strokes}
          audioStatus={audio}
          onPlayAudio={() => setAudio(audio === 'playing' ? 'idle' : 'playing')}
          exampleAudioStatus="idle"
          onPlayExample={() => {}}
          characterLinks={[{ char: '谢', strokeCount: 12, to: '/character/谢' }]}
          note={
            <>
              {L('Say ', 'Nói ')}
              <Hanzi>谢谢</Hanzi>
              {L(
                ' to friends and strangers alike; between close family it can sound formal.',
                ' với bạn bè và cả người lạ; giữa người thân trong gia đình, câu này có thể nghe hơi khách sáo.',
              )}
            </>
          }
        />
        <WordCard
          word={{ ...xuexi, examples: [] }}
          glossLanguages={glossLanguages}
          showPinyin={false}
          strokeSrc={(c) => (c === '习' ? null : undefined)}
          strokes={{ 学: strokes['学']!, 习: null }}
          audioStatus="unavailable"
          onPlayAudio={() => {}}
          characterLinks={[
            { char: '学', strokeCount: 8, to: '/character/学' },
            { char: '习', strokeCount: null, to: '/character/习' },
          ]}
        />
      </div>
    </Demo>
  );
}

function WordRowDemos({ glossLanguages }: { glossLanguages: GlossLanguage[] }) {
  return (
    <Demo
      id="wordrow"
      title="WordRow"
      notes="Hanzi 30 | tone-coloured pinyin above glosses | status square (or chevron in navigation lists). data-testid=words-row."
      usage={`
<RowList>{results.map((w) =>
  <WordRow key={w.id} word={w} status={statusOf(w)} glossLanguages={langs}
           showPinyin={settings.showPinyin} to={to.word(w.id)} highlight={query} />)}
</RowList>`}
    >
      <RowList>
        <WordRow word={xiexie} glossLanguages={glossLanguages} to="/dev/gallery" chevron />
        <WordRow word={nar} glossLanguages={glossLanguages} to="/dev/gallery" status="learning" />
        <WordRow word={le} glossLanguages={glossLanguages} to="/dev/gallery" status="not-started" />
        <WordRow word={bukeqi} glossLanguages={glossLanguages} to="/dev/gallery" status="known" showPinyin={false} />
      </RowList>
    </Demo>
  );
}

function QuizDemos({ L, glossLanguages }: { L: LFn; glossLanguages: GlossLanguage[] }) {
  const options = [nihao, xiexie, zaijian, bukeqi];
  const [picked, setPicked] = useState<number | null>(null);
  const correct = 2;
  const stateOf = (i: number): QuizOptionState =>
    picked == null ? 'default' : i === correct ? 'correct' : i === picked ? 'wrong' : 'rest';
  return (
    <Demo
      id="quiz"
      title="QuizOption, QuizOptions"
      notes="Answer on tap (no Check button). Correct / wrong surfaces turn pinyin to the state colour. Tone-recall options (OptionPinyin) are never tone-coloured. Keys 1–4 via onKeyPick."
      usage={`
<QuizOptions onKeyPick={answered ? undefined : pick}>
  {q.options.map((o, i) => (
    <QuizOption key={o.id} keyNumber={i + 1} state={stateOf(i)} onSelect={() => pick(i)}
                describedBy={i === picked ? feedbackId : undefined}>   // data-testid="quiz-option"
      <OptionGloss gloss={o.gloss} languages={langs} />    // meaning
      <OptionHanzi hanzi={o.hanzi} syllables={o.syllables} />   // listening / character
      <OptionPinyin text={o.pinyin} />                       // tone recall: never coloured
    </QuizOption>))}
</QuizOptions>
<QuizOptions layout="grid">… <QuizOption testId="drill-option"><OptionTone tone={2} pinyin="má" /></QuizOption></QuizOptions>`}
    >
      <div className={styles.stack}>
        <h3 className={styles.prompt}>{L('What does this mean?', 'Từ này nghĩa là gì?')}</h3>
        <WordCells hanzi={zaijian.hanzi} syllables={zaijian.syllables} size="quiz" strokes={strokes} />
        <QuizOptions onKeyPick={picked == null ? (i) => setPicked(i) : undefined}>
          {options.map((w, i) => (
            <QuizOption key={w.hanzi} keyNumber={i + 1} state={stateOf(i)} onSelect={() => setPicked(i)}>
              <OptionGloss gloss={w.gloss} languages={glossLanguages} />
            </QuizOption>
          ))}
        </QuizOptions>
        <Button variant="quiet" onClick={() => setPicked(null)}>
          Reset demo
        </Button>
        <State label="static states: default · selected · correct · wrong · rest">
          <QuizOptions>
            <QuizOption state="default" onSelect={() => {}} keyNumber={1}>
              <OptionHanzi hanzi="谢谢" syllables={xiexie.syllables} />
            </QuizOption>
            <QuizOption state="selected" onSelect={() => {}} keyNumber={2}>
              <OptionHanzi hanzi="再见" syllables={zaijian.syllables} />
            </QuizOption>
            <QuizOption state="correct" onSelect={() => {}} keyNumber={3}>
              <OptionHanzi hanzi="你好" syllables={nihao.syllables} />
            </QuizOption>
            <QuizOption state="wrong" onSelect={() => {}} keyNumber={4}>
              <OptionGloss gloss={le.gloss} languages={glossLanguages} />
            </QuizOption>
            <QuizOption state="rest" onSelect={() => {}}>
              <OptionGloss gloss={xuexi.gloss} languages={glossLanguages} />
            </QuizOption>
          </QuizOptions>
        </State>
        <State label="tone recall (not coloured)">
          <QuizOptions>
            {['xuéxí', 'xuěxì', 'xuēxī', 'xuèxǐ'].map((p, i) => (
              <QuizOption key={p} keyNumber={i + 1} onSelect={() => {}}>
                <OptionPinyin text={p} />
              </QuizOption>
            ))}
          </QuizOptions>
        </State>
        <State label="tone drill 2 × 2">
          <QuizOptions layout="grid">
            {([1, 2, 3, 4] as Tone[]).map((tone) => (
              <QuizOption key={tone} keyNumber={tone} testId="drill-option" state={tone === 3 ? 'correct' : 'default'} onSelect={() => {}}>
                <OptionTone tone={tone} pinyin={['mā', 'má', 'mǎ', 'mà'][tone - 1]!} />
              </QuizOption>
            ))}
          </QuizOptions>
        </State>
        <State label="syllable drill 2 × 2">
          <QuizOptions layout="grid">
            {['zhī', 'chī', 'shī', 'zī'].map((p, i) => (
              <QuizOption key={p} keyNumber={i + 1} testId="drill-option" onSelect={() => {}}>
                <OptionPinyin text={p} />
              </QuizOption>
            ))}
          </QuizOptions>
        </State>
      </div>
    </Demo>
  );
}

function FeedbackDemos({ L, glossLanguages }: { L: LFn; glossLanguages: GlossLanguage[] }) {
  return (
    <Demo
      id="feedback"
      title="AnswerFeedback, AnswerLine"
      notes="role=status, 3 px top border in the state colour, Continue = Enter. Put it in SessionFrame's `feedback` slot: bottom sheet on phones, inline on wide."
      usage={`
<SessionFrame … feedback={answered && (
  <AnswerFeedback id={feedbackId} result={ok ? 'correct' : 'wrong'} onContinue={next}
    compact={ok && !reducedMotion}                 // auto-advance after 900 ms
    note={!ok && t('lesson:again')}>
    <AnswerLine hanzi={w.hanzi} syllables={w.syllables} gloss={w.gloss} languages={langs} means={t('lesson:means')} />
  </AnswerFeedback>)} />`}
    >
      <div className={styles.stack}>
        <AnswerFeedback
          result="wrong"
          onContinue={() => {}}
          enterKey={false}
          note={L('You’ll get this one again before the lesson ends.', 'Câu này sẽ được hỏi lại trước khi hết bài.')}
        >
          <AnswerLine hanzi={zaijian.hanzi} syllables={zaijian.syllables} gloss={zaijian.gloss} languages={glossLanguages} means={L('means', 'nghĩa là')} />
        </AnswerFeedback>
        <AnswerFeedback result="correct" onContinue={() => {}} enterKey={false}>
          <AnswerLine hanzi={xiexie.hanzi} syllables={xiexie.syllables} gloss={xiexie.gloss} languages={glossLanguages} means={L('means', 'nghĩa là')} />
        </AnswerFeedback>
        <AnswerFeedback result="correct" compact testId="quiz-feedback-compact" />
      </div>
    </Demo>
  );
}

function ReviewDemos({ glossLanguages }: { glossLanguages: GlossLanguage[] }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <Demo
      id="review"
      title="ReviewCard, RevealLine, RevealButton"
      notes="Direction line, prompt, dashed divider and reveal zone (aria-live). Footer: RevealButton (Space) → GradeButtons."
      usage={`
<SessionFrame … footer={revealed
    ? <GradeButtons intervals={preview} onGrade={grade} />
    : <RevealButton onReveal={() => setRevealed(true)} />}>
  <ReviewCard direction="recognition" revealed={revealed}
    prompt={<WordCells hanzi={w.hanzi} pinyin="none" />}
    answer={<>
      <RevealLine><PinyinText syllables={w.syllables} text={w.pinyin} />
        <AudioButton size="sm" status={…} onPlay={…} text={w.hanzi} /></RevealLine>
      <GlossBlock gloss={w.gloss} languages={langs} />
      {ex && <ExampleBlock example={ex} target={w.hanzi} glossLanguages={langs} label={false} size="compact" />}
    </>} />
</SessionFrame>`}
    >
      <div className={styles.cards}>
        <div className={styles.stack}>
          <ReviewCard
            direction="recognition"
            revealed={revealed}
            prompt={<WordCells hanzi={xuexi.hanzi} pinyin="none" strokes={strokes} />}
            answer={
              <>
                <RevealLine>
                  <PinyinText syllables={xuexi.syllables} text={xuexi.pinyin} />
                  <AudioButton size="sm" status="idle" onPlay={() => {}} text={xuexi.hanzi} />
                </RevealLine>
                <GlossBlock gloss={xuexi.gloss} languages={glossLanguages} />
                <ExampleBlock example={xuexi.examples![0]!} target={xuexi.hanzi} glossLanguages={glossLanguages} label={false} size="compact" />
              </>
            }
          />
          {revealed ? (
            <GradeButtons intervals={['10 min', '2 days', '4 days', '9 days']} onGrade={() => setRevealed(false)} keyboard={false} />
          ) : (
            <RevealButton onReveal={() => setRevealed(true)} keyboard={false} />
          )}
        </div>
        <ReviewCard
          direction="listening"
          revealed={false}
          prompt={<AudioButton size="lg" status="idle" onPlay={() => {}} text="再见" />}
          answer={null}
        />
        <ReviewCard
          direction="production"
          revealed
          prompt={<GlossBlock gloss={zaijian.gloss} languages={glossLanguages} align="center" />}
          answer={<WordCells hanzi={zaijian.hanzi} syllables={zaijian.syllables} strokes={strokes} />}
        />
      </div>
    </Demo>
  );
}

function GradeDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="grades"
      title="GradeButtons"
      notes="Four equal 64 px buttons in one row (≈ 76 px each at 360). Again = wrong colour; Good = ink fill (Enter). Keys 1–4; badges on fine pointers. data-testid=review-grade-1…4."
      usage={`<GradeButtons intervals={[fmt(p[1]), fmt(p[2]), fmt(p[3]), fmt(p[4])]} onGrade={(g) => grade(card, g)} />`}
    >
      <GradeButtons intervals={L('<1 min|10 min|2 days|3 wk', '<1 phút|10 phút|2 ngày|3 tuần').split('|') as [string, string, string, string]} onGrade={() => {}} keyboard={false} />
    </Demo>
  );
}

function ToneDemos({ L }: { L: LFn }) {
  const [playing, setPlaying] = useState<Tone | null>(3);
  const tones: { tone: Tone; py: string; en: string; vi: string; ex: string; exEn: string; exVi: string }[] = [
    { tone: 1, py: 'mā', en: 'High and level, held steady', vi: 'Cao và đều, giữ ngang', ex: '妈', exEn: 'mum', exVi: 'mẹ' },
    { tone: 2, py: 'má', en: 'Rises from middle to high, like asking “what?”', vi: 'Đi lên từ giữa đến cao, như khi hỏi “hả?”', ex: '麻', exEn: 'numb', exVi: 'tê' },
    { tone: 3, py: 'mǎ', en: 'Dips low, then rises', vi: 'Xuống thấp rồi lên', ex: '马', exEn: 'horse', exVi: 'ngựa' },
    { tone: 4, py: 'mà', en: 'Falls sharply from high to low', vi: 'Rơi mạnh từ cao xuống thấp', ex: '骂', exEn: 'to scold', exVi: 'mắng' },
    { tone: 5, py: 'ma', en: 'Light and short; no mark', vi: 'Nhẹ và ngắn, không có dấu', ex: '吗', exEn: 'question word', exVi: 'trợ từ nghi vấn' },
  ];
  return (
    <Demo
      id="tone"
      title="ToneShape, ToneRow, ToneList"
      notes="Pitch shape on sunk with five dashed levels: colour is never the only signal."
      usage={`
<ToneShape tone={3} size={56} />      // 40 in drill options; labelled when it stands alone
<ToneList>
  <ToneRow tone={1} pinyin="mā" description={…} example={…} playing={p === 1} onPlay={() => play(1)}
           label={t('foundation:toneRowLabel', …)} />
</ToneList>`}
    >
      <div className={styles.stack}>
        <div className={styles.row}>
          {([1, 2, 3, 4, 5] as Tone[]).map((tone) => (
            <ToneShape key={tone} tone={tone} labelled />
          ))}
          {([1, 2, 3, 4, 5] as Tone[]).map((tone) => (
            <ToneShape key={`s${tone}`} tone={tone} size={40} />
          ))}
        </div>
        <ToneList>
          {tones.map((x) => (
            <ToneRow
              key={x.tone}
              tone={x.tone}
              pinyin={x.py}
              description={L(x.en, x.vi)}
              playing={playing === x.tone}
              onPlay={() => setPlaying(playing === x.tone ? null : x.tone)}
              example={
                <>
                  <Hanzi>{x.ex}</Hanzi> {L(x.exEn, x.exVi)}
                </>
              }
            />
          ))}
        </ToneList>
      </div>
    </Demo>
  );
}

function SealDemos() {
  const [stampKey, setStampKey] = useState(0);
  return (
    <Demo
      id="seal"
      title="Seal, StreakBadge"
      notes="Cinnabar chop rotated −3°. Filled = earned, outline = pending today, dashed = zero (no rotation; also the broken-streak state, which never scolds). The stamp motion plays once on the lesson summary."
      usage={`
<StreakBadge count={streak.current} state={studiedToday ? 'active' : streak.current ? 'pending' : 'zero'} />  // data-testid="today-streak"
<Seal size="xl" stamp>{lesson.firstChar}</Seal>      // lesson summary
<Seal size="sm">你</Seal>                            // completed lesson on the Learn path`}
    >
      <div className={styles.stack}>
        <StreakBadge count={6} state="active" testId="gallery-streak-active" />
        <StreakBadge count={6} state="pending" testId="gallery-streak-pending" />
        <StreakBadge count={0} state="zero" testId="gallery-streak-zero" />
        <StreakBadge count={0} state="broken" testId="gallery-streak-broken" />
        <div className={styles.row}>
          <Seal size="sm">声</Seal>
          <Seal>6</Seal>
          <Seal variant="pending">6</Seal>
          <Seal variant="empty">0</Seal>
          <Seal size="lg">11</Seal>
          <Seal size="xl" key={stampKey} stamp label="Lesson 1 complete">
            你
          </Seal>
          <Seal size="xl">一</Seal>
          <Button variant="quiet" onClick={() => setStampKey((k) => k + 1)}>
            Replay stamp
          </Button>
        </div>
      </div>
    </Demo>
  );
}

function SoundDemos({ L }: { L: LFn }) {
  const [playing, setPlaying] = useState<string | null>('p');
  const [heard, setHeard] = useState<Set<string>>(new Set(['b', 'm']));
  const tile = (label: string, example: string, unavailable = false) => (
    <SoundTile
      key={label}
      label={label}
      example={example}
      status={unavailable ? 'unavailable' : playing === label ? 'playing' : 'idle'}
      heard={heard.has(label)}
      onPlay={() => {
        setPlaying(label);
        setHeard((h) => new Set(h).add(label));
      }}
    />
  );
  return (
    <Demo
      id="sound"
      title="SoundGrid, SoundGroup, SoundTile, SoundHint"
      notes="4 across at 360, 6 on wide. Playing = ink fill + bars; heard = dot; unavailable = dashed."
      usage={`
<SoundGrid>
  <SoundGroup title={t('foundation:lips')}>
    {sounds.map((s) => <SoundTile key={s.id} label={s.label} example={s.pinyin}
       status={status(s)} heard={heard.has(s.id)} onPlay={() => play(s)} />)}
  </SoundGroup>
</SoundGrid>
<SoundHint>{hint && <GlossBlock gloss={hint} languages={langs} size="list" />}</SoundHint>`}
    >
      <SoundGrid>
        <SoundGroup title={L('Lips: b p m f', 'Môi: b p m f')}>
          {tile('b', 'bō')}
          {tile('p', 'pō')}
          {tile('m', 'mō')}
          {tile('f', 'fó')}
        </SoundGroup>
        <SoundGroup title={L('Tongue curled back: zh ch sh r', 'Lưỡi cong: zh ch sh r')}>
          {tile('zh', 'zhī')}
          {tile('ch', 'chī')}
          {tile('sh', 'shī')}
          {tile('r', 'rì', true)}
        </SoundGroup>
      </SoundGrid>
      <SoundHint>
        {playing === 'p'
          ? L('p is b with a puff of air: hold a tissue in front of your lips and it should move.', 'p giống b nhưng bật hơi: đặt tờ giấy trước môi, giấy sẽ rung.')
          : L(`Sound: ${playing ?? ''}`, `Âm: ${playing ?? ''}`)}
      </SoundHint>
    </Demo>
  );
}

function SheetDemos({ L }: { L: LFn }) {
  return (
    <Demo
      id="sheet"
      title="ProgressSheet, ProgressLegend, DailyMeter, MiniWordStrip"
      notes="150 cells: 15 columns on phones, 30 on wide. MiniWordStrip shows as many whole words as fit on one line plus “+N more”."
      usage={`
<ProgressSheet statuses={hskWords.map(statusOf)} />  <ProgressLegend />
<DailyMeter count={6} total={10} label={t('today:newToday', { count: 6, total: 10 })} />
<MiniWordStrip words={due.slice(0, 8).map((c) => c.hanzi)} total={dueCount} />`}
    >
      <div className={styles.stack}>
        <Card elevation="flat">
          <p className={styles.pct}>
            31% <span className={styles.pctSub}>{L('of HSK 1', 'HSK 1')}</span>
          </p>
          <p className={styles.meta}>{L('46 of 150 words learned, 20 of them well known', 'Đã học 46/150 từ, trong đó 20 từ đã thuộc')}</p>
          <div className={styles.sheetGap}>
            <ProgressSheet statuses={sheet} />
          </div>
          <ProgressLegend />
        </Card>
        <DailyMeter count={6} total={10} label={L('New words today: 6 of 10', 'Từ mới hôm nay: 6/10')} />
        <MiniWordStrip words={['学习', '谢谢', '再见', '你好', '不客气', '哪儿', '学生']} total={18} />
        <MiniWordStrip words={['家', '爸爸', '妈妈', '儿子']} total={6} moreLabel={(n) => `+${n}`} />
      </div>
    </Demo>
  );
}

function WriterDemos({ L }: { L: LFn }) {
  const xieStrokes = strokes['谢']!.strokes;
  return (
    <Demo
      id="writer"
      title="CharacterHeader, WriterFrame, WriterStatus, WriterTools, ComponentChip"
      notes="米字格 square up to 20 rem, touch-action none. Mount Hanzi Writer into targetRef with hanziWriterOptions(size). The preview below is static."
      usage={`
const ref = useRef<HTMLDivElement>(null);
useEffect(() => { const w = HanziWriter.create(ref.current!, char, { ...hanziWriterOptions(size), charDataLoader }); … }, [char, scheme]);
<CharacterHeader char="谢" syllables={[{ text: 'xiè', tone: 4, chars: '谢' }]} meta={t('ui.word.strokes', { count: 12 })} />
<WriterFrame targetRef={ref} label={t('character:area', { char })} />      // data-testid="writer-target"
<WriterStatus detail={t('character:mistakes', { count })}>{t('character:stroke', …)}</WriterStatus>
<WriterTools><Button size="sm" icon="play">…</Button>…</WriterTools>`}
    >
      <div className={styles.stack}>
        <CharacterHeader char="谢" syllables={[{ text: 'xiè', tone: 4, chars: '谢' }]} meta={L('12 strokes', '12 nét')} />
        <WriterFrame label={L('Writing area for 谢', 'Khu vực tập viết chữ 谢')}>
          <svg viewBox="0 0 1024 1024" aria-hidden="true">
            <g transform="translate(0 900) scale(1 -1)">
              {xieStrokes.map((d, i) => (
                <path key={i} d={d} fill={i < 7 ? 'var(--hw-stroke)' : i === 7 ? 'var(--hw-highlight)' : 'var(--hw-outline)'} />
              ))}
            </g>
          </svg>
        </WriterFrame>
        <WriterStatus detail={L('3 mistakes so far', 'Đã sai 3 lần')}>{L('Stroke 8 of 12: follow the highlighted stroke', 'Nét 8/12: viết theo nét được tô sáng')}</WriterStatus>
        <WriterTools>
          <Button size="sm" icon="play">
            {L('Watch', 'Xem')}
          </Button>
          <Button size="sm" icon="pen" pressed>
            {L('Write', 'Viết')}
          </Button>
          <Button size="sm" icon="replay">
            {L('Restart', 'Làm lại')}
          </Button>
        </WriterTools>
        <SectionLabel>{L('Built from', 'Cấu tạo')}</SectionLabel>
        <ComponentChips>
          <ComponentChip hanzi="讠" radical>
            {L('speech (radical)', 'lời nói (bộ thủ)')}
          </ComponentChip>
          <ComponentChip hanzi="射">{L('shoot (sound hint)', 'bắn (gợi âm)')}</ComponentChip>
        </ComponentChips>
      </div>
    </Demo>
  );
}
