// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { activeBeta, NOTE_MAX } from '../../../model/edit';
import { addAttempt, atDay, type FallCauses } from '../../../model/log';
import { lastMove } from '../../../model/sequence';
import type { Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { Stepper } from '../../../ui/Stepper';
import { nameReason, ReasonPicker } from './ReasonPicker';

/**
 * Details of a fall, after the hold was picked (or skipped): reasons and note.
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

  const [causes, setCauses] = useState<FallCauses>({});
  const [ownText, setOwnText] = useState('');
  const [note, setNote] = useState('');
  const [move, setMove] = useState(0);
  useEffect(() => {
    if (!open) return;
    setCauses({});
    setOwnText('');
    setNote('');
    setMove(0);
  }, [open, nodeId]);

  const close = () => setDiary({ step: 'idle' });
  const save = () => {
    const fellAtMove = node?.move ?? (move || undefined);
    // A reason typed but not added yet counts too.
    const why = nameReason(causes, ownText);
    edit((p) =>
      addAttempt(p, { result: 'fall', betaId: beta.id, fellAtNodeId: node?.id, fellAtMove, ...why, note }, atDay(diaryDay)),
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
        <ReasonPicker project={project} value={causes} onChange={setCauses} text={ownText} onText={setOwnText} />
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
