import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-semibold active:brightness-90',
  secondary: 'bg-panel-2 text-chalk border border-line active:bg-line',
  ghost: 'bg-transparent text-chalk active:bg-panel-2',
  danger: 'bg-danger text-ink font-semibold active:brightness-90',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  block?: boolean;
  children: ReactNode;
}

/** Every button is at least 48px tall: crag ergonomics (cold, taped fingers). */
export function Button({ variant = 'secondary', block, className = '', children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl px-4 text-base select-none disabled:opacity-40 ${variants[variant]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

/** Square 48px icon button; `label` is required for screen readers and tests. */
export function IconButton({ label, className = '', children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-chalk select-none active:bg-panel-2 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
