// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { projects } from '../../db/projects';
import { t } from '../../i18n';
import type { Project, ProjectCover } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { CoverField } from './CoverField';

/**
 * ⋯ → Change preview: the project's picture on its own (drawing, photo or emoji), one sheet deep.
 * Saving writes only `meta.cover` onto the stored project.
 */
export function CoverSheet({ project, onDone, onClose }: { project: Project; onDone: () => void; onClose: () => void }) {
  const [cover, setCover] = useState<ProjectCover | undefined>(project.meta.cover);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await projects.mutate(project.id, (p) => {
        const { cover: _old, ...meta } = p.meta;
        void _old;
        return { ...p, meta: cover ? { ...meta, cover } : meta };
      });
      onDone();
    } catch (err) {
      console.error('Cover save failed', err);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open
      title={t.actions.cover}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={busy} onClick={() => void save()}>
          {t.form.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-2 pb-1">
        <CoverField value={cover} onChange={setCover} />
        {failed && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t.errors.generic}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
