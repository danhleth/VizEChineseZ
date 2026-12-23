// Gloss block (design.md §5 "Gloss block"): one line per visible language, English first then
// Vietnamese, always stacked. Charis at the context size; senses joined by "; ". With both
// languages a 12 px en / vi tag leads each line. A machine-translated gloss ends with the ≈
// marker. Each line carries its own lang attribute.

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { GlossLanguage, GlossLike, Glosses } from '../types';
import { highlightText } from './highlight';
import { markHanziIn } from './markHanzi';
import styles from './GlossBlock.module.css';

export type GlossSize = 'card' | 'list' | 'row' | 'option' | 'example';

export interface GlossBlockProps {
  gloss: Glosses;
  /** The learner's glossLanguages setting. Order does not matter: English always comes first. */
  languages: readonly GlossLanguage[];
  /** card 21 (word / review card), list 18, option 18 (quiz option), example 18 (translations), row 16 (list rows). */
  size?: GlossSize;
  /** Show en / vi tags (default: only when both languages show). */
  tags?: boolean;
  /** Search query to highlight with <mark>. */
  highlight?: string;
  /** Inside a button or link (quiz option, word row) the ≈ marker must not be a button. */
  inInteractive?: boolean;
  align?: 'start' | 'center';
  className?: string;
}

const ORDER: readonly GlossLanguage[] = ['en', 'vi'];

export function glossText(g: GlossLike): string {
  return typeof g.text === 'string' ? g.text : g.text.join('; ');
}

export function GlossBlock({ gloss, languages, size = 'card', tags, highlight, inInteractive = false, align = 'start', className }: GlossBlockProps) {
  const visible = ORDER.filter((lang) => languages.includes(lang) && gloss[lang] != null);
  const showTags = tags ?? visible.length > 1;
  return (
    <span className={cx(styles.gloss, styles[size], align === 'center' && styles.center, className)}>
      {visible.map((lang) => {
        const g = gloss[lang]!;
        return (
          <span key={lang} className={styles.line} lang={lang}>
            {showTags && (
              <span className={styles.tag} aria-hidden="true">
                {lang}
              </span>
            )}
            <span className={styles.text}>
              {markHanziIn(highlightText(glossText(g), highlight))}
              {g.provenance === 'mt' && <MtMarker interactive={!inInteractive} />}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export interface MtMarkerProps {
  /** A button that toggles a one-line explanation (default). Static = role="img" with a tooltip. */
  interactive?: boolean;
}

/** ≈ in a 20 px dashed circle: "Machine-translated" (design.md §3.3). Never a hue. */
export function MtMarker({ interactive = true }: MtMarkerProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const name = t('ui.gloss.machineTranslated');
  const explain = t('ui.gloss.machineTranslatedExplain');
  // The marker lives inside a gloss line with lang="en"/"vi"; its name is in the UI language.
  const lang = i18n.resolvedLanguage;
  if (!interactive) {
    return (
      <span className={styles.mt} role="img" aria-label={name} title={explain} lang={lang}>
        ≈
      </span>
    );
  }
  return (
    <span className={styles.mtWrap} lang={lang}>
      <button
        type="button"
        className={cx(styles.mt, styles.mtButton)}
        aria-label={name}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        title={explain}
        onClick={() => setOpen((v) => !v)}
      >
        ≈
      </button>
      {open && (
        <span id={tipId} className={styles.tip}>
          {explain}
        </span>
      )}
    </span>
  );
}
