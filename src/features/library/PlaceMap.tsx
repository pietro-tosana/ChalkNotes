// SPDX-License-Identifier: MPL-2.0
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cragsInBox, currentPosition, nearestPlace, searchBox, SOURCE_NAME, type Box } from '../../catalog/catalog';
import type { CatalogPlace, LatLon } from '../../catalog/types';
import { t } from '../../i18n';
import { usePrefs } from '../../store/prefs';
import { Button } from '../../ui/Button';
import { GlobeIcon, LocateIcon, PinIcon, SearchIcon } from '../../ui/icons';
import { openClimbingUrl, satelliteUrl, theCragSearchUrl, ukcSearchUrl, type MapPoint, type MapViewState } from '../map/geo';
import { LazyMap } from '../map/LazyMap';
import { MapButton } from '../map/MapButton';
import type { MapController } from '../map/MapView';

/** Below this zoom the catalog would list hundreds of crags: the climber zooms in first. */
export const CRAGS_MIN_ZOOM = 8;
/** Zoom of a first view on a known spot: the valley and its crags. */
const SPOT_ZOOM = 13;
const WORLD_VIEW = { center: { lat: 45.8, lon: 8.5 }, zoom: 4 };
const MAX_CRAGS = 1500;

const keyOf = (p: CatalogPlace) => `${p.source}:${p.id}`;

interface Props {
  /** Where the map opens: the place already linked, the phone's last position, a recent crag. */
  start: LatLon | null;
  /** The text typed in the search field, for "Search on theCrag". */
  query: string;
  /** Places the finder already knows (search results, the climber's crags): dots from the start. */
  seed?: CatalogPlace[];
  /** A crag dot tapped: opened like a search result (sectors, routes, "Use this place"). */
  onOpen: (place: CatalogPlace) => void;
  /** "Yes, use …": the pin fell on a mapped crag and the climber took it. */
  onPick: (place: CatalogPlace) => void;
  /** "Place here" with no mapped crag under it, or "No, keep my pin". */
  onPin: (pos: LatLon) => void;
}

/**
 * "Where › On the map": a real map with the crags of the catalogs as green dots. The climber moves
 * the map under a fixed cross (one thumb, no long press) and taps "Place here". A mapped crag
 * within 300 m is offered first ("Is it …?"), so the same crag is not added twice.
 */
export function PlaceMap({ start, query, seed = [], onOpen, onPick, onPin }: Props) {
  const { theme } = usePrefs();
  const [view, setView] = useState<MapViewState | null>(null);
  const [places, setPlaces] = useState<Map<string, CatalogPlace>>(() => {
    const m = new Map<string, CatalogPlace>();
    for (const p of seed) if (p.kind !== 'route' && p.lat !== undefined && p.lon !== undefined) m.set(keyOf(p), p);
    return m;
  });
  const [me, setMe] = useState<LatLon | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ place: CatalogPlace; pos: LatLon } | null>(null);
  const [sketch, setSketch] = useState(false);
  const ctrl = useRef<MapController | null>(null);
  const op = useRef<AbortController | null>(null);
  useEffect(() => () => op.current?.abort(), []);

  const add = (found: CatalogPlace[]) =>
    setPlaces((prev) => {
      const next = new Map(prev);
      for (const p of found) if (p.kind !== 'route' && p.lat !== undefined && p.lon !== undefined) next.set(keyOf(p), p);
      // Keep the newest ones when the climber wanders far.
      while (next.size > MAX_CRAGS) next.delete(next.keys().next().value!);
      return next;
    });

  // The static catalog follows the map as it moves (no request to the public servers).
  const zoomedIn = !!view && view.zoom >= CRAGS_MIN_ZOOM;
  const boxKey = view && zoomedIn ? view.bounds.map((v) => v.toFixed(2)).join(',') : '';
  useEffect(() => {
    if (!boxKey || !view) return;
    let live = true;
    void cragsInBox(view.bounds as Box).then((found) => live && found && add(found));
    return () => {
      live = false;
    };
  }, [boxKey]);

  const points = useMemo<MapPoint[]>(
    () => [...places.entries()].map(([id, p]) => ({ id, lat: p.lat!, lon: p.lon!, label: p.name })),
    [places],
  );

  const searchHere = async () => {
    if (!view) return;
    op.current?.abort();
    const c = new AbortController();
    op.current = c;
    setBusy(t.place.cragsLoading);
    setMessage(null);
    try {
      const res = await searchBox(view.bounds as Box, c.signal);
      add(res.places);
      if (res.failed.length) {
        const why = res.failed.map((s) => `${SOURCE_NAME[s]}: ${res.reasons[s] ?? '?'}`).join(' · ');
        setMessage(navigator.onLine ? `${t.place.failed(res.failed.map((s) => SOURCE_NAME[s]).join(', '))}\n${why}` : t.place.offline);
      } else if (!res.places.length) setMessage(t.place.noResults);
    } catch (err) {
      if (!c.signal.aborted) {
        console.error(err);
        setMessage(t.errors.generic);
      }
    } finally {
      if (op.current === c) {
        op.current = null;
        setBusy(null);
      }
    }
  };

  const locate = async () => {
    setMessage(null);
    try {
      const here = await currentPosition();
      setMe(here);
      ctrl.current?.flyTo(here, SPOT_ZOOM);
    } catch (err) {
      setMessage((err as GeolocationPositionError).code === 1 ? t.place.geoDenied : t.place.geoFailed);
    }
  };

  const placeHere = () => {
    const pos = ctrl.current?.view().center ?? view?.center;
    if (!pos) return;
    const near = nearestPlace([...places.values()], pos);
    if (near) setOffer({ place: near, pos });
    else onPin(pos);
  };

  const center = view?.center ?? start ?? WORLD_VIEW.center;

  if (sketch) {
    // No map on this device (no WebGL, or offline before any visit): the list stays the way in.
    return <p className="rounded-xl bg-rust-soft px-3 py-2 text-sm font-semibold text-fg">{t.map.sketch}</p>;
  }

  return (
    <div className="flex flex-col gap-3" data-testid="place-map" data-crags={points.length}>
      <div className="card relative overflow-hidden p-0">
        <LazyMap
          className="h-[min(52vh,440px)]"
          theme={theme}
          ariaLabel={t.place.onMap}
          crags={points}
          me={me}
          initial={start ? { center: start, zoom: SPOT_ZOOM } : WORLD_VIEW}
          onCrag={(id) => {
            const p = places.get(id);
            if (p) onOpen(p);
          }}
          onView={(v) => {
            setView(v);
            setOffer(null);
          }}
          onReady={(c) => (ctrl.current = c)}
          onFail={() => setSketch(true)}
          fallback={null}
        />
        <Crosshair />
        {view && !zoomedIn && (
          <p className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-panel/95 px-3 py-2 text-center text-[13px] font-semibold text-fg shadow-sm">
            {t.place.zoomForCrags}
          </p>
        )}
        {zoomedIn && !offer && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
            <Button onClick={() => void searchHere()} disabled={!!busy} className="pointer-events-auto rounded-full bg-panel shadow-md">
              <SearchIcon />
              {busy ?? t.place.searchHere}
            </Button>
          </div>
        )}
        {offer ? (
          <div
            className="absolute inset-x-2 bottom-2 z-10 flex flex-col gap-2 rounded-2xl border border-line bg-panel p-3 shadow-lg"
            role="group"
            aria-label={t.place.isIt(offer.place.name)}
          >
            <p className="font-serif text-[19px] leading-tight font-semibold">{t.place.isIt(offer.place.name)}</p>
            <p className="text-sm text-muted">{t.place.isItHint}</p>
            <Button variant="primary" block onClick={() => onPick(offer.place)}>
              {t.place.yesUse(offer.place.name)}
            </Button>
            <Button block onClick={() => onPin(offer.pos)}>
              {t.place.noPin}
            </Button>
          </div>
        ) : (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center">
              <Button variant="primary" onClick={placeHere} disabled={!view} className="pointer-events-auto rounded-full shadow-md">
                <PinIcon />
                {t.place.placeHere}
              </Button>
            </div>
            <div className="absolute right-2 bottom-2 z-10">
              <MapButton label={t.map.myPosition} onClick={() => void locate()}>
                <LocateIcon />
              </MapButton>
            </div>
          </>
        )}
      </div>

      <p className="text-sm text-muted">{t.place.mapHint}</p>

      {busy && (
        <p className="sr-only" role="status">
          {busy}
        </p>
      )}
      {message && (
        <p className="rounded-xl bg-rust-soft px-3 py-2 text-sm font-semibold text-fg" role="alert">
          {message.split('\n').map((line, i) => (
            <span key={i} className={i ? 'mt-0.5 block text-xs font-normal break-words text-muted' : 'block'}>
              {line}
            </span>
          ))}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-muted">{t.place.notListed}</p>
        <div className="flex flex-wrap gap-2">
          <ExternalLink href={satelliteUrl(center)}>
            <GlobeIcon />
            {t.place.satellite}
          </ExternalLink>
          <ExternalLink href={openClimbingUrl(center)}>{t.place.addOnOpenClimbing}</ExternalLink>
          {query.trim().length >= 3 && (
            <>
              <ExternalLink href={ukcSearchUrl(query)}>{t.place.searchUkc}</ExternalLink>
              <ExternalLink href={theCragSearchUrl(query)}>{t.place.searchTheCrag}</ExternalLink>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The fixed cross in the middle of the map: the pin goes where it points. */
function Crosshair() {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 text-fg"
      viewBox="0 0 48 48"
      aria-hidden
    >
      <g fill="none" strokeLinecap="round">
        <path d="M24 4v14M24 30v14M4 24h14M30 24h14" className="stroke-paper" strokeWidth={6} />
        <path d="M24 4v14M24 30v14M4 24h14M30 24h14" stroke="currentColor" strokeWidth={2.5} />
        <circle cx={24} cy={24} r={3} className="fill-rust stroke-paper" strokeWidth={2} />
      </g>
    </svg>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-panel px-3 text-[15px] font-semibold text-fg active:bg-panel-2 [&>svg]:size-5"
    >
      {children}
    </a>
  );
}
