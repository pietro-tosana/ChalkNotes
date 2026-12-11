import type { ReactNode } from 'react';

/** Filter chip: a toggle with a 44px touch target. */
export function Chip({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon?: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="flex min-h-11 shrink-0 items-center"
    >
      <span
        className={`flex items-center gap-1 rounded-[3px] border-[1.5px] px-2.5 py-1 font-label text-[13px] font-medium tracking-[0.08em] uppercase [&>svg]:size-3.5 ${
          on ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg'
        }`}
      >
        {icon}
        {children}
      </span>
    </button>
  );
}
