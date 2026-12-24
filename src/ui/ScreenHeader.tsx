// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';

/** Header of a tab screen: small kicker (app name or date), serif title, optional action on the right. */
export function ScreenHeader({ title, kicker, sub, action }: { title: string; kicker?: string; sub?: string; action?: ReactNode }) {
  return (
    <header className="pt-safe flex items-end gap-2 px-5 pb-2">
      <div className="min-w-0 flex-1">
        {kicker && <p className="text-[13px] font-semibold tracking-wide text-accent uppercase">{kicker}</p>}
        <h1 className="truncate font-serif text-[32px] leading-tight font-semibold">{title}</h1>
        {sub && <p className="text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

/** Section title inside a screen: a small muted label above its content. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-6 items-center justify-between gap-2 px-1">
      <h2 className="text-[13px] font-semibold text-muted">{children}</h2>
      {action}
    </div>
  );
}
