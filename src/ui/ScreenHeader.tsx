import type { ReactNode } from 'react';

/** Header of a tab screen: small app name, title, optional action on the right. */
export function ScreenHeader({ title, kicker, action }: { title: string; kicker?: string; action?: ReactNode }) {
  return (
    <header className="pt-safe flex items-end gap-2 bg-ink px-4 pb-2">
      <div className="min-w-0 flex-1">
        {kicker && <p className="text-xs font-semibold tracking-wide text-accent uppercase">{kicker}</p>}
        <h1 className="truncate text-2xl font-bold">{title}</h1>
      </div>
      {action}
    </header>
  );
}

/** Section title inside a screen. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
      <h2 className="text-[13px] font-bold tracking-wide text-muted uppercase">{children}</h2>
      {action}
    </div>
  );
}
