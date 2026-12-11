interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Radio group drawn as segmented buttons (≥ 44 px), same look as the project form. */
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
          className={`min-h-11 rounded-[3px] border-[1.5px] px-2 font-label text-[14px] font-medium tracking-[0.08em] uppercase ${
            value === o.value ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
