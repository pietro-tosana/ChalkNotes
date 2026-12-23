// SPDX-License-Identifier: AGPL-3.0-only
import { dateLocale } from '../i18n';
import { dayKey } from '../model/log';
import { CalendarIcon, ChevronDownIcon } from './icons';

/** "13 Dec", with the year only when it is not this year. */
export function shortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  const thisYear = y === new Date().getFullYear();
  return date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) });
}

/**
 * A day picked from the phone's own calendar (a native date input laid over the whole pill, like
 * the language select), never later than today. `todayLabel` replaces today's date.
 */
export function DayField({
  label,
  value,
  todayLabel,
  onChange,
  className = '',
}: {
  label: string;
  value: string;
  todayLabel?: string;
  onChange: (day: string) => void;
  className?: string;
}) {
  const today = dayKey(new Date());
  return (
    <label
      className={`relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-page px-3 text-[15px] font-semibold text-fg ${className}`}
    >
      <CalendarIcon className="size-4 shrink-0 text-accent" />
      <span data-testid="day-field-value">{value === today && todayLabel ? todayLabel : shortDay(value)}</span>
      <ChevronDownIcon className="size-4 shrink-0 text-muted" />
      <input
        type="date"
        aria-label={label}
        value={value}
        max={today}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        // An emptied field (the clear button of some pickers) goes back to today.
        onChange={(e) => onChange(e.target.value && e.target.value <= today ? e.target.value : today)}
      />
    </label>
  );
}
