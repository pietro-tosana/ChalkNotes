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

/** The climber's photo, round, or the person icon when there is none. */
export function Avatar({ className = 'size-16' }: { className?: string }) {
  const photo = useLiveQuery(() => uiState.getProfilePhoto(), []);
  const url = useBlobUrl(photo);
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-accent ${className}`}>
      {url ? <img src={url} alt="" className="size-full object-cover" data-testid="profile-photo" /> : <UserIcon />}
    </span>
  );
}

/**
 * The avatar of the Profile card: a tap picks a photo (the centred square, small, kept on this
 * device like the name). With a photo, a second control takes it away.
 */
export function ProfilePhotoField() {
  const photo = useLiveQuery(() => uiState.getProfilePhoto(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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

  return (
    <div className="flex shrink-0 flex-col items-center">
      <button
        type="button"
        className="relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        aria-label={photo ? t.profile.photoChange : t.profile.photoAdd}
        disabled={busy}
        // Inside the tap: iOS opens the picker only from a user gesture.
        onClick={() => fileRef.current?.click()}
      >
        <Avatar />
        <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border-2 border-panel bg-accent text-white [&_svg]:size-4">
          <ImageIcon />
        </span>
      </button>
      {photo && (
        <button
          type="button"
          className="mt-1 min-h-11 min-w-11 px-1 text-xs font-semibold text-muted underline underline-offset-2"
          onClick={() => {
            setError(false);
            void uiState.setProfilePhoto(null);
          }}
        >
          {t.profile.photoRemove}
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="profile-photo-input" onChange={onFile} />
      {error && (
        <p role="alert" className="mt-1 max-w-24 text-center text-xs font-semibold text-danger">
          {t.profile.photoError}
        </p>
      )}
    </div>
  );
}
