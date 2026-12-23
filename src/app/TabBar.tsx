// SPDX-License-Identifier: AGPL-3.0-only
import type { ComponentType, SVGProps } from 'react';
import { t } from '../i18n';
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
    <nav className="pb-safe-tab border-t border-line bg-panel" aria-label={t.tabs.label} data-tour="tabs">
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
                className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[12px] ${
                  on ? 'font-bold text-accent' : 'font-medium text-muted'
                }`}
              >
                <span className={`flex h-7 w-14 items-center justify-center rounded-full ${on ? 'bg-accent-soft' : ''}`}>
                  <Icon className="size-[22px]" strokeWidth={on ? 2.3 : 1.9} />
                </span>
                {t.tabs[tab]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
