import { useRef, useState, type ChangeEvent } from 'react';
import { images } from '../../../db/images';
import { DEFAULT_PHOTO_ADJUST } from '../../../model/defaults';
import type { BackgroundMode, BlueprintPattern, Project } from '../../../model/types';
import { beginBatch, endBatch, isEmptyProject, useDocument } from '../../../store/documentStore';
import { t } from '../../../i18n';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { ImageIcon } from '../../../ui/icons';
import { Segmented } from '../../../ui/Segmented';
import { importPhoto } from '../photo/importPhoto';
import { resetLimbColors, setLimbColor } from '../../../model/edit';
import { defaultLimbColors, routeLimbColors, usePrefs } from '../../../store/prefs';
import { ColorRow } from '../../../ui/ColorRow';

const PATTERNS: readonly BlueprintPattern[] = ['grid', 'dots', 'blank'];

export function BackgroundSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const { setBackgroundMode, setBlueprintPattern, setBlueprintSides, setPhoto, setPhotoAdjust } = useDocument.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const bg = project.background;
  const photo = bg.photo;

  const pick = () => fileRef.current?.click();

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // picking the same file again must fire change
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const imported = await importPhoto(file);
      const imageId = await images.add(imported.blob, imported.width, imported.height);
      setPhoto({ imageId, width: imported.width, height: imported.height });
    } catch (err) {
      console.error('Photo import failed', err);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const onMode = (mode: BackgroundMode) => {
    if (mode === 'photo' && !photo) pick();
    else setBackgroundMode(mode);
  };

  const photoRatio = photo ? photo.width / photo.height : bg.aspectRatio;
  const letterboxed = photo && Math.abs(photoRatio - bg.aspectRatio) > 0.001 && !isEmptyProject(project);

  return (
    <BottomSheet open={open} title={t.bg.title} onClose={onClose}>
      <div className="flex flex-col gap-5 pt-1">
        <Segmented
          label={t.bg.mode}
          value={bg.mode}
          onChange={onMode}
          options={[
            { value: 'blueprint', label: t.bg.blueprint },
            { value: 'photo', label: t.bg.photo },
          ]}
        />

        {bg.mode === 'blueprint' && (
          <section className="flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold text-muted">{t.bg.pattern}</h3>
            <Segmented
              label={t.bg.pattern}
              value={bg.blueprint.pattern}
              onChange={setBlueprintPattern}
              options={PATTERNS.map((p) => ({ value: p, label: t.bg.patterns[p] }))}
            />
          </section>
        )}

        {bg.mode === 'blueprint' && (
          <section className="flex flex-col gap-1">
            <label className="flex min-h-11 items-center justify-between gap-3 text-[13px] font-semibold text-muted">
              {t.bg.sides}
              <input
                type="checkbox"
                role="switch"
                className="size-7 accent-accent"
                checked={bg.blueprint.sides}
                onChange={(e) => setBlueprintSides(e.target.checked)}
              />
            </label>
            <p className="text-sm text-muted">{t.bg.sidesHint}</p>
          </section>
        )}

        {bg.mode === 'blueprint' && (
          <section className="flex flex-col gap-1" aria-label={t.bg.extend}>
            <h3 className="text-[13px] font-semibold text-muted">{t.bg.extend}</h3>
            <p className="text-sm text-muted">{photo ? t.bg.extendNoPhoto : t.bg.extendHint}</p>
          </section>
        )}

        {bg.mode === 'photo' && photo && (
          <section className="flex flex-col gap-4">
            <label className="flex min-h-11 items-center justify-between gap-3 text-[13px] font-semibold text-muted">
              {t.bg.grayscale}
              <input
                type="checkbox"
                role="switch"
                className="size-7 accent-accent"
                checked={photo.adjust.grayscale}
                onChange={(e) => setPhotoAdjust({ grayscale: e.target.checked })}
              />
            </label>
            <Slider
              label={t.bg.contrast}
              value={photo.adjust.contrast}
              onChange={(v) => setPhotoAdjust({ contrast: v })}
            />
            <Slider
              label={t.bg.brightness}
              value={Math.round(photo.adjust.brightness * 100)}
              onChange={(v) => setPhotoAdjust({ brightness: v / 100 })}
            />
            <Button onClick={() => setPhotoAdjust(DEFAULT_PHOTO_ADJUST)}>{t.bg.resetAdjust}</Button>
            {letterboxed && <p className="text-sm text-muted">{t.bg.ratioKept}</p>}
          </section>
        )}

        {(bg.mode === 'photo' || !photo) && (
          <Button variant={photo ? 'secondary' : 'primary'} block disabled={busy} onClick={pick}>
            <ImageIcon />
            {busy ? t.bg.importing : photo ? t.bg.changePhoto : t.bg.pickPhoto}
          </Button>
        )}
        {error && (
          <p role="alert" className="font-semibold text-danger">
            {t.bg.importError}
          </p>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden data-testid="photo-input" onChange={onFile} />

        <RouteColors project={project} />
      </div>
    </BottomSheet>
  );
}

/**
 * The side colours of this route, so the holds stand out on its photo or sheet. They start from
 * the device defaults (Profile › Settings) and can go back to them.
 */
function RouteColors({ project }: { project: Project }) {
  const prefs = usePrefs();
  const edit = useDocument((s) => s.edit);
  const colors = routeLimbColors(project, prefs);
  const dark = prefs.theme === 'dark';
  const pick = (side: 'left' | 'right') => (c: (typeof colors)['left']) =>
    edit((p) => setLimbColor(p, side, c, defaultLimbColors(prefs)));
  return (
    <section className="flex flex-col gap-1 border-t border-line pt-4" aria-label={t.bg.routeColors} data-testid="route-colors">
      <h3 className="text-[13px] font-semibold text-muted">{t.bg.routeColors}</h3>
      <p className="text-sm text-muted">{t.bg.routeColorsHint}</p>
      <ColorRow className="pt-2" label={t.settings.leftColor} value={colors.left} other={colors.right} dark={dark} onChange={pick('left')} />
      <ColorRow className="pt-2" label={t.settings.rightColor} value={colors.right} other={colors.left} dark={dark} onChange={pick('right')} />
      {project.limbColors && (
        <Button className="mt-2" onClick={() => edit(resetLimbColors)}>
          {t.bg.useDefaults}
        </Button>
      )}
    </section>
  );
}

/** -100..100 slider; a whole drag is one undo step. */
function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-[13px] font-semibold text-muted">
        {label}
        <span className="tabular-nums">{value > 0 ? `+${value}` : value}</span>
      </span>
      <input
        type="range"
        min={-100}
        max={100}
        step={1}
        value={value}
        className="h-12 w-full accent-accent"
        onPointerDown={beginBatch}
        onPointerUp={endBatch}
        onPointerCancel={endBatch}
        onKeyDown={beginBatch}
        onKeyUp={endBatch}
        onBlur={endBatch}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
