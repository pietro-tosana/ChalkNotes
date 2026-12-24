// SPDX-License-Identifier: AGPL-3.0-only
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { seedSamplesOnce } from './db/samples';
import { requestPersistentStorage } from './db/storage';
import { syncDocumentLang } from './i18n';
import { applyPrefs, watchSystemTheme } from './store/prefs';
import './index.css';

syncDocumentLang();
applyPrefs();
watchSystemTheme();
void requestPersistentStorage();

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// A first start fills the empty library with the examples before the first paint, so Home opens
// on them. Never wait long for it: a blocked database must not keep the app from starting.
const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500));
void Promise.race([seedSamplesOnce().catch((err: unknown) => console.error('Example projects not added', err)), timeout]).then(render);
