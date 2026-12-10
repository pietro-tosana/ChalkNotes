import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { projects, type ImportMode } from '../../db/projects';
import { t } from '../../i18n/it';
import type { Project, ProjectMeta } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { DownloadIcon, PencilIcon, PlusIcon } from '../../ui/icons';
import { ImportConflictSheet } from '../io/ImportConflictSheet';
import { FILE_MIME, parseChalkNotesFile, ProjectFileError, type ParsedFile } from '../io/projectFile';
import { ProjectForm } from './ProjectForm';
import { useThumbs } from './useThumbs';

type Sheet = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; project: Project };
type Notice = { kind: 'ok' | 'error'; text: string } | null;
type Conflict = { file: ParsedFile; existing: Project } | null;

const dateFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

export function LibraryScreen() {
  const data = useLiveQuery(() => projects.list(), []);
  const [sheet, setSheet] = useState<Sheet>({ mode: 'closed' });
  const list = data?.projects ?? [];
  const thumbUrls = useThumbs(data?.projects);

  const { knownCrags, knownSectors } = useMemo(() => {
    const uniq = (xs: (string | undefined)[]) =>
      [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'it'));
    return { knownCrags: uniq(list.map((p) => p.meta.crag)), knownSectors: uniq(list.map((p) => p.meta.sector)) };
  }, [list]);

  const close = () => setSheet({ mode: 'closed' });

  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [conflict, setConflict] = useState<Conflict>(null);

  const store = async (file: ParsedFile, mode: ImportMode) => {
    const name = mode === 'copy' ? t.io.copyName(file.project.meta.name) : file.project.meta.name;
    const p = await projects.importBundle(file, mode, name);
    setNotice({ kind: 'ok', text: [t.io.imported(p.meta.name), file.photoMissing && t.io.photoMissing].filter(Boolean).join(' ') });
  };

  const onImportFile = async (picked: File | undefined) => {
    if (!picked) return;
    setImporting(true);
    setNotice(null);
    try {
      const file = parseChalkNotesFile(await picked.text());
      const existing = await projects.get(file.project.id).catch(() => undefined);
      if (existing) setConflict({ file, existing });
      else await store(file, 'replace');
    } catch (err) {
      console.error('Import failed', err);
      setNotice({ kind: 'error', text: err instanceof ProjectFileError ? err.message : t.errors.generic });
    } finally {
      setImporting(false);
    }
  };

  const resolveConflict = async (mode: ImportMode) => {
    if (!conflict) return;
    setConflict(null);
    try {
      await store(conflict.file, mode);
    } catch (err) {
      console.error('Import failed', err);
      setNotice({ kind: 'error', text: t.errors.generic });
    }
  };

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

        {notice && (
          <p
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mb-3 rounded-xl border px-3 py-2 text-sm ${notice.kind === 'error' ? 'border-danger text-danger' : 'border-line text-chalk'}`}
          >
            {notice.text}
          </p>
        )}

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
                className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-l-2xl py-2 pr-2 pl-2 text-left text-chalk active:bg-panel-2"
                onClick={() => navigate.editor(p.id)}
              >
                <span className="h-18 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-panel-2">
                  {thumbUrls.has(p.id) && (
                    <img src={thumbUrls.get(p.id)} alt="" data-testid="thumb" className="size-full object-cover" draggable={false} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline gap-2">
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

      <footer className="pb-safe flex gap-2 border-t border-line bg-panel px-3 pt-3">
        <Button className="min-h-14" disabled={importing} onClick={() => fileInput.current?.click()}>
          <DownloadIcon />
          {importing ? t.io.importing : t.io.import}
        </Button>
        <Button variant="primary" className="min-h-14 flex-1 text-lg" onClick={() => setSheet({ mode: 'create' })}>
          <PlusIcon />
          {t.library.newProject}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept={`.json,${FILE_MIME}`}
          className="hidden"
          data-testid="import-input"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = ''; // picking the same file again must fire change
            void onImportFile(picked);
          }}
        />
      </footer>

      <ImportConflictSheet
        conflict={conflict}
        onReplace={() => void resolveConflict('replace')}
        onKeepBoth={() => void resolveConflict('copy')}
        onClose={() => setConflict(null)}
      />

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
