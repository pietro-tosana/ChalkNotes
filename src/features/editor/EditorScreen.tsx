import { useLiveQuery } from 'dexie-react-hooks';
import { navigate } from '../../app/router';
import { projects } from '../../db/projects';
import { t } from '../../i18n/it';
import { IconButton } from '../../ui/Button';
import { BackIcon } from '../../ui/icons';

/** Milestone 1 placeholder: proves routing and loading from IndexedDB. The canvas arrives in M2. */
export function EditorScreen({ projectId }: { projectId: string }) {
  // `null` = loaded and missing, `undefined` = still loading.
  const project = useLiveQuery(async () => (await projects.get(projectId)) ?? null, [projectId]);

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe flex items-center gap-1 border-b border-line bg-panel pr-3 pb-1 pl-1">
        <IconButton label={t.editor.back} onClick={navigate.library}>
          <BackIcon />
        </IconButton>
        {project && (
          <div className="min-w-0">
            <h1 className="truncate text-lg leading-tight font-semibold">{project.meta.name}</h1>
            <p className="truncate text-sm text-muted">
              {[project.meta.grade, t.style[project.meta.style], project.meta.crag].filter(Boolean).join(' · ')}
            </p>
          </div>
        )}
      </header>
      <main className="flex flex-1 items-center justify-center p-6 text-center text-muted">
        {project === null ? <p>{t.editor.notFound}</p> : project ? <p className="max-w-xs">{t.editor.canvasSoon}</p> : null}
      </main>
    </div>
  );
}
