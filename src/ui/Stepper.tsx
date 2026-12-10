import { IconButton } from './Button';
import { PlusIcon } from './icons';

interface Props {
  label: string;
  value: number;
  min: number;
  onChange: (v: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  /** Text shown instead of the number at `min` (e.g. "—" for "none"). */
  minText?: string;
}

/** − value + with 48px buttons: easier than typing a number with cold fingers. */
export function Stepper({ label, value, min, onChange, decreaseLabel, increaseLabel, minText }: Props) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-base font-semibold">{label}</span>
      <div className="flex items-center gap-2" role="group" aria-label={label}>
        <IconButton
          label={decreaseLabel}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="border-2 border-line bg-panel-2 disabled:opacity-35"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 12h14" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
          </svg>
        </IconButton>
        <output className="min-w-10 text-center text-xl font-bold tabular-nums" aria-live="polite">
          {value === min && minText ? minText : value}
        </output>
        <IconButton label={increaseLabel} onClick={() => onChange(value + 1)} className="border-2 border-line bg-panel-2">
          <PlusIcon />
        </IconButton>
      </div>
    </div>
  );
}
