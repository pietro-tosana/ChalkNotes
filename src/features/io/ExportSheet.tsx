import { useEffect, useState } from 'react';
import { projects } from '../../db/projects';
import { t } from '../../i18n/it';
import type { Project } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { DownloadIcon, ShareIcon } from '../../ui/icons';
import { exportFileName, FILE_MIME, serializeFile, toChalkNotesFile } from './projectFile';
import { canShareFile, downloadFile, shareFile } from './share';

type Prepared = { status: 'preparing' } | { status: 'ready'; file: File } | { status: 'error' };

interface Props {
  open: boolean;
  onClose: () => void;
  project: Project;
  /** Writes pending edits, so the file is exactly what is stored. */
  flush: () => Promise<void>;
}

/**
 * Export sheet. The file is built as soon as the sheet opens, so that the share
 * button can call navigator.share synchronously inside the tap (iOS requires it).
 */
export function ExportSheet({ open, onClose, project, flush }: Props) {
  const [json, setJson] = useState<Prepared>({ status: 'preparing' });
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setJson({ status: 'preparing' });
    setError(false);
    void (async () => {
      try {
        await flush();
        const bundle = await projects.bundle(project.id);
        if (!bundle) throw new Error(`Project ${project.id} not found`);
        const now = new Date();
        const file = await toChalkNotesFile(bundle, now);
        const out = new File([serializeFile(file)], exportFileName(bundle.project, now), { type: FILE_MIME });
        if (!cancelled) setJson({ status: 'ready', file: out });
      } catch (err) {
        console.error('Export failed', err);
        if (!cancelled) setJson({ status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
    // The sheet covers the canvas: the project cannot change while it is open.
  }, [open]);

  const share = (file: File) => {
    shareFile(file, project.meta.name).catch((err: unknown) => {
      console.error('Share failed', err);
      setError(true);
    });
  };

  return (
    <BottomSheet open={open} title={t.io.exportTitle} onClose={onClose}>
      <div className="flex flex-col gap-4 pt-1">
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-panel-2 p-3" aria-label={t.io.backup}>
          <h3 className="text-lg font-semibold">{t.io.backup}</h3>
          <p className="text-sm text-muted">{t.io.backupHint}</p>
          {json.status === 'preparing' && (
            <p role="status" className="min-h-12 content-center text-base">
              {t.io.preparing}
            </p>
          )}
          {json.status === 'error' && (
            <p role="alert" className="text-base font-semibold text-danger">
              {t.io.prepareError}
            </p>
          )}
          {json.status === 'ready' && (
            <>
              <p className="truncate text-sm text-muted" data-testid="export-file-name">
                {json.file.name} · {formatSize(json.file.size)}
              </p>
              <div className={`grid gap-2 ${canShareFile(json.file) ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {canShareFile(json.file) && (
                  <Button variant="primary" onClick={() => share(json.file)}>
                    <ShareIcon />
                    {t.io.share}
                  </Button>
                )}
                <Button onClick={() => downloadFile(json.file)}>
                  <DownloadIcon />
                  {t.io.download}
                </Button>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="text-base font-semibold text-danger">
              {t.errors.generic}
            </p>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
