// SPDX-License-Identifier: AGPL-3.0-only
import { Fragment, lazy, Suspense } from 'react';
import { t, useLocale } from '../i18n';
import { JournalScreen } from '../features/journal/JournalScreen';
import { PwaPrompt } from './PwaPrompt';
import { useRoute } from './router';
import { TabsShell } from './TabsShell';

// The editor carries Konva: load it only when a project is opened (it is precached, so it works offline).
const EditorScreen = lazy(() => import('../features/editor/EditorScreen').then((m) => ({ default: m.EditorScreen })));
const SharedScreen = lazy(() => import('../features/shared/SharedScreen').then((m) => ({ default: m.SharedScreen })));

export function App() {
  const route = useRoute();
  // A language change remounts the screens so every string is read again.
  const locale = useLocale();
  return (
    <Fragment key={locale}>
      {route.name === 'editor' ? (
        <Suspense fallback={null}>
          <EditorScreen key={route.projectId} projectId={route.projectId} log={route.log} />
        </Suspense>
      ) : route.name === 'journal' ? (
        <JournalScreen key={route.projectId} projectId={route.projectId} />
      ) : route.name === 'shared' ? (
        // Often a first visit, on a phone network: say what is loading.
        <Suspense fallback={<p className="flex h-full items-center justify-center text-muted">{t.shared.opening}</p>}>
          <SharedScreen key={route.payload} payload={route.payload} />
        </Suspense>
      ) : (
        <TabsShell tab={route.tab} />
      )}
      <PwaPrompt quiet={route.name === 'shared'} />
    </Fragment>
  );
}
