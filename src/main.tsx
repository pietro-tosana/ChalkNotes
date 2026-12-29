// SPDX-License-Identifier: AGPL-3.0-only
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { parseHash } from './app/router';
import { seedSamplesOnce } from './db/samples';
import { requestPersistentStorage } from './db/storage';
import { followBrowserLocale, syncDocumentLang } from './i18n';
import { applyPrefs, watchSystemTheme } from './store/prefs';
import './index.css';

// A friend who opens a shared beta may only want to look: nothing is stored and nothing is asked
// until they save it, and the page speaks their phone's language.
const visiting = parseHash(window.location.hash).name === 'shared';
if (visiting) followBrowserLocale();

syncDocumentLang();
applyPrefs();
watchSystemTheme();
if (!visiting) void requestPersistentStorage();

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// A first start fills the empty library with the examples before the first paint, so Home opens
// on them. Never wait long for it: a blocked database must not keep the app from starting.
// On a shared beta they wait for the next start.
const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500));
const seeded = visiting ? Promise.resolve() : seedSamplesOnce().catch((err: unknown) => console.error('Example projects not added', err));
void Promise.race([seeded, timeout]).then(render);
