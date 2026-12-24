// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { uiState } from '../../db/uiState';
import { t } from '../../i18n';
import { ImageIcon, UserIcon } from '../../ui/icons';
import { importSquarePhoto } from '../editor/photo/importPhoto';

/** The object URL of a stored Blob, revoked when the Blob changes or the component goes away. */
function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

const LINK = 'min-h-11 min-w-11 text-xs font-semibold text-muted underline underline-offset-2';

/**
 * The photo of the Profile card, round. Without a photo a tap picks one (the centred square, kept on
 * this device like the name); with one, a tap opens it full screen, and the links below change it or take it away.
 */
export function ProfilePhotoField() {
  const photo = useLiveQuery(() => uiState.getProfilePhoto(), []);
  const url = useBlobUrl(photo);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Called inside the tap: iOS opens the picker only from a user gesture.
  const pick = () => fileRef.current?.click();

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const imported = await importSquarePhoto(file);
      await uiState.setProfilePhoto(imported.blob);
    } catch (err) {
      console.error('Profile photo failed', err);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    setError(false);
    void uiState.setProfilePhoto(null);
  };

  return (
    <div className="flex w-26 shrink-0 flex-col items-center">
      <button
        type="button"
        className="relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        aria-label={url ? t.profile.photoView : t.profile.photoAdd}
        disabled={busy}
        onClick={url ? () => setOpen(true) : pick}
      >
        <span className="flex size-20 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-accent">
          {url ? <img src={url} alt="" className="size-full object-cover" data-testid="profile-photo" /> : <UserIcon />}
        </span>
        {!url && (
          <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border-2 border-panel bg-accent text-white [&_svg]:size-4">
            <ImageIcon />
          </span>
        )}
      </button>
      {url && (
        <div className="mt-1 flex w-full justify-between">
          <button type="button" className={LINK} aria-label={t.profile.photoChange} disabled={busy} onClick={pick}>
            {t.profile.photoChangeShort}
          </button>
          <button type="button" className={LINK} aria-label={t.profile.photoRemove} disabled={busy} onClick={remove}>
            {t.profile.photoRemoveShort}
          </button>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="profile-photo-input" onChange={onFile} />
      {error && (
        <p role="alert" className="mt-1 text-center text-xs font-semibold text-danger">
          {t.profile.photoError}
        </p>
      )}
      {open && url && <PhotoViewer url={url} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** The photo alone on black, as wide as the screen: nothing else on it, a tap anywhere (or Escape) closes it. */
function PhotoViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
    // Once per opening: the parent's `onClose` only sets a state.
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={t.profile.photo} className="fixed inset-0 z-50 bg-black">
      <button
        ref={closeRef}
        type="button"
        aria-label={t.actions.close}
        className="flex size-full items-center justify-center focus-visible:outline-none"
        onClick={onClose}
      >
        <img src={url} alt="" className="aspect-square w-full max-w-[100dvh] object-cover" data-testid="profile-photo-large" />
      </button>
    </div>
  );
}
