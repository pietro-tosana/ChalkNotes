import { EditorScreen } from '../features/editor/EditorScreen';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { PwaPrompt } from './PwaPrompt';
import { useRoute } from './router';

export function App() {
  const route = useRoute();
  return (
    <>
      {route.name === 'editor' ? <EditorScreen key={route.projectId} projectId={route.projectId} /> : <LibraryScreen />}
      <PwaPrompt />
    </>
  );
}
