// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import { navigate } from '../../app/router';
import type { ApiErrorCode, PublicBeta } from '../../community/protocol';
import { t } from '../../i18n';
import { Button, IconButton } from '../../ui/Button';
import { BackIcon, ChevronRightIcon } from '../../ui/icons';
import { Thumb } from '../library/Cover';
import { GradeChip } from '../library/ProjectCard';
import { longDate, useBetaPicture } from './hooks';

/** Loading, or why it did not load, with a way to try again. */
export function Waiting({ error, onRetry }: { error: ApiErrorCode | null; onRetry: () => void }) {
  if (!error) {
    return (
      <p role="status" className="py-6 text-center text-[15px] text-muted">
        {t.community.loading}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p role="alert" className="max-w-sm text-[15px]">
        {t.community.errors[error]}
      </p>
      <Button onClick={onRetry}>{t.community.retry}</Button>
    </div>
  );
}

export function ErrorLine({ error }: { error: ApiErrorCode | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-[15px] font-semibold text-danger">
      {t.community.errors[error]}
    </p>
  );
}

/** Header of a community page: back, title and what is under it. */
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: string; children?: ReactNode }) {
  return (
    <header className="pt-safe flex items-center gap-1 border-b border-line bg-panel pr-1 pb-1.5 pl-1">
      <IconButton label={t.editor.back} onClick={navigate.backInApp}>
        <BackIcon />
      </IconButton>
      <div className="min-w-0 flex-1 py-1">
        <h1 className="flex min-w-0 items-center gap-2 font-serif text-[20px] leading-tight font-semibold">{title}</h1>
        {sub && <p className="truncate text-[13px] text-muted">{sub}</p>}
      </div>
      {children}
    </header>
  );
}

/** "Boulder · Valle Orco · Sergent" */
export const placeLine = (b: PublicBeta) => [t.style[b.style], b.area, b.place.name].filter(Boolean).join(' · ');

/** One public beta in a list: under its route it is named after the author, elsewhere after the route. */
export function BetaRow({ beta, by }: { beta: PublicBeta; by: 'route' | 'author' }) {
  const picture = useBetaPicture(beta);
  const c = t.community;
  return (
    <li>
      <button type="button" onClick={() => navigate.publicBeta(beta.id)} className="flex min-h-11 w-full items-center gap-3 p-2.5 text-left active:bg-panel-2">
        <Thumb url={picture} className="h-[68px] w-[54px]" />
        <span className="min-w-0 flex-1">
          {by === 'route' ? (
            <>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-serif text-[19px] leading-tight font-semibold">{beta.name}</span>
                <GradeChip grade={beta.grade} />
              </span>
              <span className="block truncate text-[13px] text-muted">{placeLine(beta)}</span>
              <span className="block truncate text-[13px] text-muted">
                {[c.by(beta.author), beta.thanks > 0 && c.thanksCount(beta.thanks)].filter(Boolean).join(' · ')}
              </span>
            </>
          ) : (
            <>
              <span className="block truncate font-serif text-[18px] leading-tight font-semibold">{beta.author}</span>
              <span className="block truncate text-[13px] text-muted">{[c.moves(beta.moves), beta.notes && c.withNotes].filter(Boolean).join(' · ')}</span>
              <span className="block truncate text-[13px] text-muted">
                {[beta.thanks > 0 && c.thanksCount(beta.thanks), longDate(beta.createdAt)].filter(Boolean).join(' · ')}
              </span>
            </>
          )}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted" />
      </button>
    </li>
  );
}
