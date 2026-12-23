// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { navigate } from '../../app/router';
import { uiState } from '../../db/uiState';
import { dateLocale, t } from '../../i18n';
import { attemptCount, logStats } from '../../model/log';
import { monthKey, projectStatus, recentSessions, totals } from '../../model/overview';
import type { ID, Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { Button, IconButton } from '../../ui/Button';
import { DayBadge } from '../../ui/DayBadge';
import { BookIcon, ChevronRightIcon, DownloadIcon, PlusIcon, WallIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Stat } from '../../ui/Stat';
import { attemptText, dayLabel } from '../editor/diary/summary';
import { startImport } from '../library/LibrarySheets';
import { GradeChip, metaLine, MoreButton, progressOf, ProgressBar, SentChip } from '../library/ProjectCard';
import { ProjectPicture } from '../library/Cover';

/**
 * Home: what to pick up again (one tap to the wall or the diary), this month's numbers and the latest days.
 * Its floating + opens the same add sheet as the + of My projects (new project or import a backup).
 */
export function HomeScreen({ list, thumbs }: { list: Project[]; thumbs: Map<ID, string> }) {
  const name = useLiveQuery(() => uiState.getProfileName(), []);
  const openSheet = useLibraryUi((s) => s.openSheet);
  const current = list[0];
  const recent = recentSessions(list, 5);
  const month = totals(list, monthKey(new Date()));
  const today = new Date().toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'long' });

  return (
    <div className="relative">
      <Contours />
      <ScreenHeader kicker={today} title={name ? t.home.helloName(name) : t.home.hello} />

      <div className="relative flex flex-col gap-5 px-4 pt-2 pb-28">
        {current ? (
          <section>
            <SectionTitle>{t.home.continue}</SectionTitle>
            <ContinueCard project={current} thumbUrl={thumbs.get(current.id)} />
          </section>
        ) : (
          <div className="mx-auto mt-8 flex max-w-sm flex-col items-center gap-4 px-4 text-center">
            <div>
              <p className="font-serif text-2xl font-semibold">{t.library.empty}</p>
              <p className="mt-1 text-[15px] text-muted">{t.library.emptyHint}</p>
            </div>
            <Button variant="primary" block onClick={() => openSheet({ mode: 'create' })}>
              <PlusIcon />
              {t.library.newProject}
            </Button>
            <Button block onClick={startImport}>
              <DownloadIcon />
              {t.io.import}
            </Button>
          </div>
        )}

        {list.length > 0 && (
          <section>
            <SectionTitle>{t.home.month}</SectionTitle>
            <div className="grid grid-cols-3 gap-2">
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
              <p className="px-1 text-[14px] text-muted">{t.home.noSessions}</p>
            ) : (
              <ul className="card flex flex-col overflow-hidden" aria-label={t.home.recent}>
                {recent.map(({ project, session }) => {
                  const last = session.attempts[session.attempts.length - 1];
                  return (
                    <li key={session.id} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => navigate.journal(project.id)}
                        className="flex min-h-11 w-full items-center gap-3 px-3 py-2.5 text-left active:bg-panel-2"
                      >
                        <DayBadge day={session.day} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[16px] font-semibold">{project.meta.name}</span>
                          <span className="block truncate text-[13px] text-muted">
                            {last ? t.home.session(session.attempts.length, attemptText(project, last)) : (session.note ?? (session.voiceNotes?.length ? t.voice.count(session.voiceNotes.length) : ''))}
                          </span>
                        </span>
                        <ChevronRightIcon className="size-4 shrink-0 text-muted" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>

      {list.length > 0 && (
        <IconButton
          label={t.library.add}
          data-tour="add"
          onClick={() => openSheet({ mode: 'add' })}
          className="fixed right-4 bottom-[calc(max(env(safe-area-inset-bottom),0.25rem)+4.5rem)] z-10 size-14! rounded-2xl bg-accent text-on-accent! shadow-[0_4px_12px_rgb(47_93_70/0.35)] active:brightness-90 [&>svg]:size-7!"
        >
          <PlusIcon />
        </IconButton>
      )}
    </div>
  );
}

/** Faint topographic contour lines behind the greeting: the mountains, quietly. */
function Contours() {
  return (
    <svg className="pointer-events-none absolute top-0 right-0 h-52 w-full" viewBox="0 0 390 210" preserveAspectRatio="xMaxYMin slice" fill="none" aria-hidden>
      <g stroke="var(--color-accent)" strokeOpacity="0.14" strokeWidth="1.2" transform="rotate(-14 320 30)">
        {[40, 66, 92, 118, 144, 170, 196].map((r) => (
          <ellipse key={r} cx="320" cy="30" rx={r * 1.5} ry={r} />
        ))}
      </g>
    </svg>
  );
}

function ContinueCard({ project: p, thumbUrl }: { project: Project; thumbUrl?: string }) {
  const stats = logStats(p);
  const attempts = attemptCount(p);
  const sent = projectStatus(p) === 'sent';
  const progress = progressOf(p);
  const line =
    sent && stats.firstSendDay
      ? `${t.log.sentOn[p.meta.style]} ${dayLabel(stats.firstSendDay)}`
      : attempts > 0
        ? t.library.attempts(attempts)
        : '';
  return (
    <div className="card" data-testid="continue" data-tour="continue">
      <div className="flex gap-3 p-3">
        <button type="button" onClick={() => navigate.editor(p.id)} className="flex min-w-0 flex-1 gap-3 text-left" aria-label={`${t.home.open} ${p.meta.name}`}>
          <ProjectPicture project={p} thumbUrl={thumbUrl} className="h-[106px] w-[84px]" size="md" />
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-serif text-[23px] leading-tight font-semibold">{p.meta.name}</span>
              <GradeChip grade={p.meta.grade} />
            </span>
            <span className="truncate text-[14px] text-muted">{metaLine(p)}</span>
            {sent ? (
              <span className="mt-1.5">
                <SentChip />
              </span>
            ) : (
              progress && (
                <span className="mt-2 flex items-center gap-2">
                  <ProgressBar ratio={progress.ratio} className="flex-1" />
                  <span className="text-[13px] font-semibold text-rust">{t.log.moveN(progress.high)}/{progress.last}</span>
                </span>
              )
            )}
            {line && <span className="mt-1 truncate text-[13px] text-muted">{line}</span>}
          </span>
        </button>
        <MoreButton project={p} />
      </div>
      <div className="grid grid-cols-2 gap-2 px-3 pb-3">
        <Button variant="primary" onClick={() => navigate.editor(p.id)}>
          <WallIcon />
          {t.journal.openWall}
        </Button>
        <Button aria-label={`${t.journal.title} ${p.meta.name}`} onClick={() => navigate.journal(p.id)}>
          <BookIcon />
          {t.journal.title}
        </Button>
      </div>
    </div>
  );
}
