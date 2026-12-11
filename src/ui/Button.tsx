import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-on-accent font-label font-medium uppercase tracking-[0.12em] shadow-[3px_3px_0_rgb(31_42_60/0.25)] active:translate-x-px active:translate-y-px active:shadow-none',
  secondary: 'bg-panel text-fg border-[1.5px] border-fg active:bg-panel-2',
  ghost: 'bg-transparent text-fg active:bg-panel-2',
  danger: 'bg-danger text-on-accent font-label font-medium uppercase tracking-[0.12em] active:brightness-90',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  block?: boolean;
  children: ReactNode;
}

/** Every button is at least 44px (Apple's minimum touch target), with compact text and icons. */
export function Button({ variant = 'secondary', block, className = '', children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[15px] select-none [&>svg]:size-5 disabled:opacity-40 ${variants[variant]} ${block ? 'w-full' : ''} ${className}`}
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

/** Square 44px icon button; `label` is required for screen readers and tests. */
export function IconButton({ label, className = '', children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-fg select-none active:bg-panel-2 [&>svg]:size-[22px] ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
