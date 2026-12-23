import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Fixed port for `npm run preview`; Playwright's webServer and the offline checks rely on it. */
export const PREVIEW_PORT = Number(process.env['E2E_PORT'] ?? 4173);

/**
 * Build output directory. Overridable (with E2E_PORT and E2E_RESULTS) so several engineers can
 * run the end-to-end suite at the same time without sharing a port, a build or a results folder:
 *   E2E_PORT=4201 E2E_OUT_DIR=dist-us2 E2E_RESULTS=test-results-us2 npx playwright test <spec>
 */
const OUT_DIR = process.env['E2E_OUT_DIR'] ?? 'dist';

/** Design tokens (src/ui/tokens.css): light "paper" and dark "inkstone" backgrounds. */
const PAPER = '#E8EFEA';

/**
 * Installable, offline-first PWA (T054, FR-027, SC-007; research.md §4).
 *
 * generateSW precaches the complete app at install: shell, every route chunk, CSS, the font
 * subsets the app uses, all content, every stroke-data file (hanzi/) and every recording
 * (audio/). Files are matched by extension, so public/ placeholders like .gitkeep never are.
 * Fonts: only woff2, and not the Cyrillic / Greek subsets (the app never shows those scripts).
 * The largest file (the main JS chunk, < 1 MB) is under Workbox's 2 MiB per-file default, so the
 * limit is not raised. Budget: 15 MB in total (research.md §4).
 *
 * Registration is done by src/app/pwa.ts (injectRegister: false): production only, after the
 * window load event, and with the `prompt` strategy — no skipWaiting, no clientsClaim — so a new
 * version never replaces the page under a learner; they choose "Reload".
 * Offline navigation to any route falls back to index.html (deep links work offline).
 * public/sw-media.js is imported into the worker to answer audio Range requests with 206.
 * `npm run dev` registers no service worker (devOptions disabled).
 */
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  strategies: 'generateSW',
  devOptions: { enabled: false },
  // public/icons/* are matched by the glob below and the plugin adds the manifest itself;
  // listing them again would duplicate precache entries.
  includeAssets: [],
  includeManifestIcons: false,
  manifest: {
    id: '/',
    name: 'EChineseZ',
    short_name: 'EChineseZ',
    description:
      'Learn Mandarin Chinese from zero: pinyin and tones, HSK 1 words and characters, daily reviews, with meanings in English and Vietnamese. Works offline; no account.',
    lang: 'en',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: PAPER,
    background_color: PAPER,
    categories: ['education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,json,mp3,woff2,svg,png}'],
    globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', '**/*-cyrillic-*', '**/*-greek-*'],
    navigateFallback: 'index.html',
    cleanupOutdatedCaches: true,
    skipWaiting: false,
    clientsClaim: false,
    importScripts: ['sw-media.js'],
  },
});

export default defineConfig({
  plugins: [react(), pwa],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: OUT_DIR,
    rolldownOptions: {
      output: {
        // The entry would otherwise be one ~870 KB file. Splitting it changes no bytes loaded
        // on first start (all four are needed by the first screen, and index.html preloads them
        // in parallel), but a content update or an app release now re-downloads only the part
        // that changed, and no chunk trips the 500 KB warning. Every chunk is still precached.
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|cookie|set-cookie-parser)[\\/]/ },
            { name: 'libs', test: /[\\/]node_modules[\\/](dexie|dexie-react-hooks|zod|i18next|react-i18next|html-parse-stringify|void-elements|use-sync-external-store)[\\/]/ },
            { name: 'content', test: /[\\/]src[\\/]content[\\/][^/\\]+\.json$/ },
          ],
        },
      },
    },
  },
  // Dev server: 5173 if free, otherwise Vite takes the next free port (no strictPort) and
  // prints the URL it chose.
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: PREVIEW_PORT,
    strictPort: true,
  },
});
