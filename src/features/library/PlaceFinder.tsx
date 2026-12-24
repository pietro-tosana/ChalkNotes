// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  currentPosition,
  distanceM,
  FILTER_FROM,
  filterInside,
  formatDistance,
  lookInside,
  MIN_QUERY,
  searchByName,
  searchNear,
  SOURCE_NAME,
  suggestCrags,
  type SearchResult,
} from '../../catalog/catalog';
import type { Inside } from '../../catalog/static';
import type { CatalogPlace, LatLon } from '../../catalog/types';
import { t } from '../../i18n';
import type { CatalogSource } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { BackIcon, ChevronRightIcon, MapIcon, PinIcon, SearchIcon } from '../../ui/icons';
import { PlaceMap } from './PlaceMap';

interface Props {
  /** Crags already linked on the climber's projects, shown before any search (also offline). */
  recent: CatalogPlace[];
  /** 'near' looks around the phone's position right away; 'map' opens the map. */
  start: 'search' | 'near' | 'map';
  /** Where the map opens: the place already linked, if it has a position. */
  at?: LatLon | null;
  onPick: (place: CatalogPlace) => void;
  onSavePosition: (pos: LatLon) => void;
  /** A pin placed on the map where no mapped crag is. */
  onPin: (pos: LatLon) => void;
}

type List = { kind: 'recent' | 'results' | 'nearby'; places: CatalogPlace[] };

/**
 * Crag › sector › route lookup inside the project sheet: search by name or around the phone,
 * open a crag to see its sectors and routes and search among them, pick the most precise record
 * found.
 */
export function PlaceFinder({ recent, start, at, onPick, onSavePosition, onPin }: Props) {
  const [query, setQuery] = useState('');
  /** The list (search, nearby, sectors) or the map: the same finder, two ways in. */
  const [onMap, setOnMap] = useState(start === 'map');
  const [list, setList] = useState<List>({ kind: 'recent', places: recent });
  const [stack, setStack] = useState<CatalogPlace[]>([]);
  const [inside, setInside] = useState<Inside | null>(null);
  /** What is typed to find a route in the opened place. */
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pos, setPos] = useState<LatLon | null>(null);
  const op = useRef<AbortController | null>(null);
  const insideCache = useRef(new Map<string, Inside>());
  /** Crags of our catalog matching what is typed, offered before any search. */
  const [suggestions, setSuggestions] = useState<CatalogPlace[]>([]);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (!typing || query.trim().length < MIN_QUERY) {
      setSuggestions([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      void suggestCrags(query, pos ?? undefined).then((found) => live && setSuggestions(found));
    }, SUGGEST_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, typing, pos]);

  /** One request at a time: a new one cancels the previous. */
  const begin = (text: string) => {
    op.current?.abort();
    const ctrl = new AbortController();
    op.current = ctrl;
    setBusy(text);
    setMessage(null);
    return ctrl;
  };
  const end = (ctrl: AbortController) => {
    if (op.current === ctrl) {
      op.current = null;
      setBusy(null);
    }
  };
  useEffect(() => () => op.current?.abort(), []);

  /** The technical reason goes on a second line, small: it is what to send when something breaks. */
  const report = (res: SearchResult) => {
    if (!res.failed.length) return;
    if (res.failed.length === 2 && !navigator.onLine) {
      setMessage(t.place.offline);
      return;
    }
    const why = res.failed.map((s) => `${SOURCE_NAME[s]}: ${res.reasons[s] ?? '?'}`).join(' · ');
    setMessage(`${t.place.failed(names(res.failed))}\n${why}`);
  };

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    setTyping(false);
    if (query.trim().length < MIN_QUERY) {
      setMessage(t.place.minChars(MIN_QUERY));
      return;
    }
    setOnMap(false);
    const ctrl = begin(t.place.searching);
    try {
      const res = await searchByName(query, pos ?? undefined, ctrl.signal);
      setStack([]);
      setInside(null);
      setList({ kind: 'results', places: res.places });
      report(res);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        console.error(err);
        setMessage(t.errors.generic);
      }
    } finally {
      end(ctrl);
    }
  };

  const near = async () => {
    setTyping(false);
    setOnMap(false);
    const ctrl = begin(t.place.locating);
    let here: LatLon;
    try {
      here = await currentPosition();
    } catch (err) {
      if (op.current === ctrl) setMessage((err as GeolocationPositionError).code === 1 ? t.place.geoDenied : t.place.geoFailed);
      end(ctrl);
      return;
    }
    if (ctrl.signal.aborted) return;
    setPos(here);
    setBusy(t.place.searching);
    try {
      const res = await searchNear(here, ctrl.signal);
      setStack([]);
      setInside(null);
      setList({ kind: 'nearby', places: res.places });
      report(res);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        console.error(err);
        setMessage(t.errors.generic);
      }
    } finally {
      end(ctrl);
    }
  };

  const startNear = start === 'near';
  useEffect(() => {
    if (startNear) void near();
    // Only on open.
  }, []);

  const load = async (place: CatalogPlace) => {
    const cached = insideCache.current.get(place.id);
    if (cached) {
      setInside(cached);
      return;
    }
    setInside(null);
    const ctrl = begin(t.place.searching);
    try {
      const found = await lookInside(place, ctrl.signal);
      insideCache.current.set(place.id, found);
      if (op.current === ctrl) setInside(found);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        console.warn(err);
        setMessage(
          navigator.onLine
            ? `${t.place.failed(SOURCE_NAME[place.source])}\n${SOURCE_NAME[place.source]}: ${err instanceof Error ? err.message : String(err)}`
            : t.place.offline,
        );
        setInside(NOTHING);
      }
    } finally {
      end(ctrl);
    }
  };

  const open = (place: CatalogPlace) => {
    setTyping(false);
    setOnMap(false);
    setFilter('');
    setStack((s) => [...s, place]);
    void load(place);
  };

  const up = () => {
    op.current?.abort();
    setBusy(null);
    setMessage(null);
    setFilter('');
    const next = stack.slice(0, -1);
    setStack(next);
    const top = next[next.length - 1];
    if (top) void load(top);
    else setInside(null);
  };

  const top = stack[stack.length - 1];
  const shown = top ? filterInside(inside ?? NOTHING, filter) : list.places;
  const entries = inside ? [...inside.children, ...inside.deeper] : [];
  const routes = entries.filter((p) => p.kind === 'route').length;

  /** The map opens on the linked place, else around the phone, else on what the list shows. */
  const located = (ps: CatalogPlace[]) => ps.find((p) => p.lat !== undefined && p.lon !== undefined);
  const firstKnown = located(top ? [top, ...shown] : [...list.places, ...recent]);
  const mapStart = at ?? pos ?? (firstKnown ? { lat: firstKnown.lat!, lon: firstKnown.lon! } : null);

  const showMap = () => {
    setTyping(false);
    op.current?.abort();
    setBusy(null);
    setMessage(null);
    setStack([]);
    setInside(null);
    setOnMap(true);
  };

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(e) => void search(e)} className="flex flex-col gap-2" role="search">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-muted">{t.place.search}</span>
          <span className="flex gap-2">
            <input
              className="block min-h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-3 text-fg placeholder:text-muted/60 focus:border-accent focus:outline-none"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setTyping(true);
              }}
              placeholder={t.place.searchPlaceholder}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoFocus={!startNear}
            />
            <Button variant="primary" type="submit" aria-label={t.place.searchGo}>
              <SearchIcon />
            </Button>
          </span>
        </label>
        {suggestions.length > 0 && (
          <ul className="card flex flex-col divide-y divide-line px-2 py-0.5" aria-label={t.place.suggestions}>
            {suggestions.map((p) => (
              <li key={`${p.source}:${p.id}`}>
                <PlaceRow place={p} from={pos} showPath onPick={onPick} onOpen={open} />
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => void near()}>
            <PinIcon />
            {t.place.nearMe}
          </Button>
          <Button onClick={showMap} aria-pressed={onMap} className={onMap ? 'border-accent bg-accent-soft' : undefined}>
            <MapIcon />
            {t.place.onMap}
          </Button>
        </div>
      </form>

      {onMap && (
        <PlaceMap
          start={mapStart}
          seed={[...list.places, ...recent]}
          onOpen={open}
          onPick={onPick}
          onPin={onPin}
        />
      )}

      {top && (
        <div className="card flex flex-col gap-2 p-2">
          <div className="flex items-center gap-1">
            <IconButton label={t.place.up} onClick={up}>
              <BackIcon />
            </IconButton>
            <div className="min-w-0">
              <p className="truncate font-serif text-[19px] font-semibold">{top.name}</p>
              <p className="truncate text-xs text-muted">{[...top.parents].reverse().map((p) => p.name).join(' › ') || t.place.kind[top.kind]}</p>
            </div>
          </div>
          <Button variant="primary" block onClick={() => onPick(top)}>
            {t.place.pickThis}
          </Button>
        </div>
      )}

      {!onMap && busy && (
        <p className="text-sm font-semibold text-muted" role="status">
          {busy}
        </p>
      )}
      {!onMap && message && (
        <p className="rounded-xl bg-rust-soft px-3 py-2 text-sm font-semibold text-fg" role="alert">
          {message.split('\n').map((line, i) => (
            <span key={i} className={i ? 'mt-0.5 block text-xs font-normal break-words text-muted' : 'block'}>
              {line}
            </span>
          ))}
        </p>
      )}

      {!onMap && !busy && (top || list.places.length > 0 || list.kind !== 'recent') && (
        <section>
          {top && entries.length >= FILTER_FROM && (
            <label className="mb-1 block">
              <span className="mb-1.5 block text-sm font-semibold text-muted">{t.place.searchIn(top.name)}</span>
              <input
                className="block min-h-11 w-full min-w-0 rounded-xl border border-line bg-paper px-3 text-fg placeholder:text-muted/60 focus:border-accent focus:outline-none"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={routes ? t.place.routes(routes) : undefined}
                type="search"
                enterKeyHint="done"
                autoComplete="off"
              />
            </label>
          )}
          {!top && <h3 className="mb-1 text-sm font-semibold text-muted">{t.place[list.kind]}</h3>}
          {shown.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line" aria-label={top ? top.name : t.place[list.kind]}>
              {shown.map((p) => (
                <li key={`${p.source}:${p.id}`}>
                  <PlaceRow place={p} from={pos} showPath={!top || p.parents[0]?.id !== top.id} onPick={onPick} onOpen={open} />
                </li>
              ))}
            </ul>
          ) : (
            inside !== null || !top ? (
              <p className="py-2 text-sm text-muted">
                {top && !filter ? t.place.noChildren : !top && list.kind === 'nearby' ? t.place.noneNear : t.place.noResults}
              </p>
            ) : null
          )}
        </section>
      )}

      {!onMap && !busy && (top || list.kind !== 'recent') && <p className="text-sm text-muted">{t.place.missing}</p>}
      {!onMap && !busy && !top && list.kind === 'nearby' && pos && (
        <Button onClick={() => onSavePosition(pos)}>
          <PinIcon />
          {t.place.savePosition}
        </Button>
      )}

      <p className="pt-1 text-xs text-muted">{t.place.attribution}</p>
    </div>
  );
}

const NOTHING: Inside = { children: [], deeper: [] };

/** Short enough to feel instant, long enough not to read the catalog at every letter of a fast thumb. */
const SUGGEST_DELAY_MS = 180;

const names = (sources: CatalogSource[]) => sources.map((s) => SOURCE_NAME[s]).join(', ');

function PlaceRow({
  place,
  from,
  showPath,
  onPick,
  onOpen,
}: {
  place: CatalogPlace;
  from: LatLon | null;
  showPath: boolean;
  onPick: (p: CatalogPlace) => void;
  onOpen: (p: CatalogPlace) => void;
}) {
  const route = place.kind === 'route';
  const kind = route ? (place.boulder ? t.place.problem : t.place.kind.route) : place.boulder ? t.place.boulder : t.place.kind[place.kind];
  const dist = from && place.lat !== undefined && place.lon !== undefined ? formatDistance(distanceM(from, { lat: place.lat, lon: place.lon })) : null;
  const path = showPath ? place.parents.slice(0, 2).map((p) => p.name).join(' › ') : '';
  const details = [kind, path, place.routes ? t.place.routes(place.routes) : '', dist, SOURCE_NAME[place.source]].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      onClick={() => (route ? onPick(place) : onOpen(place))}
      aria-label={route ? undefined : t.place.open(place.name)}
      className="flex min-h-12 w-full items-center gap-2 py-1.5 text-left active:bg-panel-2"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-[16px] font-semibold">{place.name}</span>
          {place.grade && <span className="shrink-0 text-sm font-semibold text-rust">{place.grade}</span>}
        </span>
        <span className="block truncate text-xs text-muted">{details}</span>
      </span>
      {!route && <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
    </button>
  );
}
