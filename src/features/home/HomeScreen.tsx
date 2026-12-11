import { useLiveQuery } from 'dexie-react-hooks';
import { navigate } from '../../app/router';
import { uiState } from '../../db/uiState';
import { t } from '../../i18n';
import { attemptCount, logStats } from '../../model/log';
import { monthKey, projectStatus, recentSessions, totals } from '../../model/overview';
import type { ID, Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { Button, IconButton } from '../../ui/Button';
import { BookIcon, ChevronRightIcon, PlusIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Stat } from '../../ui/Stat';
import { attemptText, dayLabel } from '../editor/diary/summary';
import { GradeChip, metaLine, MoreButton, SentChip, Thumb } from '../library/ProjectCard';

/** Home: what to pick up again, the latest climbing days and this month's numbers. */
export function HomeScreen({ list, thumbs }: { list: Project[]; thumbs: Map<ID, string> }) {
  const name = useLiveQuery(() => uiState.getProfileName(), []);
  const openSheet = useLibraryUi((s) => s.openSheet);
  const current = list[0];
  const recent = recentSessions(list, 5);
  const month = totals(list, monthKey(new Date()));

  return (
    <>
      <ScreenHeader kicker={t.appName} title={name ? t.home.helloName(name) : t.home.hello} />

      <div className="flex flex-col gap-6 px-4 pt-1 pb-4">
        {current ? (
          <section>
            <SectionTitle>{t.home.continue}</SectionTitle>
            <ContinueCard project={current} thumbUrl={thumbs.get(current.id)} />
          </section>
        ) : (
          <div className="mx-auto mt-10 max-w-sm px-4 text-center">
            <p className="font-hand text-2xl font-bold">{t.library.empty}</p>
            <p className="mt-1 font-type text-[15px] text-muted">{t.library.emptyHint}</p>
          </div>
        )}

        <Button variant="primary" block onClick={() => openSheet({ mode: 'create' })}>
          <PlusIcon />
          {t.library.newProject}
        </Button>

        {list.length > 0 && (
          <section>
            <SectionTitle>{t.home.month}</SectionTitle>
            <div className="grid grid-cols-3">
              <Stat label={t.home.days} value={month.days} />
              <Stat label={t.home.attempts} value={month.attempts} />
              <Stat label={t.home.sends} value={month.sent} />
            </div>
          </section>
        )}

        {list.length > 0 && (
          <section>
            <SectionTitle>{t.home.recent}</SectionTitle>
            {recent.length === 0 ? (
              <p className="font-type text-[14px] text-muted">{t.home.noSessions}</p>
            ) : (
              <ul className="flex flex-col" aria-label={t.home.recent}>
                {recent.map(({ project, session }) => {
                  const last = session.attempts[session.attempts.length - 1];
                  return (
                    <li key={session.id} className="border-b border-dashed border-fg/50">
                      <button
                        type="button"
                        onClick={() => navigate.journal(project.id)}
                        className="flex min-h-11 w-full items-center gap-3 py-2 text-left active:bg-panel-2"
                      >
                        <span className="w-16 shrink-0 font-type text-[13px] text-muted first-letter:uppercase">
                          {dayLabel(session.day)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-hand text-[19px] leading-tight font-bold">{project.meta.name}</span>
                          <span className="block truncate font-type text-[13px] text-muted">
                            {last ? t.home.session(session.attempts.length, attemptText(project, last)) : session.note}
                          </span>
                        </span>
                        <ChevronRightIcon className="size-4 shrink-0 text-fg" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}

function ContinueCard({ project: p, thumbUrl }: { project: Project; thumbUrl?: string }) {
  const stats = logStats(p);
  const attempts = attemptCount(p);
  const line =
    projectStatus(p) === 'sent' && stats.firstSendDay
      ? `${t.log.sentOn[p.meta.style]} ${dayLabel(stats.firstSendDay)}`
      : [attempts > 0 && t.library.attempts(attempts), stats.highPoint && `${t.log.highPoint.toLowerCase()} ${t.log.moveN(stats.highPoint)}`]
          .filter(Boolean)
          .join(' · ');
  return (
    <div className="flex gap-3 pt-2" data-testid="continue">
      <button type="button" onClick={() => navigate.editor(p.id)} className="flex min-w-0 flex-1 gap-3 text-left" aria-label={`${t.home.open} ${p.meta.name}`}>
        <Thumb url={thumbUrl} taped className="h-28 w-[84px]" />
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 pl-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-hand text-[28px] leading-tight font-bold">{p.meta.name}</span>
            <GradeChip grade={p.meta.grade} />
            {projectStatus(p) === 'sent' && <SentChip />}
          </span>
          <span className="truncate font-type text-[14px] text-muted">{metaLine(p)}</span>
          {line && <span className="truncate font-note text-[22px] leading-tight text-limb-l">{line}</span>}
        </span>
      </button>
      <div className="flex flex-col">
        <MoreButton project={p} />
        <IconButton label={`${t.journal.title} ${p.meta.name}`} className="text-muted" onClick={() => navigate.journal(p.id)}>
          <BookIcon />
        </IconButton>
      </div>
    </div>
  );
}
