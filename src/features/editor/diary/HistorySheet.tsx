import { useEffect, useState } from 'react';
import { NOTE_MAX } from '../../../model/edit';
import { deleteAttempt, FALL_REASONS, logStats, updateAttempt } from '../../../model/log';
import type { Attempt, Project } from '../../../model/types';
import { t } from '../../../i18n/it';
import { beginBatch, endBatch, useDocument } from '../../../store/documentStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { TrashIcon } from '../../../ui/icons';
import { attemptText, dayLabel, timeLabel } from './summary';

/**
 * Sessions by day (newest first) with the project's numbers on top. An attempt
 * opens in place to fix its reason or note, or to delete it: still one sheet deep.
 */
export function HistorySheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const stats = logStats(project);
  const style = project.meta.style;
  // A note being typed is one undo step; close it even if the sheet goes away without a blur.
  useEffect(() => {
    if (!open) {
      endBatch();
      setExpanded(null);
    }
    return endBatch;
  }, [open]);

  return (
    <BottomSheet open={open} title={t.log.historyTitle} onClose={onClose}>
      {stats.attempts === 0 ? (
        <p className="py-4 text-base text-muted">{t.log.noHistory}</p>
      ) : (
        <div className="flex flex-col gap-5 pt-1">
          <section className="grid grid-cols-2 gap-2" data-testid="log-stats">
            <Tile label={t.log.attempts} value={String(stats.attempts)} hint={t.log.inSessions(stats.sessions)} />
            <Tile
              label={t.log.sentOn[style]}
              value={stats.firstSendDay ? dayLabel(stats.firstSendDay) : t.log.notYet}
            />
            <Tile label={t.log.highPoint} value={stats.highPoint ? t.log.moveN(stats.highPoint) : '—'} />
            <Tile
              label={t.log.crux}
              value={stats.crux ? t.log.moveN(stats.crux.move) : '—'}
              hint={stats.crux && t.log.falls(stats.crux.falls)}
            />
            {stats.reasons.length > 0 && (
              <p className="col-span-2 text-base">
                <span className="font-semibold">{t.log.reasonsLine}: </span>
                {stats.reasons.map((r) => `${t.log.reasons[r.reason]} ${r.count}`).join(' · ')}
              </p>
            )}
          </section>

          {[...project.sessions].reverse().map((s) => (
            <section key={s.id} className="flex flex-col gap-2">
              <h3 className="text-base font-bold first-letter:uppercase">
                {dayLabel(s.day)} · {t.log.count(s.attempts.length)}
              </h3>
              <ul className="flex flex-col gap-2">
                {s.attempts.map((a, i) => (
                  <AttemptRow
                    key={a.id}
                    project={project}
                    attempt={a}
                    n={i + 1}
                    open={expanded === a.id}
                    onToggle={() => setExpanded(expanded === a.id ? null : a.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string | false }) {
  return (
    <div className="rounded-xl border-2 border-line bg-panel-2 px-3 py-2">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="text-lg font-bold">{value}</p>
      {hint && <p className="text-sm font-semibold text-muted">{hint}</p>}
    </div>
  );
}

function AttemptRow({
  project,
  attempt: a,
  n,
  open,
  onToggle,
}: {
  project: Project;
  attempt: Attempt;
  n: number;
  open: boolean;
  onToggle: () => void;
}) {
  const edit = useDocument((s) => s.edit);
  const fall = a.result === 'fall';
  return (
    <li className={`rounded-xl border-2 bg-panel-2 ${open ? 'border-accent' : 'border-line'}`}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full flex-col px-3 py-2 text-left">
        <span className="text-sm font-semibold text-muted">
          {t.log.attempt(n)} · {timeLabel(a.at)}
        </span>
        <span className={`text-base font-semibold ${fall ? 'text-chalk' : 'text-accent'}`}>{attemptText(project, a)}</span>
        {a.note && !open && <span className="text-base text-muted">{a.note}</span>}
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          {fall && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.log.reason}>
              {FALL_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={a.reason === r}
                  onClick={() => edit((p) => updateAttempt(p, a.id, { reason: a.reason === r ? undefined : r }))}
                  className={`min-h-11 rounded-xl border-2 px-1 text-[15px] font-semibold ${
                    a.reason === r ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-panel text-chalk'
                  }`}
                >
                  {t.log.reasons[r]}
                </button>
              ))}
            </div>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-base font-semibold">{t.log.note}</span>
            <textarea
              rows={2}
              maxLength={NOTE_MAX}
              value={a.note ?? ''}
              placeholder={t.log.notePlaceholder}
              className="rounded-xl border-2 border-line bg-ink p-3 text-chalk placeholder:text-muted"
              onFocus={beginBatch}
              onBlur={endBatch}
              onChange={(e) => edit((p) => updateAttempt(p, a.id, { note: e.target.value }))}
            />
          </label>
          <Button variant="danger" onClick={() => edit((p) => deleteAttempt(p, a.id))}>
            <TrashIcon />
            {t.log.deleteAttempt}
          </Button>
        </div>
      )}
    </li>
  );
}
