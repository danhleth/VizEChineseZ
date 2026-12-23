// Settings (route /settings, US5; design.md §6 "/settings", contracts/ui-routes.md).
//
// Three groups and a link, exactly as designed:
//   Language  — Show meanings in (settings-gloss-language), App language (settings-ui-language)
//   Study     — Daily study time (settings-study-time, each choice described), New words per
//               day, Reviews per session, Show pinyin, Audio speed (+ a sample to hear the speed)
//   Your data — export (settings-export), import (settings-import), offline readiness
//   Credits and licences
// Every change applies at once and persists (useSettingsEditor); there is no Save button.
// Theme follows the device: there is deliberately no theme setting (design review 2026-12-22).

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getWordByHanzi, getWords } from '@/content';
import type { GlossLanguage, Settings, UiLanguage } from '@/core/types';
import { settingsLimits, studyMinutesOptions, type StudyMinutes } from '@/core/types';
import { useStorageStatus } from '@/db/hooks';
import { AudioButton, Icon, ListRow, Page, PageHeader, RowList, SegmentedControl, SettingGroup, SettingRow, Stepper, Toggle } from '@/ui';
import { DataSection } from './DataSection';
import { useSettingsEditor, type SaveError } from './useSettingsEditor';
import styles from './Settings.module.css';

type GlossChoice = 'en' | 'vi' | 'both';
type RateChoice = '0.5' | '0.75' | '1' | '1.25';

const RATES: readonly RateChoice[] = ['0.5', '0.75', '1', '1.25'];
const SAMPLE_HANZI = '谢谢';

function glossChoice(languages: readonly GlossLanguage[]): GlossChoice {
  const en = languages.includes('en');
  const vi = languages.includes('vi');
  return en && vi ? 'both' : vi ? 'vi' : 'en';
}

const glossLanguagesOf = (choice: GlossChoice): GlossLanguage[] => (choice === 'both' ? ['en', 'vi'] : [choice]);

export function SettingsScreen() {
  const { t } = useTranslation('settings');
  const editor = useSettingsEditor();
  const storage = useStorageStatus();
  const { settings, change, error } = editor;

  useEffect(() => {
    document.title = `${t('title')} · EChineseZ`;
  }, [t]);

  return (
    <Page width="narrow">
      <PageHeader title={t('title')} />
      {storage.state === 'unavailable' && (
        <p className={styles.notice} role="alert">
          <Icon name="info" size="sm" />
          <span>{t('saveError.storage')}</span>
        </p>
      )}

      <SettingGroup title={t('groups.language')}>
        <SettingRow label={t('gloss.label')}>
          {({ labelId }) => (
            <SegmentedControl<GlossChoice>
              labelledBy={labelId}
              data-testid="settings-gloss-language"
              value={glossChoice(settings.glossLanguages)}
              onChange={(choice) => change({ glossLanguages: glossLanguagesOf(choice) })}
              options={[
                { value: 'en', label: t('gloss.en') },
                { value: 'vi', label: t('gloss.vi') },
                { value: 'both', label: t('gloss.both') },
              ]}
            />
          )}
        </SettingRow>
        <SettingRow label={t('uiLanguage.label')}>
          {({ labelId }) => (
            <SegmentedControl<UiLanguage>
              labelledBy={labelId}
              data-testid="settings-ui-language"
              value={settings.uiLanguage}
              onChange={(uiLanguage) => change({ uiLanguage })}
              // Language names are always written in their own language.
              options={[
                { value: 'en', label: 'English', lang: 'en' },
                { value: 'vi', label: 'Tiếng Việt', lang: 'vi' },
              ]}
            />
          )}
        </SettingRow>
        {error && error.kind === 'glossEmpty' && <SaveErrorLine error={error} />}
      </SettingGroup>

      <SettingGroup title={t('groups.study')}>
        <StudySettings settings={settings} change={change} />
        {error && error.kind !== 'glossEmpty' && <SaveErrorLine error={error} />}
      </SettingGroup>

      <DataSection />

      <div className={styles.creditsRow}>
        <RowList>
          <ListRow to={to.credits()} title={t('credits')} chevron />
        </RowList>
      </div>
    </Page>
  );
}

function StudySettings({ settings, change }: { settings: Settings; change: (patch: Partial<Settings>) => void }) {
  const { t } = useTranslation('settings');
  const { i18n } = useTranslation();
  const format = (n: number) => new Intl.NumberFormat(i18n.resolvedLanguage === 'vi' ? 'vi-VN' : 'en-GB').format(n);
  const rate = String(settings.audioRate) as RateChoice;
  return (
    <>
      <StudyTime value={settings.dailyStudyMinutes} onChange={(dailyStudyMinutes) => change({ dailyStudyMinutes })} />
      <SettingRow layout="inline" label={t('dailyNewWords.label')} help={t('dailyNewWords.help')}>
        {({ labelId }) => (
          <Stepper
            labelledBy={labelId}
            value={settings.dailyNewWords}
            min={settingsLimits.dailyNewWords.min}
            max={settingsLimits.dailyNewWords.max}
            onChange={(dailyNewWords) => change({ dailyNewWords })}
            decreaseLabel={t('dailyNewWords.fewer')}
            increaseLabel={t('dailyNewWords.more')}
            format={format}
          />
        )}
      </SettingRow>
      <SettingRow layout="inline" label={t('sessionSize.label')} help={t('sessionSize.help')}>
        {({ labelId }) => (
          <Stepper
            labelledBy={labelId}
            value={settings.sessionSize}
            min={settingsLimits.sessionSize.min}
            max={settingsLimits.sessionSize.max}
            step={5}
            onChange={(sessionSize) => change({ sessionSize })}
            decreaseLabel={t('sessionSize.fewer')}
            increaseLabel={t('sessionSize.more')}
            format={format}
          />
        )}
      </SettingRow>
      <SettingRow layout="inline" label={t('showPinyin.label')} help={t('showPinyin.help')}>
        {({ labelId, helpId }) => (
          <Toggle labelledBy={labelId} describedBy={helpId} checked={settings.showPinyin} onChange={(showPinyin) => change({ showPinyin })} />
        )}
      </SettingRow>
      <SettingRow label={t('audioRate.label')}>
        {({ labelId }) => (
          <div className={styles.rate}>
            <SegmentedControl<RateChoice>
              labelledBy={labelId}
              data-testid="settings-audio-rate"
              value={rate}
              onChange={(choice) => change({ audioRate: Number(choice) })}
              options={RATES.map((r) => ({ value: r, label: t('audioRate.rate', { rate: r }) }))}
            />
            <AudioSample />
          </div>
        )}
      </SettingRow>
    </>
  );
}

type StudyChoice = `${StudyMinutes}`;

/**
 * Daily study time: 15 (default), 20 or 30 minutes. Each choice is described in plain words,
 * with roughly how long HSK 1 takes at that pace (from the course simulations); the chosen one
 * is marked.
 */
function StudyTime({ value, onChange }: { value: StudyMinutes; onChange: (minutes: StudyMinutes) => void }) {
  const { t } = useTranslation('settings');
  const describe = (m: StudyMinutes) => (m === 15 ? t('studyTime.m15') : m === 20 ? t('studyTime.m20') : t('studyTime.m30'));
  return (
    <SettingRow label={t('studyTime.label')} help={t('studyTime.help')}>
      {({ labelId, helpId }) => (
        <div className={styles.studyTime}>
          <SegmentedControl<StudyChoice>
            labelledBy={labelId}
            data-testid="settings-study-time"
            value={String(value) as StudyChoice}
            onChange={(choice) => onChange(Number(choice) as StudyMinutes)}
            options={studyMinutesOptions.map((m) => ({ value: String(m) as StudyChoice, label: t('studyTime.option', { count: m }) }))}
          />
          <ul className={styles.studyOptions} aria-describedby={helpId} data-testid="settings-study-time-options">
            {studyMinutesOptions.map((m) => (
              <li key={m} aria-current={m === value ? 'true' : undefined} className={m === value ? styles.studyChosen : undefined}>
                {describe(m)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </SettingRow>
  );
}

/** A word to hear the chosen speed with (useAudio plays at the stored audio speed). */
function AudioSample() {
  const { t } = useTranslation('settings');
  const word = getWordByHanzi(SAMPLE_HANZI) ?? getWords().find((w) => w.audio) ?? null;
  const audio = useAudio(word ? { kind: 'word', hanzi: word.hanzi, audio: word.audio, syllableAudio: word.syllableAudio } : null);
  if (!word) return null;
  return (
    <div className={styles.sample}>
      <AudioButton
        size="sm"
        status={audio.status}
        onPlay={audio.play}
        label={t('audioRate.sampleName', { word: word.hanzi })}
        testId="settings-audio-sample"
      />
      <span className={styles.sampleText} aria-hidden="true">
        {t('audioRate.sample')}{' '}
        <span lang="zh-Hans" className={styles.sampleHanzi}>
          {word.hanzi}
        </span>
      </span>
    </div>
  );
}

function SaveErrorLine({ error }: { error: SaveError }) {
  const { t } = useTranslation('settings');
  let message: string;
  if (error.kind === 'range') {
    const limits = settingsLimits[error.field];
    const label = error.field === 'dailyNewWords' ? t('dailyNewWords.label') : error.field === 'sessionSize' ? t('sessionSize.label') : t('audioRate.label');
    message = t('saveError.range', { setting: label, min: limits.min, max: limits.max });
  } else if (error.kind === 'glossEmpty') message = t('saveError.glossEmpty');
  else if (error.kind === 'storage') message = t('saveError.storage');
  else message = t('saveError.generic');
  return (
    <p className={styles.error} role="alert">
      <Icon name="info" size="sm" />
      <span>{message}</span>
    </p>
  );
}
