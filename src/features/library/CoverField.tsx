// SPDX-License-Identifier: AGPL-3.0-only
import { useRef, useState, type ChangeEvent } from 'react';
import { images } from '../../db/images';
import { t } from '../../i18n';
import type { ProjectCover } from '../../model/types';
import { Button } from '../../ui/Button';
import { ImageIcon } from '../../ui/icons';
import { Segmented } from '../../ui/Segmented';
import { importPhoto } from '../editor/photo/importPhoto';
import { COVER_SIDE, CoverView } from './Cover';

type Kind = 'drawing' | 'photo' | 'emoji';
type PhotoCover = Extract<ProjectCover, { kind: 'photo' }>;

/** Offered first: the rock, the mountains, the climber's mood. Any other can be typed. */
const SUGGESTED = ['🧗', '🪨', '⛰️', '🏔️', '🌄', '🌲', '🌵', '☀️', '🌙', '⭐', '🔥', '💪', '🦎', '🐐', '🐒', '🕷️', '🦅', '🐉', '💎', '🎯', '🧠', '⚡', '🌊', '❄️'];

/** The first character as a person sees it (an emoji can be several code points: 🧗‍♀️, 🏔️). */
export function firstGrapheme(text: string): string {
  const s = text.trim();
  if (!s) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const { segment } of seg.segment(s)) return segment;
  }
  return Array.from(s)[0] ?? '';
}

/**
 * The project's picture in the project form: the drawing of the wall (default), a photo of its
 * own, or an emoji. A picked photo is stored at once (small, COVER_SIDE); if the form is closed
 * without saving, the next garbage collection removes it.
 */
export function CoverField({ value, onChange }: { value?: ProjectCover; onChange: (cover: ProjectCover | undefined) => void }) {
  const [kind, setKind] = useState<Kind>(value?.kind ?? 'drawing');
  const [photo, setPhoto] = useState<PhotoCover | undefined>(value?.kind === 'photo' ? value : undefined);
  const [emoji, setEmoji] = useState(value?.kind === 'emoji' ? value.emoji : '');
  const [own, setOwn] = useState(value?.kind === 'emoji' && !SUGGESTED.includes(value.emoji) ? value.emoji : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const choose = (next: Kind) => {
    setKind(next);
    setError(false);
    if (next === 'drawing') onChange(undefined);
    if (next === 'photo') {
      if (photo) onChange(photo);
      else fileRef.current?.click(); // inside the tap: iOS opens the picker only from a user gesture
    }
    if (next === 'emoji') onChange(emoji ? { kind: 'emoji', emoji } : undefined);
  };

  const pickEmoji = (e: string) => {
    setEmoji(e);
    onChange(e ? { kind: 'emoji', emoji: e } : undefined);
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const imported = await importPhoto(file, COVER_SIDE);
      const imageId = await images.add(imported.blob, imported.width, imported.height);
      const next: PhotoCover = { kind: 'photo', imageId, width: imported.width, height: imported.height };
      setPhoto(next);
      setKind('photo');
      onChange(next);
    } catch (err) {
      console.error('Cover photo failed', err);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const current: ProjectCover | undefined =
    kind === 'photo' ? photo : kind === 'emoji' && emoji ? { kind: 'emoji', emoji } : undefined;

  return (
    <div role="group" aria-label={t.cover.label} data-testid="cover-field">
      <span className="mb-1.5 block text-sm font-semibold text-muted">{t.cover.label}</span>
      <Segmented
        label={t.cover.label}
        value={kind}
        options={(['drawing', 'photo', 'emoji'] as const).map((k) => ({ value: k, label: t.cover.kinds[k] }))}
        onChange={choose}
      />

      <div className="mt-2.5 flex items-start gap-3">
        {kind !== 'drawing' && <CoverView cover={current} className="h-[84px] w-[66px]" size="md" />}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {kind === 'drawing' && <p className="text-[13px] text-muted">{t.cover.hint}</p>}
          {kind === 'photo' && (
            <Button disabled={busy} onClick={() => fileRef.current?.click()}>
              <ImageIcon />
              {busy ? t.cover.importing : photo ? t.cover.changePhoto : t.cover.pickPhoto}
            </Button>
          )}
          {error && <p className="text-sm font-semibold text-danger">{t.cover.importError}</p>}
        </div>
      </div>

      {kind === 'emoji' && (
        <div className="mt-2.5 flex flex-col gap-2">
          <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label={t.cover.emoji}>
            {SUGGESTED.map((e) => (
              <button
                key={e}
                type="button"
                role="radio"
                aria-checked={emoji === e}
                aria-label={e}
                onClick={() => {
                  setOwn('');
                  pickEmoji(e);
                }}
                className={`flex min-h-11 items-center justify-center rounded-xl border-2 text-[24px] leading-none ${
                  emoji === e ? 'border-accent bg-accent-soft' : 'border-line bg-panel'
                }`}
              >
                {e}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <span className="flex-1 text-sm font-semibold text-muted">{t.cover.emojiOwn}</span>
            <input
              value={own}
              placeholder={t.cover.emojiPlaceholder}
              aria-label={t.cover.emojiOwn}
              autoComplete="off"
              enterKeyHint="done"
              className="block min-h-11 w-28 rounded-xl border border-line bg-paper px-3 text-center text-[22px] text-fg placeholder:text-[15px] placeholder:text-muted/60 focus:border-accent focus:outline-none"
              onChange={(e) => {
                // Typing a new emoji over the old one keeps the newest.
                const typed = e.target.value.replace(own, '') || e.target.value;
                const g = firstGrapheme(typed);
                setOwn(g);
                pickEmoji(g);
              }}
            />
          </label>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" hidden data-testid="cover-input" onChange={(e) => void onFile(e)} />
    </div>
  );
}
