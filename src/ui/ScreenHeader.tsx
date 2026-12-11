import type { ReactNode } from 'react';

/** Header of a tab screen: small app name, title, optional action on the right. */
export function ScreenHeader({ title, kicker, action }: { title: string; kicker?: string; action?: ReactNode }) {
  return (
    <header className="pt-safe notebook flex items-end gap-2 bg-page px-4 pb-2">
      <div className="min-w-0 flex-1">
        {kicker && <p className="font-label text-[13px] font-semibold tracking-[0.22em] text-crayon uppercase">{kicker}</p>}
        <h1 className="truncate font-hand text-[32px] leading-tight font-bold">{title}</h1>
      </div>
      {action}
    </header>
  );
}

/** Section title inside a screen: printed small caps over an ink rule, like a guidebook. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-6 items-center justify-between gap-2 border-b-2 border-fg pb-1">
      <h2 className="font-label text-[13px] font-medium tracking-[0.18em] text-fg uppercase">{children}</h2>
      {action}
    </div>
  );
}
