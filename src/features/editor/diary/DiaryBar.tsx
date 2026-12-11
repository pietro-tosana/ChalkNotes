import { useState } from 'react';
import { activeBeta } from '../../../model/edit';
import { addAttempt, dayKey, sessionOfDay } from '../../../model/log';
import type { Project } from '../../../model/types';
import { t } from '../../../i18n/it';
import { useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { Button, IconButton } from '../../../ui/Button';
import { CloseIcon, ListIcon } from '../../../ui/icons';
import { HistorySheet } from './HistorySheet';
import { attemptText } from './summary';

/**
 * Bottom bar of the attempt log (replaces the toolbar). Two big buttons for the
 * two outcomes: a send is logged with one tap, a fall asks for the hold on the
 * wall and then for the reason.
 */
export function DiaryBar({ project }: { project: Project }) {
  const diary = useUi((s) => s.diary);
  const setDiary = useUi((s) => s.setDiary);
  const edit = useDocument((s) => s.edit);
  const today = sessionOfDay(project, dayKey(new Date()));
  const attempts = today?.attempts ?? [];
  const last = attempts[attempts.length - 1];
  const picking = diary?.step === 'pick';
  const [history, setHistory] = useState(false);

  const send = () => {
    const betaId = activeBeta(project).id;
    edit((p) => addAttempt(p, { result: 'send', betaId }));
  };

  return (
    <nav className="pb-safe flex flex-col gap-2 border-t border-line bg-panel px-2 pt-2" aria-label={t.log.label}>
      <div className="min-h-12 px-2" aria-live="polite" data-testid="diary-status">
        {picking ? (
          <p className="py-3 text-lg font-bold text-accent">{t.log.pickHint}</p>
        ) : (
          <>
            <p className="text-lg font-bold">
              {t.log.today} · {t.log.count(attempts.length)}
            </p>
            <p className="truncate text-base font-semibold text-muted">
              {last ? `${t.log.attempt(attempts.length)}: ${attemptText(project, last)}` : t.log.empty}
            </p>
          </>
        )}
      </div>

      {picking ? (
        <div className="grid grid-cols-2 gap-1.5">
          <Button onClick={() => setDiary({ step: 'idle' })} className="min-h-12">
            {t.log.cancel}
          </Button>
          <Button onClick={() => setDiary({ step: 'details' })} className="min-h-12">
            {t.log.noHold}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <IconButton label={t.log.exit} onClick={() => setDiary(null)} className="border-2 border-line bg-panel-2">
            <CloseIcon />
          </IconButton>
          <IconButton label={t.log.history} onClick={() => setHistory(true)} className="border-2 border-line bg-panel-2">
            <ListIcon />
          </IconButton>
          <Button variant="danger" onClick={() => setDiary({ step: 'pick' })} className="min-h-12 flex-1 text-base">
            {t.log.fall}
          </Button>
          <Button variant="primary" onClick={send} className="min-h-12 flex-1 text-base">
            {t.log.send[project.meta.style]}
          </Button>
        </div>
      )}
      <HistorySheet open={history} onClose={() => setHistory(false)} project={project} />
    </nav>
  );
}
