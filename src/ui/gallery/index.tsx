// Dev-only component gallery (T011) — route /dev/gallery, development builds only.
//
// /dev/gallery                      → control bar (theme, interface language, meanings, width)
//                                     around an iframe, so the width switch drives the real
//                                     media queries (bottom bar vs rail, 2×2 vs 4 tiles, …).
// /dev/gallery?frame=1&theme=dark&ui=vi&gloss=both
//                                   → the gallery itself at the window's own width (used by the
//                                     iframe and for screenshots).

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { setUiLanguage } from '@/i18n';
import { SegmentedControl } from '../components/SegmentedControl';
import type { GlossLanguage } from '../types';
import { GallerySections } from './sections';
import styles from './Gallery.module.css';

type Theme = 'auto' | 'light' | 'dark';
type Ui = 'en' | 'vi';
type GlossSetting = 'en' | 'vi' | 'both';

function useApplyTheme(theme: Theme) {
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset['theme'];
    else root.dataset['theme'] = theme;
    return () => {
      delete root.dataset['theme'];
    };
  }, [theme]);
}

function readParams(params: URLSearchParams) {
  const theme = (['light', 'dark', 'auto'] as const).find((v) => v === params.get('theme')) ?? 'auto';
  const ui = (['en', 'vi'] as const).find((v) => v === params.get('ui')) ?? 'en';
  const gloss = (['en', 'vi', 'both'] as const).find((v) => v === params.get('gloss')) ?? 'both';
  return { theme, ui, gloss };
}

export function GalleryScreen() {
  const [params] = useSearchParams();
  return params.get('frame') === '1' ? <GalleryFrame /> : <GalleryControls />;
}

function GalleryFrame() {
  const [params] = useSearchParams();
  const { theme, ui, gloss } = readParams(params);
  useApplyTheme(theme);
  useEffect(() => {
    void setUiLanguage(ui);
  }, [ui]);
  const languages: GlossLanguage[] = gloss === 'both' ? ['en', 'vi'] : [gloss];
  return <GallerySections glossLanguages={languages} />;
}

const WIDTHS = ['360', '390', '430', '840', '1280', 'full'] as const;
type Width = (typeof WIDTHS)[number];

function GalleryControls() {
  const [params, setParams] = useSearchParams();
  const initial = readParams(params);
  const [theme, setTheme] = useState<Theme>(initial.theme);
  const [ui, setUi] = useState<Ui>(initial.ui);
  const [gloss, setGloss] = useState<GlossSetting>(initial.gloss);
  const [width, setWidth] = useState<Width>((WIDTHS as readonly string[]).includes(params.get('w') ?? '') ? (params.get('w') as Width) : '390');
  useApplyTheme(theme);

  useEffect(() => {
    setParams({ theme, ui, gloss, w: width }, { replace: true });
  }, [theme, ui, gloss, width, setParams]);

  const src = `${import.meta.env.BASE_URL}dev/gallery?frame=1&theme=${theme}&ui=${ui}&gloss=${gloss}`;
  return (
    <div className={styles.outer}>
      <header className={styles.bar} lang="en">
        <h1 className={styles.barTitle}>EChineseZ components</h1>
        <div className={styles.control}>
          <span id="g-theme">Theme</span>
          <SegmentedControl
            labelledBy="g-theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'auto', label: 'OS' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>
        <div className={styles.control}>
          <span id="g-ui">Interface</span>
          <SegmentedControl
            labelledBy="g-ui"
            value={ui}
            onChange={setUi}
            options={[
              { value: 'en', label: 'English', lang: 'en' },
              { value: 'vi', label: 'Tiếng Việt', lang: 'vi' },
            ]}
          />
        </div>
        <div className={styles.control}>
          <span id="g-gloss">Meanings</span>
          <SegmentedControl
            labelledBy="g-gloss"
            value={gloss}
            onChange={setGloss}
            options={[
              { value: 'en', label: 'en' },
              { value: 'vi', label: 'vi' },
              { value: 'both', label: 'both' },
            ]}
          />
        </div>
        <div className={styles.control}>
          <span id="g-width">Width</span>
          <SegmentedControl labelledBy="g-width" value={width} onChange={setWidth} options={WIDTHS.map((w) => ({ value: w, label: w === 'full' ? 'Full' : w }))} />
        </div>
      </header>
      <div className={styles.stage}>
        <iframe
          key={src}
          title="Component gallery preview"
          src={src}
          className={styles.frame}
          style={{ width: width === 'full' ? '100%' : `${width}px` }}
        />
      </div>
    </div>
  );
}
