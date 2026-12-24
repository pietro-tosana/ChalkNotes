// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import type { Side } from '../../app/flip';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { IconButton } from '../../ui/Button';
import { BackIcon, BookIcon, WallIcon } from '../../ui/icons';
import { GradeChip, metaLine } from '../library/ProjectCard';

/**
 * What the two sides of a project's sheet (the wall and the diary) share, so that turning it feels
 * like staying in the same place: the same header, and the same switch in the same spot.
 */

/** Back, the route's name, grade and tags; `children` are the side's own buttons. */
export function SheetHeader({ project, title, onBack, children }: { project?: Project | null; title?: string; onBack: () => void; children?: ReactNode }) {
  return (
    <header className="pt-safe flex items-center gap-1 border-b border-line bg-panel pr-1 pb-1.5 pl-1">
      <IconButton label={t.editor.back} onClick={onBack}>
        <BackIcon />
      </IconButton>
      <div className="min-w-0 flex-1">
        {project ? (
          <>
            <h1 className="flex min-w-0 items-center gap-2">
              <span className="truncate font-serif text-[20px] leading-tight font-semibold">{project.meta.name}</span>
              <GradeChip grade={project.meta.grade} />
            </h1>
            <p className="truncate text-[13px] text-muted">{metaLine(project)}</p>
          </>
        ) : (
          title && <h1 className="truncate text-[17px] font-semibold">{title}</h1>
        )}
      </div>
      {children}
    </header>
  );
}

const SIDES = [
  { side: 'wall', Icon: WallIcon, label: () => t.journal.wall },
  { side: 'diary', Icon: BookIcon, label: () => t.log.open },
] as const;

/** Wall | Diary, page one and page two: the side you are on is filled, a tap on the other turns the sheet. */
export function SideSwitch({ side, onTurn, className = '', ...rest }: { side: Side; onTurn: () => void; className?: string; 'data-tour'?: string }) {
  const segment = 'flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold select-none [&>svg]:size-5';
  return (
    <div data-side-switch className={`inline-flex rounded-full border border-line bg-panel p-0.5 shadow-md ${className}`} {...rest}>
      {SIDES.map(({ side: s, Icon, label }) =>
        s === side ? (
          <span key={s} aria-current="page" className={`${segment} bg-accent text-on-accent`}>
            <Icon />
            {label()}
          </span>
        ) : (
          <button key={s} type="button" onClick={onTurn} className={`${segment} text-accent active:bg-panel-2`}>
            <Icon />
            {label()}
          </button>
        ),
      )}
    </div>
  );
}
