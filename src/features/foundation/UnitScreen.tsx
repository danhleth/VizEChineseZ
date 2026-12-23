// Foundation unit (route /learn/foundation/:unitId, US2; design.md §6 "Foundation unit").
//
// A browsing screen (the bottom navigation stays): back link to Learn, the unit title and its
// authored explanation (interface language, like lesson notes), then the body:
//   - tones: five rows — pitch shape, tone-coloured syllable, name, description, example — each
//     playing the same syllable ma in its tone, so the learner can compare them back to back;
//   - initials / finals: a sound grid grouped by place of articulation or final family; a tap
//     plays the sound and shows its tip, in the learner's meaning language(s), under the grid;
//   - tone / syllable drill: what the drill is, the last result, and Start.
//
// Completion: a teaching unit is marked complete only when the learner moves on through one of
// its forward actions ("Done — next: …", or on the tones unit "Practise: hear and pick the
// tone"); opening the page or going back does not. Drill units are completed by finishing a
// drill (recordDrill). Nothing here is locked: every unit and lesson stays open.

import { useEffect, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { NotFoundScreen } from '@/app/NotFoundScreen';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getFoundationUnit, getFoundationUnits, getSoundsByUnit, type FoundationUnit, type SoundUnit } from '@/content';
import { completeFoundationUnit, requestPersistentStorage } from '@/db';
import { useLessonStatuses, useSettings } from '@/db/hooks';
import { useLessonTitle } from '@/features/lesson/labels';
import { loadCatalogues } from '@/i18n';
import { inLanguage, useContentLanguage } from '@/features/today/format';
import {
  Button,
  ButtonLink,
  Icon,
  Page,
  PageHeader,
  Paragraphs,
  SoundGrid,
  SoundGroup,
  SoundHint,
  SoundTile,
  ToneList,
  ToneRow,
  type GlossLanguage,
  type Tone,
} from '@/ui';
import { lessonHref, lessonOfUnit, nextAfterUnit } from './course';
import { drillLength, isDrillUnit, toneOf } from './drill';
import { useDrillResults } from './hooks';
import styles from './Foundation.module.css';

export function UnitScreen() {
  const { unitId = '' } = useParams();
  const unit = getFoundationUnit(unitId);
  if (!unit) return <NotFoundScreen />;
  return <UnitView key={unit.id} unit={unit} />;
}

function UnitView({ unit }: { unit: FoundationUnit }) {
  const { t } = useTranslation('foundation');
  const lang = useContentLanguage();
  const statuses = useLessonStatuses();
  const title = inLanguage(unit.title, lang);
  const lesson = lessonOfUnit(unit.id);
  const completed = lesson ? statuses.get(lesson.id) === 'completed' : false;
  const drill = isDrillUnit(unit);
  const tones = unit.kind === 'tones';
  const body = inLanguage(unit.body, lang);

  useEffect(() => {
    document.title = `${title} · EChineseZ`;
  }, [title]);

  return (
    <Page width="narrow">
      {/* Tones: the design's short lead, then the rows; the longer explanation follows them. */}
      <PageHeader back={{ to: to.learn(), label: t('back') }} title={title} intro={tones ? t('tones.intro') : body} />
      {completed && (
        <p className={styles.completed}>
          <Icon name="check" size="sm" />
          {t('completed')}
        </p>
      )}
      {drill ? (
        <DrillIntro unit={unit} />
      ) : (
        <>
          {tones ? <TonesView unit={unit} /> : <SoundsView unit={unit} />}
          {tones && (
            <section className={styles.about} aria-labelledby="tones-about">
              <h2 id="tones-about" className={styles.aboutTitle}>
                {t('tones.about')}
              </h2>
              <Paragraphs className={styles.aboutText}>{body}</Paragraphs>
            </section>
          )}
          <UnitActions unit={unit} />
        </>
      )}
    </Page>
  );
}

/** Meaning-language lines, English first (design.md §5 Gloss block order). */
function orderedLanguages(languages: readonly GlossLanguage[]): GlossLanguage[] {
  return (['en', 'vi'] as const).filter((l) => languages.includes(l));
}

// ── Tones ───────────────────────────────────────────────────────────────────────────────────

const TONE_EXAMPLE_HANZI: Record<Tone, string> = { 1: '妈', 2: '麻', 3: '马', 4: '骂', 5: '妈妈' };

/** Tone of a sound in the tones unit: t-3 → 3; otherwise from its tone mark. */
function toneOfSound(sound: SoundUnit): Tone {
  const n = Number(/(\d)$/.exec(sound.id)?.[1]);
  return n >= 1 && n <= 5 ? (n as Tone) : toneOf(sound.pinyin);
}

function plainSyllable(pinyin: string): string {
  return pinyin.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
}

/**
 * True once the catalogues of every meaning language are loaded: tone examples are shown in
 * each meaning language (getFixedT), and only the interface language is loaded up front.
 */
function useCataloguesFor(languages: readonly GlossLanguage[]): boolean {
  const { i18n } = useTranslation();
  const missing = languages.filter((l) => !i18n.hasResourceBundle(l, 'foundation'));
  const key = missing.join(',');
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (key === '') return;
    let live = true;
    void Promise.all(key.split(',').map((l) => loadCatalogues(l as GlossLanguage))).then(() => {
      if (live) setLoaded((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return missing.length === 0;
}

function TonesView({ unit }: { unit: FoundationUnit }) {
  const sounds = getSoundsByUnit(unit.id);
  // The neutral tone is shown on the same syllable without a mark (the recording is māma).
  const base = plainSyllable(sounds.find((s) => toneOfSound(s) === 1)?.pinyin ?? 'ma');
  return (
    <section className={styles.body}>
      <ToneList>
        {sounds.map((s) => (
          <ToneSoundRow key={s.id} sound={s} neutralSyllable={base} />
        ))}
      </ToneList>
    </section>
  );
}

function ToneSoundRow({ sound, neutralSyllable }: { sound: SoundUnit; neutralSyllable: string }) {
  const { t, i18n } = useTranslation('foundation');
  const { t: tc } = useTranslation();
  const lang = useContentLanguage();
  const settings = useSettings();
  const audio = useAudio({ kind: 'sound', audio: sound.audio });
  const tone = toneOfSound(sound);
  const display = tone === 5 ? neutralSyllable : sound.pinyin;
  const name = tone === 5 ? tc('ui.tone.neutral') : tc('ui.tone.name', { n: tone });
  const languages = orderedLanguages(settings.glossLanguages);
  const ready = useCataloguesFor(languages);
  const exampleKey = `tones.example.${tone}` as const;
  const description = sound.hint ? inLanguage(sound.hint, lang) : '';

  return (
    <ToneRow
      tone={tone}
      pinyin={display}
      name={name}
      playing={audio.status === 'playing'}
      onPlay={audio.play}
      label={t('tones.rowLabel', { name, pinyin: display, description })}
      // Described in the interface language (design.md §6); the example's meaning follows the
      // learner's meaning languages.
      description={<span lang={lang}>{description}</span>}
      example={
        <>
          <span lang="zh-Hans">{TONE_EXAMPLE_HANZI[tone]}</span>{' '}
          {(ready ? languages : []).map((l, i) => (
            <span key={l}>
              {i > 0 && ' / '}
              <span lang={l}>{i18n.getFixedT(l, 'foundation')(exampleKey)}</span>
            </span>
          ))}
        </>
      }
    />
  );
}

// ── Initials and finals ─────────────────────────────────────────────────────────────────────

type GroupKey =
  | 'lips'
  | 'tongueTip'
  | 'back'
  | 'flat'
  | 'curled'
  | 'teeth'
  | 'vowels'
  | 'pairs'
  | 'endN'
  | 'endNg'
  | 'iGlide'
  | 'uGlide'
  | 'üGlide'
  | 'other';

/**
 * Groups by place of articulation / final family (design.md §5 Sound grid), in display order.
 * The -n and -ng finals line up in columns (an / ang, en / eng, in / ing) so pairs compare.
 */
const GROUPS: readonly { key: GroupKey; ids: readonly string[] }[] = [
  { key: 'lips', ids: ['i-b', 'i-p', 'i-m', 'i-f'] },
  { key: 'tongueTip', ids: ['i-d', 'i-t', 'i-n', 'i-l'] },
  { key: 'back', ids: ['i-g', 'i-k', 'i-h'] },
  { key: 'flat', ids: ['i-j', 'i-q', 'i-x'] },
  { key: 'curled', ids: ['i-zh', 'i-ch', 'i-sh', 'i-r'] },
  { key: 'teeth', ids: ['i-z', 'i-c', 'i-s'] },
  // -i (zi, zhi): the 'buzzing' i after z c s zh ch sh r, next to the i it is not.
  { key: 'vowels', ids: ['f-a', 'f-o', 'f-e', 'f-i', 'f-apical-i', 'f-u', 'f-ü'] },
  { key: 'pairs', ids: ['f-ai', 'f-ei', 'f-ao', 'f-ou', 'f-er'] },
  { key: 'endN', ids: ['f-an', 'f-en', 'f-in'] },
  { key: 'endNg', ids: ['f-ang', 'f-eng', 'f-ing', 'f-ong'] },
  { key: 'iGlide', ids: ['f-ia', 'f-ie', 'f-iao', 'f-iou', 'f-ian', 'f-iang', 'f-iong'] },
  { key: 'uGlide', ids: ['f-ua', 'f-uo', 'f-uai', 'f-uei', 'f-uan', 'f-uen', 'f-uang', 'f-ueng'] },
  { key: 'üGlide', ids: ['f-üe', 'f-üan', 'f-ün'] },
];

function groupSounds(sounds: readonly SoundUnit[]): { key: GroupKey; sounds: SoundUnit[] }[] {
  const byId = new Map(sounds.map((s) => [s.id, s]));
  const placed = new Set<string>();
  const out: { key: GroupKey; sounds: SoundUnit[] }[] = [];
  for (const g of GROUPS) {
    const members = g.ids.map((id) => byId.get(id)).filter((s): s is SoundUnit => s !== undefined);
    if (members.length === 0) continue;
    members.forEach((s) => placed.add(s.id));
    out.push({ key: g.key, sounds: members });
  }
  // Sounds added to the content later still show, in teaching order.
  const rest = sounds.filter((s) => !placed.has(s.id));
  if (rest.length > 0) out.push({ key: 'other', sounds: rest });
  return out;
}

function SoundsView({ unit }: { unit: FoundationUnit }) {
  const { t } = useTranslation('foundation');
  const sounds = getSoundsByUnit(unit.id);
  const [last, setLast] = useState<SoundUnit | null>(null);
  const [heard, setHeard] = useState<ReadonlySet<string>>(() => new Set());

  const played = (sound: SoundUnit) => {
    setLast(sound);
    setHeard((h) => (h.has(sound.id) ? h : new Set(h).add(sound.id)));
  };

  return (
    <section className={styles.body} aria-labelledby="sounds-instruction">
      <p id="sounds-instruction" className={styles.instruction}>
        {t('sounds.instruction')}
      </p>
      <SoundGrid>
        {groupSounds(sounds).map((g) => (
          <SoundGroup key={g.key} title={t(`sounds.groups.${g.key}`)}>
            {g.sounds.map((s) => (
              <SoundTileItem key={s.id} sound={s} heard={heard.has(s.id)} onPlayed={played} />
            ))}
          </SoundGroup>
        ))}
      </SoundGrid>
      <div className={styles.hintWrap} data-testid="sound-hint">
        <SoundHint>{last && <HintContent sound={last} />}</SoundHint>
      </div>
    </section>
  );
}

function SoundTileItem({ sound, heard, onPlayed }: { sound: SoundUnit; heard: boolean; onPlayed: (s: SoundUnit) => void }) {
  const { t } = useTranslation('foundation');
  const audio = useAudio({ kind: 'sound', audio: sound.audio });
  return (
    <SoundTile
      label={sound.label}
      example={sound.pinyin}
      status={audio.status}
      heard={heard}
      ariaLabel={t('sounds.tileLabel', { label: sound.label, example: sound.pinyin })}
      onPlay={() => {
        audio.play();
        onPlayed(sound);
      }}
    />
  );
}

function HintContent({ sound }: { sound: SoundUnit }) {
  const { t } = useTranslation('foundation');
  const settings = useSettings();
  return (
    <>
      <span className={styles.hintHead}>
        <span className={styles.hintLabel} lang="zh-Latn-pinyin">
          {sound.label}
        </span>
        <span className={styles.hintAsIn}>
          {t('sounds.asIn')} <span lang="zh-Latn-pinyin">{sound.pinyin}</span>
        </span>
      </span>
      {sound.hint ? (
        orderedLanguages(settings.glossLanguages).map((l) => (
          <span key={l} lang={l} className={styles.line}>
            {sound.hint![l]}
          </span>
        ))
      ) : (
        <span className={styles.line}>{t('sounds.noHint')}</span>
      )}
    </>
  );
}

// ── Moving on ───────────────────────────────────────────────────────────────────────────────

function UnitActions({ unit }: { unit: FoundationUnit }) {
  const { t } = useTranslation('foundation');
  const navigate = useNavigate();
  const lessonTitle = useLessonTitle();
  const statuses = useLessonStatuses();
  const [busy, setBusy] = useState(false);
  const next = nextAfterUnit(unit.id);
  const toneDrill = unit.kind === 'tones' ? getFoundationUnits().find((u) => u.kind === 'tone-drill' && isDrillUnit(u)) : undefined;

  /** Mark the unit complete (before the UI moves on), then go to `href`. */
  const finish = async (href: string) => {
    if (busy) return;
    setBusy(true);
    // Persistent storage is asked for once, after the learner's first completed lesson or unit.
    const firstEver = ![...statuses.values()].some((s) => s === 'completed');
    try {
      await completeFoundationUnit(unit.id);
      if (firstEver) void requestPersistentStorage();
    } catch {
      // Storage unavailable: moving on still works; Today already says nothing is kept.
    }
    void navigate(href);
  };

  const practiseHref = toneDrill ? to.foundationDrill(toneDrill.id) : null;
  const nextHref = next ? lessonHref(next) : to.learn();

  return (
    <div className={styles.actions}>
      {practiseHref && (
        <ButtonLink
          to={practiseHref}
          variant="primary"
          block
          onClick={(e: MouseEvent) => {
            e.preventDefault();
            void finish(practiseHref);
          }}
        >
          {t('tones.practise')}
        </ButtonLink>
      )}
      <Button variant={practiseHref ? 'secondary' : 'primary'} block disabled={busy} onClick={() => void finish(nextHref)} data-testid="foundation-done">
        {next ? t('unit.doneNext', { title: lessonTitle(next) }) : t('unit.done')}
      </Button>
    </div>
  );
}

// ── Drill units ─────────────────────────────────────────────────────────────────────────────

function DrillIntro({ unit }: { unit: FoundationUnit }) {
  const { t } = useTranslation('foundation');
  const results = useDrillResults(unit.id);
  const last = results.at(-1);
  const best = results.reduce<(typeof results)[number] | undefined>(
    (b, r) => (!b || r.correct / Math.max(1, r.total) > b.correct / Math.max(1, b.total) ? r : b),
    undefined,
  );
  return (
    <section className={styles.body}>
      <p className={styles.instruction}>{t('drillUnit.length', { count: drillLength(unit), pool: unit.drillPool?.length ?? 0 })}</p>
      <p className={styles.lastScore} data-testid="drill-last">
        {last ? t('drillUnit.lastScore', { correct: last.correct, total: last.total }) : t('drillUnit.never')}
        {best && last && best !== last && (
          <span className={styles.best}>{t('drillUnit.bestScore', { correct: best.correct, total: best.total })}</span>
        )}
      </p>
      <div className={styles.actions}>
        <ButtonLink to={to.foundationDrill(unit.id)} variant="primary" block>
          {t('drillUnit.start')}
        </ButtonLink>
      </div>
    </section>
  );
}
