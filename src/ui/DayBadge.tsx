// SPDX-License-Identifier: AGPL-3.0-only
import { dateLocale } from '../i18n';

/** A small calendar leaf: day number over the short month. */
export function DayBadge({ day, accent }: { day: string; accent?: boolean }) {
  const [y, m, d] = day.split('-').map(Number);
  const month = new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { month: 'short' }).replace('.', '');
  return (
    <span className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[10px] ${accent ? 'border border-line bg-panel' : 'bg-panel-2'}`}>
      <span className="font-serif text-[18px] leading-none font-semibold">{d}</span>
      <span className={`text-[10px] font-bold tracking-wide uppercase ${accent ? 'text-rust' : 'text-muted'}`}>{month}</span>
    </span>
  );
}
