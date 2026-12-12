import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { requestPersistentStorage } from './db/storage';
import { syncDocumentLang } from './i18n';
import { applyPrefs } from './store/prefs';
import './index.css';

syncDocumentLang();
applyPrefs();
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
