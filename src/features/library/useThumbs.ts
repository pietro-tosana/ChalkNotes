// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { thumbs } from '../../db/thumbs';
import type { ID, Project } from '../../model/types';
import { drawingLook, usePrefs } from '../../store/prefs';

/** Thumbnail: the wall drawn 160 CSS px wide, about 3× the size shown in the list. */
const THUMB_OPTIONS = { layoutWidth: 160, outputWidth: 168, mime: 'image/jpeg', quality: 0.8 } as const;

/**
 * Object URLs of the library previews, and in the background, one at a time,
 * redraws the previews that are missing, older than their project or drawn with other
 * preferences (theme, arrows, hand colours).
 */
export function useThumbs(list: Project[] | undefined): Map<ID, string> {
  const look = drawingLook(usePrefs());
  const rows = useLiveQuery(() => thumbs.all(), []);

  const urls = useMemo(() => new Map((rows ?? []).map((r) => [r.projectId, URL.createObjectURL(r.blob)])), [rows]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const busy = useRef(false);
  const failed = useRef(new Set<string>());
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!list || !rows || busy.current) return;
    const drawn = new Map(rows.map((r) => [r.projectId, `${r.updatedAt} ${r.look}`]));
    // A project with a cover (photo or emoji) shows it instead: its drawing is not needed.
    const next = list.find(
      (p) => !p.meta.cover && drawn.get(p.id) !== `${p.updatedAt} ${look}` && !failed.current.has(`${p.id}@${p.updatedAt}`),
    );
    if (!next) return;
    busy.current = true;
    let started = false;
    // Let the list paint first; the renderer (Konva) is loaded on demand.
    const timer = setTimeout(() => {
      started = true;
      void (async () => {
        try {
          const { renderSnapshot } = await import('../io/snapshot');
          const blob = await renderSnapshot(next, THUMB_OPTIONS);
          await thumbs.put(next.id, blob, next.updatedAt, look);
        } catch (err) {
          console.error('Thumbnail failed', next.id, err);
          failed.current.add(`${next.id}@${next.updatedAt}`);
        } finally {
          busy.current = false;
          setRound((r) => r + 1); // look for the next one
        }
      })();
    }, 200);
    return () => {
      if (started) return; // a running render finishes and schedules the next round itself
      clearTimeout(timer);
      busy.current = false;
    };
  }, [list, rows, round, look]);

  return urls;
}
