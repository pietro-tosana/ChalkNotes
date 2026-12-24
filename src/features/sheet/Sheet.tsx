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
 * like staying in the same place: the same header, and in the same spot the button to the other side.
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

/**
 * Turns the sheet: a small button at the top right of both sides, named after the side you are not
 * on. The visible pill is slim, the tap area around it is 44 px high.
 */
export function TurnButton({ to, onTurn, className = '', ...rest }: { to: Side; onTurn: () => void; className?: string; 'data-tour'?: string }) {
  const Icon = to === 'wall' ? WallIcon : BookIcon;
  return (
    <button type="button" data-turn onClick={onTurn} className={`group flex min-h-11 items-center px-1 select-none ${className}`} {...rest}>
      <span className="flex h-9 items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 text-[14px] font-semibold text-accent shadow-sm group-active:brightness-95">
        <Icon className="size-[18px]" />
        {to === 'wall' ? t.journal.wall : t.log.open}
      </span>
    </button>
  );
}
