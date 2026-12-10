interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Radio group drawn as big segmented buttons (≥ 48 px), same look as the project form. */
export function Segmented<T extends string>({ label, value, options, onChange }: Props<T>) {
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-12 rounded-xl border-2 px-2 text-base font-semibold ${
            value === o.value ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-panel-2 text-chalk'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
