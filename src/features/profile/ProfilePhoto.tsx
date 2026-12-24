// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { uiState } from '../../db/uiState';
import { t } from '../../i18n';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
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

/**
 * The photo of the Profile card, round. Without a photo a tap picks one (the centred square, kept on
 * this device like the name); with one, a tap opens it large and the link below changes it.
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
    setOpen(false);
    void uiState.setProfilePhoto(null);
  };

  const alert = error && (
    <p role="alert" className="mt-1 text-center text-xs font-semibold text-danger">
      {t.profile.photoError}
    </p>
  );

  return (
    <div className="flex w-24 shrink-0 flex-col items-center">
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
        <button
          type="button"
          className="mt-1 min-h-11 min-w-11 text-xs font-semibold text-muted underline underline-offset-2"
          disabled={busy}
          onClick={pick}
        >
          {t.profile.photoChange}
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="profile-photo-input" onChange={onFile} />
      {!open && alert}
      {url && (
        <BottomSheet
          open={open}
          title={t.profile.photo}
          onClose={() => setOpen(false)}
          footer={
            <div className="flex gap-2">
              <Button className="flex-1" disabled={busy} onClick={remove}>
                {t.profile.photoRemove}
              </Button>
              <Button variant="primary" className="flex-1" disabled={busy} onClick={pick}>
                {t.profile.photoChange}
              </Button>
            </div>
          }
        >
          <img
            src={url}
            alt={t.profile.photo}
            className="mx-auto aspect-square w-full max-w-[60dvh] rounded-2xl object-cover"
            data-testid="profile-photo-large"
          />
          {alert}
        </BottomSheet>
      )}
    </div>
  );
}
