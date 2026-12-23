// SPDX-License-Identifier: AGPL-3.0-only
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
      <div className="absolute inset-0 bg-[rgb(35_32_27/0.4)]" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] flex-col rounded-t-3xl bg-panel shadow-[0_-6px_24px_rgb(40_30_10/0.18)]"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden />
        <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-4">
          <h2 id={titleId} className="font-serif text-[22px] font-semibold">
            {title}
          </h2>
          <IconButton label={t.actions.close} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-4 pt-3">{footer}</div>}
      </div>
    </div>
  );
}
