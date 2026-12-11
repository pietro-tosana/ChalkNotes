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
        className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-semibold [&>svg]:size-3.5 ${
          on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-panel text-chalk'
        }`}
      >
        {icon}
        {children}
      </span>
    </button>
  );
}
