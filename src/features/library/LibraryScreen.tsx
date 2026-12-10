import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { navigate } from '../../app/router';
import { projects } from '../../db/projects';
import { t } from '../../i18n/it';
import type { Project, ProjectMeta } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { PencilIcon, PlusIcon } from '../../ui/icons';
import { ProjectForm } from './ProjectForm';

type Sheet = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; project: Project };

const dateFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

export function LibraryScreen() {
  const data = useLiveQuery(() => projects.list(), []);
  const [sheet, setSheet] = useState<Sheet>({ mode: 'closed' });
  const list = data?.projects ?? [];

  const { knownCrags, knownSectors } = useMemo(() => {
    const uniq = (xs: (string | undefined)[]) =>
      [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'it'));
    return { knownCrags: uniq(list.map((p) => p.meta.crag)), knownSectors: uniq(list.map((p) => p.meta.sector)) };
  }, [list]);

  const close = () => setSheet({ mode: 'closed' });

  const onSubmit = async (meta: ProjectMeta) => {
    if (sheet.mode === 'edit') {
      await projects.updateMeta(sheet.project.id, meta);
      close();
    } else {
      const p = await projects.create(meta);
      close();
      navigate.editor(p.id);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe border-b border-line bg-panel px-4 pb-3">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">{t.appName}</p>
        <h1 className="text-2xl font-bold">{t.library.title}</h1>
      </header>

      <main className="flex-1 overflow-y-auto px-3 py-3">
        {data?.broken.length ? (
          <p role="alert" className="mb-3 rounded-xl border border-danger px-3 py-2 text-sm text-danger">
            {t.library.broken(data.broken.length)}
          </p>
        ) : null}

        {data && list.length === 0 && (
          <div className="mx-auto mt-16 max-w-sm px-4 text-center">
            <p className="text-xl font-semibold">{t.library.empty}</p>
            <p className="mt-2 text-muted">{t.library.emptyHint}</p>
          </div>
        )}

        <ul className="flex flex-col gap-2" aria-label={t.library.title}>
          {list.map((p) => (
            <li key={p.id} className="flex items-stretch rounded-2xl border border-line bg-panel">
              <button
                type="button"
                className="min-h-16 flex-1 rounded-l-2xl px-4 py-3 text-left text-chalk active:bg-panel-2"
                onClick={() => navigate.editor(p.id)}
              >
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-lg font-semibold">{p.meta.name}</span>
                  {p.meta.grade && (
                    <span className="shrink-0 rounded-md bg-accent px-1.5 text-sm font-bold text-accent-ink">{p.meta.grade}</span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-sm text-muted">
                  {[t.style[p.meta.style], p.meta.crag, p.meta.sector].filter(Boolean).join(' · ')}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {t.library.updated} {dateFmt.format(new Date(p.updatedAt))}
                </span>
              </button>
              <IconButton
                label={`${t.library.edit} ${p.meta.name}`}
                className="m-1 self-center"
                onClick={() => setSheet({ mode: 'edit', project: p })}
              >
                <PencilIcon />
              </IconButton>
            </li>
          ))}
        </ul>
      </main>

      <p className="bg-ink px-4 pb-1 text-center text-xs text-muted" data-testid="build-id">
        {t.library.build} {__BUILD_ID__}
      </p>

      <footer className="pb-safe border-t border-line bg-panel px-3 pt-3">
        <Button variant="primary" block className="min-h-14 text-lg" onClick={() => setSheet({ mode: 'create' })}>
          <PlusIcon />
          {t.library.newProject}
        </Button>
      </footer>

      <ProjectForm
        open={sheet.mode !== 'closed'}
        initial={sheet.mode === 'edit' ? sheet.project.meta : undefined}
        knownCrags={knownCrags}
        knownSectors={knownSectors}
        onSubmit={onSubmit}
        onDelete={
          sheet.mode === 'edit'
            ? async () => {
                await projects.remove(sheet.project.id);
                close();
              }
            : undefined
        }
        onClose={close}
      />
    </div>
  );
}
