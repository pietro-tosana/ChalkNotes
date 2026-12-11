import { navigate } from '../../app/router';
import { dateLocale, t } from '../../i18n';
import { attemptCount } from '../../model/log';
import { projectStatus } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { IconButton } from '../../ui/Button';
import { MoreIcon } from '../../ui/icons';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });

export function GradeChip({ grade }: { grade?: string }) {
  if (!grade) return null;
  return <span className="shrink-0 rounded-md bg-accent px-1.5 text-[13px] leading-5 font-bold text-accent-ink">{grade}</span>;
}

export function SentChip() {
  return (
    <span className="shrink-0 rounded-md border border-accent px-1.5 text-[12px] leading-[18px] font-semibold text-accent">
      {t.library.sent}
    </span>
  );
}

/** "Lead · Arco · Massone" (style, area, crag) */
export function metaLine(p: Project): string {
  return [t.style[p.meta.style], p.meta.area, p.meta.crag].filter(Boolean).join(' · ');
}

export function Thumb({ url, className }: { url?: string; className: string }) {
  return (
    <span className={`shrink-0 overflow-hidden rounded-lg border border-line bg-panel-2 ${className}`}>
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

/** One row of the project list: tap opens the editor, ⋯ opens the project actions. */
export function ProjectCard({ project: p, thumbUrl }: { project: Project; thumbUrl?: string }) {
  const attempts = attemptCount(p);
  return (
    <li className="flex items-stretch rounded-xl border border-line bg-panel">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-l-xl py-2 pl-2 text-left text-chalk active:bg-panel-2"
        onClick={() => navigate.editor(p.id)}
      >
        <Thumb url={thumbUrl} className="h-14 w-11" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-base font-semibold">{p.meta.name}</span>
            <GradeChip grade={p.meta.grade} />
            {projectStatus(p) === 'sent' && <SentChip />}
          </span>
          <span className="block truncate text-[13px] text-muted">{metaLine(p)}</span>
          <span className="block truncate text-xs text-muted">
            {[attempts > 0 && t.library.attempts(attempts), `${t.library.updated} ${shortDate(p.updatedAt)}`]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </button>
      <MoreButton project={p} />
    </li>
  );
}
