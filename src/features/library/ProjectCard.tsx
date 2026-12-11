import { navigate } from '../../app/router';
import { dateLocale, t } from '../../i18n';
import { activeBeta } from '../../model/edit';
import { attemptCount, logStats } from '../../model/log';
import { lastMove } from '../../model/sequence';
import { projectStatus } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { IconButton } from '../../ui/Button';
import { MoreIcon } from '../../ui/icons';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });

export function GradeChip({ grade }: { grade?: string }) {
  if (!grade) return null;
  return <span className="shrink-0 rounded-md bg-fg px-1.5 text-[13px] leading-5 font-bold text-panel">{grade}</span>;
}

export function SentChip() {
  return (
    <span className="shrink-0 rounded-full bg-accent-soft px-2 text-[12px] leading-5 font-semibold text-accent">✓ {t.library.sent}</span>
  );
}

/** "Lead · Arco · Massone" (style, area, crag) */
export function metaLine(p: Project): string {
  return [t.style[p.meta.style], p.meta.area, p.meta.crag].filter(Boolean).join(' · ');
}

/** High point against the number of moves (0..1), or null when there is nothing to show yet. */
export function progressOf(p: Project): { high: number; last: number; ratio: number } | null {
  const last = lastMove(activeBeta(p));
  const high = Math.min(logStats(p).highPoint ?? 0, last);
  if (!last || !high) return null;
  return { high, last, ratio: high / last };
}

/** A thin rust bar: how far up the route the climber has got. */
export function ProgressBar({ ratio, className = '' }: { ratio: number; className?: string }) {
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-panel-2 ${className}`} aria-hidden>
      <span className="block h-full rounded-full bg-rust" style={{ width: `${Math.round(ratio * 100)}%` }} />
    </span>
  );
}

/** The wall preview, a small rounded sheet of graph paper. */
export function Thumb({ url, className }: { url?: string; className: string }) {
  return (
    <span className={`shrink-0 overflow-hidden rounded-[10px] border border-line bg-paper ${className}`}>
      {url && <img src={url} alt="" data-testid="thumb" className="size-full object-cover" draggable={false} />}
    </span>
  );
}

export function MoreButton({ project }: { project: Project }) {
  const openSheet = useLibraryUi((s) => s.openSheet);
  return (
    <IconButton
      label={t.library.more(project.meta.name)}
      className="self-center text-muted"
      onClick={() => openSheet({ mode: 'menu', project })}
    >
      <MoreIcon />
    </IconButton>
  );
}

/** One project card: tap opens the wall, ⋯ opens the project actions. */
export function ProjectCard({ project: p, thumbUrl }: { project: Project; thumbUrl?: string }) {
  const attempts = attemptCount(p);
  const sent = projectStatus(p) === 'sent';
  const progress = progressOf(p);
  return (
    <li className="card flex items-stretch">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-l-2xl py-2.5 pl-2.5 text-left text-fg active:bg-panel-2"
        onClick={() => navigate.editor(p.id)}
      >
        <Thumb url={thumbUrl} className="h-[68px] w-[54px]" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-serif text-[19px] leading-tight font-semibold">{p.meta.name}</span>
            <GradeChip grade={p.meta.grade} />
          </span>
          <span className="block truncate text-[13px] text-muted">{metaLine(p)}</span>
          <span className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted">
            {sent ? (
              <SentChip />
            ) : (
              progress && <ProgressBar ratio={progress.ratio} className="w-20 shrink-0" />
            )}
            <span className="truncate">
              {[attempts > 0 && t.library.attempts(attempts), `${t.library.updated} ${shortDate(p.updatedAt)}`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </span>
      </button>
      <MoreButton project={p} />
    </li>
  );
}
