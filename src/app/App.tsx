import { lazy, Suspense } from 'react';
import { PwaPrompt } from './PwaPrompt';
import { useRoute } from './router';
import { TabsShell } from './TabsShell';

// The editor carries Konva: load it only when a project is opened (it is precached, so it works offline).
const EditorScreen = lazy(() => import('../features/editor/EditorScreen').then((m) => ({ default: m.EditorScreen })));

export function App() {
  const route = useRoute();
  return (
    <>
      {route.name === 'editor' ? (
        <Suspense fallback={null}>
          <EditorScreen key={route.projectId} projectId={route.projectId} />
        </Suspense>
      ) : (
        <TabsShell tab={route.tab} />
      )}
      <PwaPrompt />
    </>
  );
}
