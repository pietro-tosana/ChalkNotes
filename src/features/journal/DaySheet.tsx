// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { t } from '../../i18n';
import { sessionOfDay } from '../../model/log';
import type { Project } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { DayField, shortDay } from '../../ui/DayField';

/**
 * Changes the date of a whole diary day. Nothing moves until the button is tapped: a phone calendar
 * reports every day touched on the way, and two days made one cannot be told apart again.
 */
export function DaySheet({
  project,
  day,
  onClose,
  onMove,
}: {
  project: Project;
  day: string;
  onClose: () => void;
  onMove: (to: string) => void;
}) {
  const [to, setTo] = useState(day);
  const merges = to !== day && !!sessionOfDay(project, to);
  return (
    <BottomSheet
      open
      title={t.journal.changeDate}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={to === day} onClick={() => onMove(to)} className="min-h-12 text-base">
          {t.journal.moveDay}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[16px] font-semibold">{t.journal.attemptDay}</span>
          <DayField label={t.journal.attemptDay} value={to} todayLabel={t.journal.today} onChange={setTo} />
        </div>
        <p className="text-[14px] text-muted">{t.journal.dayHint}</p>
        {merges && (
          <p role="status" className="rounded-xl bg-rust-soft px-3 py-2 text-[14px] font-semibold text-rust">
            {t.journal.dayMerge(shortDay(to))}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
