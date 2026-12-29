// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode } from 'react';
import { projects } from '../../db/projects';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { DownloadIcon, ShareIcon } from '../../ui/icons';
import { LinkSection } from './LinkSection';
import { exportFileName, FILE_MIME, serializeFile, toChalkNotesFile } from './projectFile';
import { rockOf } from '../editor/canvas/palette';
import { renderSnapshot } from './snapshot';
import { canShareFile, downloadFile, shareFile } from './share';

type Prepared = { status: 'preparing' } | { status: 'ready'; file: File } | { status: 'error' };

interface Props {
  open: boolean;
  onClose: () => void;
  project: Project;
  /** Writes pending edits, so the file is exactly what is stored. */
  flush: () => Promise<void>;
  /** Only one of the three: the link of the beta, its image or the backup (a project's ⋯ menu). Default: all. */
  only?: 'link' | 'png' | 'json';
}

/**
 * Export sheet. The file is built as soon as the sheet opens, so that the share
 * button can call navigator.share synchronously inside the tap (iOS requires it).
 */
export function ExportSheet({ open, onClose, project, flush, only }: Props) {
  const wantLink = !only || only === 'link';
  const wantPng = !only || only === 'png';
  const wantJson = !only || only === 'json';
  const [json, setJson] = useState<Prepared>({ status: 'preparing' });
  const [png, setPng] = useState<Prepared>({ status: 'preparing' });
  const [error, setError] = useState(false);
  /** The stored project once flushed (the image is drawn from it), or the open one if that failed. */
  const [source, setSource] = useState<Project | null>(null);
  /** The rock texture of the blueprint in the image: on by default, the climber can leave it out. */
  const [withRock, setWithRock] = useState(true);
  const hasRock = !!rockOf(project.background);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setJson({ status: 'preparing' });
    setPng({ status: 'preparing' });
    setSource(null);
    setError(false);
    void (async () => {
      const now = new Date();
      let stored: Project | undefined;
      try {
        await flush();
        const bundle = await projects.bundle(project.id);
        if (!bundle) throw new Error(`Project ${project.id} not found`);
        stored = bundle.project;
        if (wantJson) {
          const file = await toChalkNotesFile(bundle, now);
          const out = new File([serializeFile(file)], exportFileName(stored, now), { type: FILE_MIME });
          if (!cancelled) setJson({ status: 'ready', file: out });
        }
      } catch (err) {
        console.error('Export failed', err);
        if (!cancelled) setJson({ status: 'error' });
      }
      if (!cancelled) setSource(stored ?? project);
    })();
    return () => {
      cancelled = true;
    };
    // The sheet covers the canvas: the project cannot change while it is open.
  }, [open]);

  useEffect(() => {
    if (!open || !wantPng || !source) return;
    let cancelled = false;
    setPng({ status: 'preparing' });
    void (async () => {
      try {
        const blob = await renderSnapshot(withRock ? source : withoutRock(source), PNG_OPTIONS);
        const out = new File([blob], exportFileName(source, new Date(), '.png'), { type: 'image/png' });
        if (!cancelled) setPng({ status: 'ready', file: out });
      } catch (err) {
        console.error('PNG export failed', err);
        if (!cancelled) setPng({ status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, wantPng, source, withRock]);

  const share = (file: File) => {
    shareFile(file, project.meta.name).catch((err: unknown) => {
      console.error('Share failed', err);
      setError(true);
    });
  };

  return (
    <BottomSheet open={open} title={only === 'link' ? t.actions.shareLink : only === 'png' ? t.actions.share : only === 'json' ? t.actions.export : t.io.exportTitle} onClose={onClose}>
      <div className="flex flex-col gap-4 pt-1">
        {wantLink && <LinkSection project={source} />}
        {wantPng && (
          <ExportSection title={t.io.image} hint={t.io.imageHint} prepared={png} testId="png" onShare={share}>
            {hasRock && (
              <label className="flex min-h-11 items-center justify-between gap-3 text-[15px] font-semibold">
                {t.io.rockInImage}
                <input
                  type="checkbox"
                  role="switch"
                  className="size-7 accent-accent"
                  checked={withRock}
                  onChange={(e) => setWithRock(e.target.checked)}
                />
              </label>
            )}
          </ExportSection>
        )}
        {wantJson && <ExportSection title={t.io.backup} hint={t.io.backupHint} prepared={json} testId="json" onShare={share} />}
        {error && (
          <p role="alert" className="text-base font-semibold text-danger">
            {t.errors.generic}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}

function ExportSection({
  title,
  hint,
  prepared,
  testId,
  onShare,
  children,
}: {
  title: string;
  hint: string;
  prepared: Prepared;
  testId: string;
  onShare: (file: File) => void;
  /** Options of this file, between the hint and the file. */
  children?: ReactNode;
}) {
  const shareable = prepared.status === 'ready' && canShareFile(prepared.file);
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-3" aria-label={title}>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-sm text-muted">{hint}</p>
      {children}
      {prepared.status === 'preparing' && (
        <p role="status" className="min-h-11 content-center text-base">
          {t.io.preparing}
        </p>
      )}
      {prepared.status === 'error' && (
        <p role="alert" className="text-base font-semibold text-danger">
          {t.io.prepareError}
        </p>
      )}
      {prepared.status === 'ready' && (
        <>
          <p className="truncate text-sm text-muted" data-testid={`export-${testId}-name`}>
            {prepared.file.name} · {formatSize(prepared.file.size)}
          </p>
          <div className={`grid gap-2 ${shareable ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {shareable && (
              <Button variant="primary" onClick={() => onShare(prepared.file)}>
                <ShareIcon />
                {t.io.share}
              </Button>
            )}
            <Button onClick={() => downloadFile(prepared.file)}>
              <DownloadIcon />
              {t.io.download}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** Nodes at full size (600 CSS px wide) rendered 3× for a sharp image. */
// The shared image is a light sheet whatever the app's theme: it reads well anywhere and prints.
const PNG_OPTIONS = { layoutWidth: 600, outputWidth: 1800, line: true, caption: true, theme: 'light' } as const;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The same project on plain paper: the image without the rock tint and texture. */
function withoutRock(p: Project): Project {
  const { rock: _rock, ...blueprint } = p.background.blueprint;
  return { ...p, background: { ...p.background, blueprint } };
}
