import { useId } from 'react';
import { t } from '../i18n';

/** The spelling already in use when the typed tag matches it ignoring case and spaces. */
export function canonicalTag(value: string, known: readonly string[]): string {
  const v = value.trim();
  const key = v.toLocaleLowerCase('it');
  return known.find((k) => k.toLocaleLowerCase('it') === key) ?? v;
}

const MAX_CHIPS = 12;

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Tags already used on other projects. */
  known: readonly string[];
  placeholder?: string;
}

/**
 * One tag: type a new one, or tap one already used (the chips under the field,
 * narrowed by what is typed). The same tag groups projects in lists and filters.
 */
export function TagField({ label, value, onChange, known, placeholder }: Props) {
  const id = useId();
  const typed = value.trim().toLocaleLowerCase('it');
  const exact = known.some((k) => k.toLocaleLowerCase('it') === typed);
  // While typing a new name show the matches; once one is chosen, show them all to switch.
  const chips = (exact || !typed ? known : known.filter((k) => k.toLocaleLowerCase('it').includes(typed))).slice(0, MAX_CHIPS);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-muted">
        {label}
      </label>
      <input
        id={id}
        className="block min-h-11 w-full rounded-xl border-[1.5px] border-fg bg-paper px-3 text-fg placeholder:text-muted/60 focus:border-accent focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="next"
      />
      {chips.length > 0 && (
        <div className="mt-0.5 flex flex-wrap gap-x-1.5" role="group" aria-label={t.form.usedTags(label)}>
          {chips.map((k) => {
            const on = k.toLocaleLowerCase('it') === typed;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? '' : k)}
                className="flex min-h-11 items-center"
              >
                <span
                  className={`rounded-[3px] border-[1.5px] px-2.5 py-1 font-label text-[13px] font-medium tracking-[0.06em] uppercase ${
                    on ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg'
                  }`}
                >
                  # {k}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
