// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cragOf, deviceLocation, locationLabel, mapLocation, namesRoute, pickFields, SOURCE_NAME } from '../../catalog/catalog';
import type { CatalogPlace, LatLon } from '../../catalog/types';
import { t } from '../../i18n';
import { fitsScale, gradesFor } from '../../model/grades';
import type { ClimbStyle, ProjectLocation, ProjectMeta } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, IconButton } from '../../ui/Button';
import { ChevronDownIcon, CloseIcon, MapIcon, PinIcon, SearchIcon } from '../../ui/icons';
import { canonicalTag, TagField } from '../../ui/TagField';
import { PlaceFinder } from './PlaceFinder';
import { RouteOptions, useCragRoutes } from './RouteOptions';

const STYLES: ClimbStyle[] = ['boulder', 'lead'];

interface Props {
  open: boolean;
  /** Present when editing an existing project. */
  initial?: ProjectMeta;
  /** A new project started from a crag on the map: Where is filled with it. */
  place?: CatalogPlace;
  /** A new project at a crag no catalog has, from its public betas. */
  pin?: { name: string; lat: number; lon: number };
  /** Tags already used, offered as chips (typing on a phone at the crag is slow). */
  knownAreas: string[];
  knownCrags: string[];
  /** Crags already linked on other projects, offered first by the finder. */
  recentPlaces: CatalogPlace[];
  onSubmit: (meta: ProjectMeta) => Promise<void>;
  onClose: () => void;
}

export function ProjectForm(props: Props) {
  // Remount the form content every time the sheet opens, so it starts from `initial`.
  if (!props.open) return null;
  return <ProjectFormSheet {...props} />;
}

function ProjectFormSheet({ initial, place, pin, knownAreas, knownCrags, recentPlaces, onSubmit, onClose }: Props) {
  const editing = initial !== undefined;
  const [name, setName] = useState(initial?.name ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [style, setStyle] = useState<ClimbStyle>(initial?.style ?? 'boulder');
  const [area, setArea] = useState(initial?.area ?? '');
  const [crag, setCrag] = useState(initial?.crag ?? '');
  const [sector, setSector] = useState(initial?.sector ?? '');
  const [location, setLocation] = useState<ProjectLocation | undefined>(initial?.location);
  /** The crag the climber chose: its routes are offered under the name, also after one is picked. */
  const [linkedCrag, setLinkedCrag] = useState<CatalogPlace | null>(() => cragOf(initial?.location));
  const cragRoutes = useCragRoutes(linkedCrag);
  const [typed, setTyped] = useState(false);
  /** The route picked while this form is open: what it filled goes away with it. */
  const picked = useRef<CatalogPlace | null>(null);
  /** The crag finder replaces the form inside the same sheet (never a sheet on a sheet). */
  const [finder, setFinder] = useState<FinderMode | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // A grade typed by hand before the picker existed stays selectable until changed.
  const scale = gradesFor(style);
  const legacy = grade && !scale.includes(grade) && grade === initial?.grade && style === initial.style ? grade : null;

  const changeStyle = (next: ClimbStyle) => {
    setStyle(next);
    // 7b+ means nothing on the Fontainebleau scale: start again.
    if (!fitsScale(grade, next)) setGrade('');
  };

  const link = (next: ProjectLocation | undefined) => {
    setLocation(next);
    setLinkedCrag(cragOf(next));
  };

  /** Another name is another route: the link goes back from the route to its crag. */
  const typeName = (next: string) => {
    const route = location?.refs[0];
    if (linkedCrag && route?.kind === 'route' && namesRoute(name, route) && !namesRoute(next, route)) {
      const back = pickFields(linkedCrag);
      setLocation(back.location);
      if (picked.current) {
        const from = pickFields(picked.current);
        if (from.grade && grade === inScale(from.grade, style)) setGrade('');
        if (area === from.area) setArea(back.area ?? '');
        if (crag === from.crag) setCrag(back.crag ?? '');
        if (sector === from.sector) setSector(back.sector ?? '');
        picked.current = null;
      }
    }
    setName(next);
    setTyped(true);
    setError(undefined);
  };

  /** A pick fills the fields; they all stay editable (catalogs nest crags and sectors differently). */
  const pick = (place: CatalogPlace) => {
    const f = pickFields(place);
    link(f.location);
    picked.current = place.kind === 'route' ? place : null;
    if (f.name) {
      setName(f.name);
      setError(undefined);
    }
    let nextStyle = style;
    if (place.kind === 'route') {
      nextStyle = f.boulder ? 'boulder' : f.grade && inScale(f.grade, 'lead') ? 'lead' : style;
      setStyle(nextStyle);
    }
    const g = f.grade && inScale(f.grade, nextStyle);
    if (g) setGrade(g);
    else if (!fitsScale(grade, nextStyle)) setGrade('');
    if (f.area) setArea(f.area);
    if (f.crag) setCrag(f.crag);
    setSector(f.sector ?? '');
    setFinder(null);
  };

  /** A route of the linked crag, picked under the name: the list stays the one of that crag. */
  const pickRoute = (route: CatalogPlace) => {
    pick(route);
    setLinkedCrag(linkedCrag);
    // Straight under the crag, the sector may be one the climber typed.
    if (!pickFields(route).sector) setSector(sector);
  };

  useEffect(() => {
    if (place) pick(place);
    else if (pin) {
      link(mapLocation(pin));
      setCrag(pin.name);
    }
    // Only on open: the form remounts each time the sheet opens.
  }, []);

  const savePosition = (pos: LatLon) => {
    link(deviceLocation(pos));
    setFinder(null);
  };

  /** A pin dropped on the map, where no mapped crag is: the fields stay as typed. */
  const savePin = (pos: LatLon) => {
    link(mapLocation(pos));
    setFinder(null);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      setError(t.form.nameRequired);
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        name,
        grade,
        style,
        area: canonicalTag(area, knownAreas),
        crag: canonicalTag(crag, knownCrags),
        sector,
        location,
        // The picture is changed from the ⋯ menu (Change preview): editing details keeps it.
        cover: initial?.cover,
      });
    } catch (err) {
      console.error(err);
      setError(t.errors.generic);
      setBusy(false);
    }
  };

  if (finder) {
    return (
      <BottomSheet
        open
        title={t.place.finderTitle}
        onClose={onClose}
        footer={
          <Button block onClick={() => setFinder(null)}>
            {t.place.backToForm}
          </Button>
        }
      >
        <PlaceFinder
          recent={recentPlaces}
          start={finder}
          at={location?.lat !== undefined && location.lon !== undefined ? { lat: location.lat, lon: location.lon } : null}
          onPick={pick}
          onSavePosition={savePosition}
          onPin={savePin}
        />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      open
      title={editing ? t.form.editTitle : t.form.newTitle}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={busy} onClick={() => void submit()}>
          {editing ? t.form.save : t.form.create}
        </Button>
      }
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
        <WhereField location={location} onFind={setFinder} onUnlink={() => link(undefined)} />

        <div>
          <Field label={t.form.name}>
            <input
              className={inputCls}
              value={name}
              onChange={(e) => typeName(e.target.value)}
              placeholder={t.form.namePlaceholder}
              autoFocus={!editing}
              enterKeyHint="next"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
            />
            {error && <p className="mt-1 text-sm font-semibold text-danger">{error}</p>}
          </Field>
          {linkedCrag && cragRoutes.length > 0 && location?.refs[0]?.kind !== 'route' && (
            <RouteOptions crag={linkedCrag} routes={cragRoutes} text={name} typed={typed} onPick={pickRoute} />
          )}
        </div>

        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <fieldset>
            <legend className={labelCls}>{t.form.style}</legend>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.form.style}>
              {STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={style === s}
                  onClick={() => changeStyle(s)}
                  className={`min-h-11 rounded-xl border-2 px-1 text-[15px] font-semibold ${
                    style === s ? 'border-accent bg-accent text-on-accent' : 'border-line bg-panel text-fg'
                  }`}
                >
                  {t.style[s]}
                </button>
              ))}
            </div>
          </fieldset>

          <Field label={t.form.grade}>
            {/* Native select: iOS shows its wheel picker. */}
            <span className="relative block">
              <select className={`${inputCls} appearance-none pr-8 font-semibold`} value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">{t.form.noGrade}</option>
                {legacy && <option value={legacy}>{legacy}</option>}
                {scale.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted" />
            </span>
          </Field>
        </div>
        <p className="-mt-3 text-xs text-muted">{style === 'boulder' ? t.form.scaleFont : t.form.scaleFrench}</p>

        <TagField label={t.form.area} value={area} onChange={setArea} known={knownAreas} placeholder={t.form.areaPlaceholder} />
        <TagField label={t.form.crag} value={crag} onChange={setCrag} known={knownCrags} placeholder={t.form.cragPlaceholder} />

        <Field label={t.form.sector}>
          <input
            className={inputCls}
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            placeholder={t.form.sectorPlaceholder}
            autoComplete="off"
            enterKeyHint="done"
          />
        </Field>

        {/* Hidden submit so the keyboard "Go" key submits the form. */}
        <button type="submit" hidden />
      </form>
    </BottomSheet>
  );
}

/** A grade from a catalog, written as the app's scale writes it ("6c" → "6C" for Font), or null. */
function inScale(grade: string, style: ClimbStyle): string | null {
  const g = grade.trim().toLowerCase();
  return gradesFor(style).find((x) => x.toLowerCase() === g) ?? null;
}

function WhereField({
  location,
  onFind,
  onUnlink,
}: {
  location?: ProjectLocation;
  onFind: (mode: FinderMode) => void;
  onUnlink: () => void;
}) {
  if (!location) {
    return (
      <div role="group" aria-label={t.place.where}>
        <span className={labelCls}>{t.place.where}</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button onClick={() => onFind('search')} className="col-span-2">
            <SearchIcon />
            {t.place.find}
          </Button>
          <Button onClick={() => onFind('near')}>
            <PinIcon />
            {t.place.nearMe}
          </Button>
          <Button onClick={() => onFind('map')}>
            <MapIcon />
            {t.place.onMap}
          </Button>
        </div>
      </div>
    );
  }
  const linked = location.refs.length > 0;
  const pinned = !linked && location.coordsFrom === 'map';
  return (
    <div role="group" aria-label={t.place.where}>
      <span className={labelCls}>{t.place.where}</span>
      <div className="card flex items-start gap-1 py-1 pr-1 pl-3" data-testid="place-link">
        <PinIcon className="mt-3 size-5 shrink-0 text-accent" />
        <button type="button" onClick={() => onFind(pinned ? 'map' : 'search')} className="min-h-11 min-w-0 flex-1 px-1 py-2 text-left">
          <span className="block text-[15px] leading-snug font-semibold">{linked ? locationLabel(location) : pinned ? t.place.pinned : t.place.positionOnly}</span>
          <span className="block text-xs text-muted">
            {linked
              ? `${t.place.from(SOURCE_NAME[location.refs[0]!.source])} · ${t.place.change}`
              : `${location.lat?.toFixed(4)}, ${location.lon?.toFixed(4)} · ${t.place.change}`}
          </span>
        </button>
        <IconButton label={t.place.unlink} onClick={onUnlink}>
          <CloseIcon />
        </IconButton>
      </div>
    </div>
  );
}

type FinderMode = 'search' | 'near' | 'map';

const labelCls = 'mb-1.5 block text-sm font-semibold text-muted';
const inputCls =
  'block min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-fg placeholder:text-muted/60 focus:border-accent focus:outline-none';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}
