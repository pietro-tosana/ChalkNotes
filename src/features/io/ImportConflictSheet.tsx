// SPDX-License-Identifier: AGPL-3.0-only
import { dateLocale, t } from '../../i18n';
import type { Project } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import type { ParsedFile } from './projectFile';

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString(dateLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

interface Props {
  conflict: { file: ParsedFile; existing: Project } | null;
  onReplace: () => void;
  onKeepBoth: () => void;
  onClose: () => void;
}

/** Shown when an imported file has the ID of a project already on the device. */
export function ImportConflictSheet({ conflict, onReplace, onKeepBoth, onClose }: Props) {
  const name = conflict?.existing.meta.name ?? '';
  return (
    <BottomSheet
      open={!!conflict}
      title={t.io.conflictTitle}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2 pb-3">
          <Button variant="primary" block onClick={onKeepBoth}>
            {t.io.keepBoth}
          </Button>
          <Button variant="danger" block onClick={onReplace}>
            {t.io.replace}
          </Button>
          <Button variant="ghost" block onClick={onClose}>
            {t.io.cancel}
          </Button>
        </div>
      }
    >
      {conflict && (
        <div className="flex flex-col gap-3 pt-1">
          <p className="text-base">{t.io.conflict(name)}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl border border-line bg-paper p-3 text-sm">
            <dt className="font-semibold">{t.io.inFile}</dt>
            <dd>{t.io.modified(dateTime(conflict.file.project.updatedAt))}</dd>
            <dt className="font-semibold">{t.io.onDevice}</dt>
            <dd>{t.io.modified(dateTime(conflict.existing.updatedAt))}</dd>
          </dl>
          <p className="text-sm text-muted">
            <strong className="text-fg">{t.io.keepBoth}:</strong> {t.io.keepBothHint(t.io.copyName(conflict.file.project.meta.name))}
          </p>
          <p className="text-sm text-muted">
            <strong className="text-fg">{t.io.replace}:</strong> {t.io.replaceHint}
          </p>
        </div>
      )}
    </BottomSheet>
  );
}
