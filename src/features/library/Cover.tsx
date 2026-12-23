// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { images } from '../../db/images';
import type { ID, Project, ProjectCover } from '../../model/types';

/** Long side of a cover photo: about 3× the biggest place it is shown (the diary, 96×128 CSS px). */
export const COVER_SIDE = 480;

/** Emoji size for each place a picture is shown. */
const EMOJI_SIZE = { sm: 'text-[30px]', md: 'text-[46px]', lg: 'text-[56px]' } as const;

/**
 * The project's picture: its cover (photo or emoji) when it has one, else the drawing of the wall
 * (`thumbUrl`, the library preview or the diary snapshot).
 */
export function ProjectPicture({
  project,
  thumbUrl,
  className,
  size = 'sm',
}: {
  project: Project;
  thumbUrl?: string;
  className: string;
  size?: keyof typeof EMOJI_SIZE;
}) {
  return <CoverView cover={project.meta.cover} thumbUrl={thumbUrl} className={className} size={size} />;
}

export function CoverView({
  cover,
  thumbUrl,
  className,
  size = 'sm',
}: {
  cover?: ProjectCover;
  thumbUrl?: string;
  className: string;
  size?: keyof typeof EMOJI_SIZE;
}) {
  const photoUrl = usePhotoUrl(cover?.kind === 'photo' ? cover.imageId : undefined);
  if (cover?.kind === 'emoji') {
    return (
      <span
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-line bg-accent-soft leading-none select-none ${EMOJI_SIZE[size]} ${className}`}
        data-testid="cover-emoji"
        aria-hidden
      >
        {cover.emoji}
      </span>
    );
  }
  if (cover?.kind === 'photo') {
    return (
      <span className={`shrink-0 overflow-hidden rounded-[10px] border border-line bg-panel-2 ${className}`}>
        {photoUrl && <img src={photoUrl} alt="" data-testid="cover-photo" className="size-full object-cover" draggable={false} />}
      </span>
    );
  }
  return <Thumb url={thumbUrl} className={className} />;
}

/** Object URL of a stored photo (photos never change, so it is read once per ID). */
export function usePhotoUrl(imageId: ID | undefined): string | undefined {
  const [url, setUrl] = useState<{ id: ID; url: string }>();
  useEffect(() => {
    if (!imageId) return;
    let made: string | undefined;
    let cancelled = false;
    void images.getBlob(imageId).then((blob) => {
      if (cancelled || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl({ id: imageId, url: made });
    });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [imageId]);
  return url && url.id === imageId ? url.url : undefined;
}

/** The wall preview, a small rounded sheet of graph paper. */
export function Thumb({ url, className }: { url?: string; className: string }) {
  return (
    <span className={`shrink-0 overflow-hidden rounded-[10px] border border-line bg-paper ${className}`}>
      {url && <img src={url} alt="" data-testid="thumb" className="size-full object-cover" draggable={false} />}
    </span>
  );
}
