import { lazy, Suspense } from 'react';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { PwaPrompt } from './PwaPrompt';
import { useRoute } from './router';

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
        <LibraryScreen />
      )}
      <PwaPrompt />
    </>
  );
}
