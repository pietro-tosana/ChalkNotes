// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { activeBeta, NOTE_MAX } from '../../../model/edit';
import { addAttempt, atDay, FALL_REASONS } from '../../../model/log';
import { lastMove } from '../../../model/sequence';
import type { FallReason, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { Stepper } from '../../../ui/Stepper';

/**
 * Details of a fall, after the hold was picked (or skipped): reason and note.
 * Kept as a local draft and saved in one edit, so one attempt is one undo step.
 */
export function FallSheet({ project }: { project: Project }) {
  const diary = useUi((s) => s.diary);
  const setDiary = useUi((s) => s.setDiary);
  const edit = useDocument((s) => s.edit);
  const diaryDay = useUi((s) => s.diaryDay);
  const open = diary?.step === 'details';
  const nodeId = open ? diary.nodeId : undefined;
  const beta = activeBeta(project);
  const node = nodeId ? beta.nodes.find((n) => n.id === nodeId) : undefined;

  const [reason, setReason] = useState<FallReason | undefined>();
  const [note, setNote] = useState('');
  const [move, setMove] = useState(0);
  useEffect(() => {
    if (!open) return;
    setReason(undefined);
    setNote('');
    setMove(0);
  }, [open, nodeId]);

  const close = () => setDiary({ step: 'idle' });
  const save = () => {
    const fellAtMove = node?.move ?? (move || undefined);
    edit((p) =>
      addAttempt(p, { result: 'fall', betaId: beta.id, fellAtNodeId: node?.id, fellAtMove, reason, note }, atDay(diaryDay)),
    );
    close();
  };

  return (
    <BottomSheet
      open={open}
      title={t.log.fallTitle(node?.move ?? (move || undefined))}
      onClose={close}
      footer={
        <Button variant="primary" block onClick={save} className="min-h-12 text-base">
          {t.log.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        {!node && lastMove(beta) > 0 && (
          <Stepper
            label={t.log.move}
            value={move}
            min={0}
            max={lastMove(beta)}
            minText={t.item.moveNone}
            decreaseLabel={t.item.decrease}
            increaseLabel={t.item.increase}
            onChange={(m) => setMove(Math.min(m, lastMove(beta)))}
          />
        )}
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-muted">{t.log.reason}</h3>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.log.reason}>
            {FALL_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(reason === r ? undefined : r)}
                className={`min-h-11 rounded-xl border-2 px-1 text-[15px] font-semibold ${
                  reason === r ? 'border-accent bg-accent text-on-accent' : 'border-line bg-panel text-fg'
                }`}
              >
                {t.log.reasons[r]}
              </button>
            ))}
          </div>
        </section>
        <label className="flex flex-col gap-1">
          <span className="flex justify-between text-[13px] font-semibold text-muted">
            {t.log.note}
            <span className="text-sm text-muted tabular-nums">
              {note.length}/{NOTE_MAX}
            </span>
          </span>
          <textarea
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            placeholder={t.log.notePlaceholder}
            className="rounded-xl border border-line bg-paper p-3 text-fg placeholder:text-muted"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
    </BottomSheet>
  );
}
