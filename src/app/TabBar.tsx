import type { ComponentType, SVGProps } from 'react';
import { t } from '../i18n/it';
import { CompassIcon, HomeIcon, NotebookIcon, UserIcon } from '../ui/icons';
import { navigate, TABS, type TabName } from './router';

const ICONS: Record<TabName, ComponentType<SVGProps<SVGSVGElement>>> = {
  home: HomeIcon,
  projects: NotebookIcon,
  explore: CompassIcon,
  profile: UserIcon,
};

/** Bottom tab bar of the main screens (hidden in the editor). */
export function TabBar({ active }: { active: TabName }) {
  return (
    <nav className="pb-safe-tab border-t border-line bg-panel" aria-label={t.tabs.label}>
      <ul className="grid grid-cols-4">
        {TABS.map((tab) => {
          const Icon = ICONS[tab];
          const on = tab === active;
          return (
            <li key={tab}>
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => navigate.tab(tab)}
                className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 pt-1.5 text-[11px] font-semibold ${
                  on ? 'text-accent' : 'text-muted'
                }`}
              >
                <Icon className="size-[22px]" strokeWidth={on ? 2.5 : 2} />
                {t.tabs[tab]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
