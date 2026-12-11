import { useEffect, useId, type ReactNode } from 'react';
import { t } from '../i18n';
import { CloseIcon } from './icons';
import { IconButton } from './Button';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Sticky footer, inside the thumb zone (primary actions). */
  footer?: ReactNode;
}

/**
 * The only overlay pattern in the app: one sheet from the bottom, never nested.
 * Closes on backdrop tap, on the close button and on Escape.
 */
export function BottomSheet({ open, title, onClose, children, footer }: Props) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] flex-col border-t-2 border-fg bg-panel shadow-[0_-6px_18px_rgb(0_0_0/0.18)]"
      >
        <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-4">
          <h2 id={titleId} className="font-hand text-[22px] font-bold">
            {title}
          </h2>
          <IconButton label={t.actions.close} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="pb-safe border-t-[1.5px] border-fg px-4 pt-3">{footer}</div>}
      </div>
    </div>
  );
}
