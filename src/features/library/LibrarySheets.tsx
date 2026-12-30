// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { COMMUNITY_ON } from '../../community/api';
import { communityDb } from '../../db/community';
import { images } from '../../db/images';
import { projects, type ImportMode } from '../../db/projects';
import { t } from '../../i18n';
import { recentPlaces } from '../../catalog/catalog';
import { areaOf, cragOf, distinctTags } from '../../model/overview';
import type { Project, ProjectMeta } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, IconButton } from '../../ui/Button';
import { BookIcon, CloseIcon, CopyIcon, CoverIcon, DownloadIcon, GlobeIcon, ImageIcon, LinkIcon, PencilIcon, PlusIcon, ShareIcon, TrashIcon } from '../../ui/icons';
import { PublishSheet } from '../community/PublishSheet';
import { ExportSheet } from '../io/ExportSheet';
import { ImportConflictSheet } from '../io/ImportConflictSheet';
import { findBetaPayload } from '../io/betaLink';
import { FILE_MIME, parseChalkNotesFile, ProjectFileError, type ParsedFile } from '../io/projectFile';
import { CoverSheet } from './CoverSheet';
import { ProjectForm } from './ProjectForm';

type Conflict = { file: ParsedFile; existing: Project } | null;

/** The hidden file input lives here; any tab can open the picker inside its own tap. */
let importInput: HTMLInputElement | null = null;
export function startImport() {
  importInput?.click();
}

const noFlush = async () => {};

const collectMedia = () =>
  images.collectGarbage().catch((err: unknown) => {
    console.error('Media cleanup failed', err);
  });

/**
 * Every sheet of the tab screens (add, project form, ⋯ actions, export, delete),
 * plus the backup import. Mounted once by the tab shell.
 */
export function LibrarySheets({ list }: { list: Project[] }) {
  const sheet = useLibraryUi((s) => s.sheet);
  const openSheet = useLibraryUi((s) => s.openSheet);
  const close = useLibraryUi((s) => s.closeSheet);
  const setNotice = useLibraryUi((s) => s.setNotice);

  const knownAreas = useMemo(() => distinctTags(list, areaOf), [list]);
  const knownCrags = useMemo(() => distinctTags(list, cragOf), [list]);
  const recent = useMemo(() => recentPlaces(list), [list]);

  const published = useLiveQuery(() => communityDb.published(), []);

  const [conflict, setConflict] = useState<Conflict>(null);

  const store = async (file: ParsedFile, mode: ImportMode) => {
    const name = mode === 'copy' ? t.io.copyName(file.project.meta.name) : file.project.meta.name;
    const p = await projects.importBundle(file, mode, name);
    setNotice({ kind: 'ok', text: [t.io.imported(p.meta.name), file.photoMissing && t.io.photoMissing, file.mediaMissing && t.io.mediaMissing].filter(Boolean).join(' ') });
  };

  const onImportFile = async (picked: File | undefined) => {
    if (!picked) return;
    setNotice(null);
    try {
      const file = parseChalkNotesFile(await picked.text());
      const existing = await projects.get(file.project.id).catch(() => undefined);
      if (existing) setConflict({ file, existing });
      else await store(file, 'replace');
    } catch (err) {
      console.error('Import failed', err);
      setNotice({ kind: 'error', text: err instanceof ProjectFileError ? err.message : t.errors.generic });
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
      const stored = await projects.updateMeta(sheet.project.id, meta);
      if (sheet.thenPublish) openSheet({ mode: 'publish', project: stored });
      else close();
    } else {
      const p = await projects.create(meta);
      close();
      navigate.editor(p.id);
    }
  };

  /** Closing the picture sheet, saved or not: drops a cover photo replaced, removed or picked and not used. */
  const closeCover = () => {
    close();
    void collectMedia();
  };

  const duplicate = async (p: Project) => {
    close();
    try {
      const copy = await projects.duplicate(p.id, t.io.copyName(p.meta.name));
      setNotice({ kind: 'ok', text: t.actions.duplicated(copy.meta.name) });
    } catch (err) {
      console.error('Duplicate failed', err);
      setNotice({ kind: 'error', text: t.errors.generic });
    }
  };

  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    importInput = fileRef.current;
    return () => {
      importInput = null;
    };
  }, []);

  return (
    <>
      <input
        ref={fileRef}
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

      <BottomSheet open={sheet.mode === 'add'} title={t.library.addTitle} onClose={close}>
        <div className="flex flex-col gap-1">
          <ActionRow icon={<PlusIcon />} label={t.library.newProject} hint={t.library.newProjectHint} onClick={() => openSheet({ mode: 'create' })} />
          <ActionRow
            icon={<DownloadIcon />}
            label={t.io.import}
            hint={t.library.importHint}
            onClick={() => {
              startImport(); // inside the tap: iOS opens the picker only from a user gesture
              close();
            }}
          />
          <ActionRow icon={<LinkIcon />} label={t.shared.paste} hint={t.shared.pasteHint} onClick={() => openSheet({ mode: 'link' })} />
        </div>
      </BottomSheet>

      {sheet.mode === 'link' && <OpenLinkSheet onClose={close} />}

      {sheet.mode === 'menu' && (
        <BottomSheet open title={sheet.project.meta.name} onClose={close}>
          <div className="flex flex-col gap-1">
            <ActionRow
              icon={<BookIcon />}
              label={t.actions.journal}
              onClick={() => {
                close();
                navigate.journal(sheet.project.id);
              }}
            />
            <ActionRow icon={<PencilIcon />} label={t.actions.edit} onClick={() => openSheet({ mode: 'edit', project: sheet.project })} />
            <ActionRow icon={<CoverIcon />} label={t.actions.cover} onClick={() => openSheet({ mode: 'cover', project: sheet.project })} />
            {COMMUNITY_ON && (
              <ActionRow
                icon={<GlobeIcon />}
                label={published?.[sheet.project.id] ? t.community.publish.actionDone : t.community.publish.action}
                onClick={() => openSheet({ mode: 'publish', project: sheet.project })}
              />
            )}
            <ActionRow
              icon={<LinkIcon />}
              label={t.actions.shareLink}
              onClick={() => openSheet({ mode: 'export', project: sheet.project, kind: 'link' })}
            />
            <ActionRow
              icon={<ImageIcon />}
              label={t.actions.share}
              onClick={() => openSheet({ mode: 'export', project: sheet.project, kind: 'png' })}
            />
            <ActionRow
              icon={<ShareIcon />}
              label={t.actions.export}
              onClick={() => openSheet({ mode: 'export', project: sheet.project, kind: 'json' })}
            />
            <ActionRow icon={<CopyIcon />} label={t.actions.duplicate} onClick={() => void duplicate(sheet.project)} />
            <ActionRow
              icon={<TrashIcon />}
              label={t.actions.delete}
              danger
              onClick={() => openSheet({ mode: 'delete', project: sheet.project })}
            />
          </div>
        </BottomSheet>
      )}

      {sheet.mode === 'publish' && <PublishSheet project={sheet.project} onClose={close} />}

      {sheet.mode === 'cover' && <CoverSheet project={sheet.project} onDone={closeCover} onClose={closeCover} />}

      {sheet.mode === 'delete' && (
        <BottomSheet
          open
          title={t.actions.deleteTitle}
          onClose={close}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={close}>{t.actions.cancel}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  const id = sheet.project.id;
                  close();
                  void projects.remove(id).catch((err: unknown) => {
                    console.error('Delete failed', err);
                    setNotice({ kind: 'error', text: t.errors.generic });
                  });
                }}
              >
                {t.actions.confirmDelete}
              </Button>
            </div>
          }
        >
          <p className="pb-1 text-[15px]">{t.actions.deleteText(sheet.project.meta.name)}</p>
        </BottomSheet>
      )}

      {sheet.mode === 'export' && (
        <ExportSheet open onClose={close} project={sheet.project} flush={noFlush} only={sheet.kind} />
      )}

      <ProjectForm
        open={sheet.mode === 'create' || sheet.mode === 'edit'}
        initial={sheet.mode === 'edit' ? sheet.project.meta : undefined}
        place={sheet.mode === 'create' ? sheet.place : undefined}
        pin={sheet.mode === 'create' ? sheet.pin : undefined}
        knownAreas={knownAreas}
        knownCrags={knownCrags}
        recentPlaces={recent}
        onSubmit={onSubmit}
        onClose={close}
      />

      <ImportConflictSheet
        conflict={conflict}
        onReplace={() => void resolveConflict('replace')}
        onKeepBoth={() => void resolveConflict('copy')}
        onClose={() => setConflict(null)}
      />
    </>
  );
}

/** Opens a shared beta from its link, pasted alone or with the message around it. */
function OpenLinkSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const open = () => {
    const payload = findBetaPayload(text);
    if (!payload) return setError(true);
    onClose();
    navigate.shared(payload);
  };
  return (
    <BottomSheet
      open
      title={t.shared.paste}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={!text.trim()} onClick={open}>
          {t.shared.pasteOpen}
        </Button>
      }
    >
      <label className="flex flex-col gap-1 pb-2 text-[15px] font-semibold">
        {t.shared.pasteLabel}
        <textarea
          value={text}
          rows={3}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
          className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 text-[16px] font-normal break-all"
        />
      </label>
      {error && (
        <p role="alert" className="pb-2 text-[15px] font-semibold text-danger">
          {t.shared.pasteError}
        </p>
      )}
    </BottomSheet>
  );
}

function ActionRow({
  icon,
  label,
  hint,
  danger,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-panel-2 [&>svg]:size-[22px] [&>svg]:shrink-0 ${
        danger ? 'text-danger' : 'text-fg'
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1 py-2">
        <span className="block text-[13px] font-semibold text-muted">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
    </button>
  );
}

/** Result of an import or a duplicate, shown over any tab. Errors stay until closed. */
export function NoticeToast() {
  const notice = useLibraryUi((s) => s.notice);
  const setNotice = useLibraryUi((s) => s.setNotice);
  useEffect(() => {
    if (notice?.kind !== 'ok') return;
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [notice, setNotice]);
  if (!notice) return null;
  return (
    <div className="pt-safe pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3">
      <div
        role={notice.kind === 'error' ? 'alert' : 'status'}
        data-testid="notice"
        className={`pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl border bg-panel-2 py-1 pr-1 pl-3 text-sm font-semibold shadow-xl ${
          notice.kind === 'error' ? 'border-danger text-danger' : 'border-line text-fg'
        }`}
      >
        <p className="flex-1">{notice.text}</p>
        <IconButton label={t.library.dismissNotice} onClick={() => setNotice(null)}>
          <CloseIcon />
        </IconButton>
      </div>
    </div>
  );
}
