// Credits (route /credits, US5; design.md §6 "/credits", FR-029, SC-010).
//
// A back link to Settings, the title and an intro; then one plain block per source in
// src/content/credits.json (the same data NOTICE is generated from): name, what it is used for
// in the interface language, the licence as a link, the attribution line, the project link and
// "Adapted" when the shipped data is an extract or transformation. Then a plain explanation of
// the two provenance marks the learner meets in the app: the ≈ on machine-translated
// Vietnamese meanings, and the green rule on notes the team wrote. No cards.
// External links open in a new tab with rel="noopener noreferrer".

import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { to } from '@/app/paths';
import { getCredits, getLessons, getWords, type Source } from '@/content';
import { GlossBlock, LessonNote, markHanzi, Page, PageHeader } from '@/ui';
import styles from './Credits.module.css';

type Lang = 'en' | 'vi';

function useLang(): Lang {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === 'vi' ? 'vi' : 'en';
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useTranslation('credits');
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
      {children}
      <span className={styles.srOnly}> {t('newTab')}</span>
    </a>
  );
}

const displayUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

export function CreditsScreen() {
  const { t } = useTranslation('credits');
  const sources = getCredits();

  useEffect(() => {
    document.title = `${t('title')} · EChineseZ`;
  }, [t]);

  return (
    <Page width="narrow">
      <PageHeader title={t('title')} back={{ to: to.settings(), label: t('back') }} intro={t('intro')} aside={t('count', { count: sources.length })} />
      <ol className={styles.sources} aria-label={t('sourcesLabel')}>
        {sources.map((source) => (
          <SourceBlock key={source.id} source={source} />
        ))}
      </ol>
      <Markers />
    </Page>
  );
}

function SourceBlock({ source }: { source: Source }) {
  const { t } = useTranslation('credits');
  const lang = useLang();
  return (
    <li className={styles.source}>
      <h2 className={styles.name} lang="en">
        {source.name}
      </h2>
      <dl className={styles.facts}>
        <div>
          <dt>{t('usedFor')}</dt>
          <dd lang={lang}>{markHanzi(source.usedFor[lang])}</dd>
        </div>
        <div>
          <dt>{t('licence')}</dt>
          <dd lang="en">
            <ExternalLink href={source.licenseUrl}>{source.license}</ExternalLink>
          </dd>
        </div>
        <div>
          <dt>{t('attribution')}</dt>
          {/* Attribution is legal text: kept exactly as the licence requires, in English. */}
          <dd lang="en" className={styles.attribution}>
            {markHanzi(source.attribution)}
          </dd>
        </div>
        <div>
          <dt>{t('project')}</dt>
          <dd>{source.url ? <ExternalLink href={source.url}>{displayUrl(source.url)}</ExternalLink> : t('projectNone')}</dd>
        </div>
      </dl>
      {source.modified && <p className={styles.modified}>{t('modified')}</p>}
    </li>
  );
}

function Markers() {
  const { t } = useTranslation('credits');
  const lang = useLang();
  // The first course word with a machine-translated Vietnamese meaning (computed: which glosses
  // are machine-translated changes as the team reviews them).
  const word = getWords().find((w) => w.gloss.vi.provenance === 'mt');
  const vi = word?.gloss.vi;
  const noteLesson = getLessons().find((l) => l.note);
  const note = noteLesson?.note ? noteLesson.note[lang] || noteLesson.note.en : null;
  return (
    <section className={styles.markers} aria-labelledby="credits-markers">
      <h2 id="credits-markers" className={styles.markersTitle}>
        {t('markers.title')}
      </h2>
      <p className={styles.body}>{t('markers.intro')}</p>

      <h3 className={styles.markerTitle}>{t('markers.mtTitle')}</h3>
      {word && vi?.provenance === 'mt' && (
        <p className={styles.example}>
          <span className={styles.exampleLabel}>{t('markers.example')}</span>
          <span lang="zh-Hans" className={styles.exampleHanzi}>
            {word.hanzi}
          </span>
          {/* A static copy of the marker exactly as it appears next to a meaning. */}
          <GlossBlock gloss={{ vi }} languages={['vi']} size="row" inInteractive />
        </p>
      )}
      <p className={styles.body}>{t('markers.mtBody')}</p>
      <p className={styles.body}>{t('markers.mtAdvice')}</p>

      <h3 className={styles.markerTitle}>{t('markers.authoredTitle')}</h3>
      {note && (
        <div className={styles.noteExample}>
          <span className={styles.exampleLabel}>{t('markers.example')}</span>
          <LessonNote>{note}</LessonNote>
        </div>
      )}
      <p className={styles.body}>{t('markers.authoredBody')}</p>
    </section>
  );
}
