// SPDX-License-Identifier: AGPL-3.0-only
import { Fragment, lazy, Suspense } from 'react';
import { t, useLocale } from '../i18n';
import { CragScreen } from '../features/community/CragScreen';
import { ModerationScreen } from '../features/community/ModerationScreen';
import { RulesScreen } from '../features/community/RulesScreen';
import { COMMUNITY_ON } from '../community/api';
import { JournalScreen } from '../features/journal/JournalScreen';
import { PwaPrompt } from './PwaPrompt';
import { useRoute } from './router';
import { TabsShell } from './TabsShell';

// The editor carries Konva: load it only when a project is opened (it is precached, so it works offline).
const EditorScreen = lazy(() => import('../features/editor/EditorScreen').then((m) => ({ default: m.EditorScreen })));
const SharedScreen = lazy(() => import('../features/shared/SharedScreen').then((m) => ({ default: m.SharedScreen })));

const PublicBetaScreen = lazy(() => import('../features/community/PublicBetaScreen').then((m) => ({ default: m.PublicBetaScreen })));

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
      ) : COMMUNITY_ON && route.name === 'public' ? (
        <Suspense fallback={<p className="flex h-full items-center justify-center text-muted">{t.shared.opening}</p>}>
          <PublicBetaScreen key={route.betaId} id={route.betaId} />
        </Suspense>
      ) : COMMUNITY_ON && route.name === 'crag' ? (
        <CragScreen key={route.place} place={route.place} />
      ) : COMMUNITY_ON && route.name === 'rules' ? (
        <RulesScreen />
      ) : COMMUNITY_ON && route.name === 'moderation' ? (
        <ModerationScreen />
      ) : (
        <TabsShell tab={route.name === 'tab' ? route.tab : 'home'} />
      )}
      <PwaPrompt quiet={route.name === 'shared' || route.name === 'public'} />
    </Fragment>
  );
}
