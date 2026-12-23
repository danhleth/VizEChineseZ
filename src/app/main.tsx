import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/i18n';
import '@/ui/styles.css';
import { initStorage } from '@/db';
import { App } from './App';
import { registerServiceWorker } from './pwa';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

// Load settings (and apply the stored interface language) before the first render, so the
// first frame is already in the learner's language. initStorage never rejects; if storage is
// unavailable the app starts on defaults and useStorageStatus() reports why.
void initStorage().then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
// Offline support (production builds only; registers after the window load event).
registerServiceWorker();
