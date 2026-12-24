// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type CSSProperties } from 'react';
import { useStore } from 'zustand';
import { sideShown } from '../../app/flip';
import { images } from '../../db/images';
import { projects } from '../../db/projects';
import { t } from '../../i18n';
import { startAutosave } from '../../store/autosave';
import { editorSession, flushPending, leave, openJournal } from './session';
import { redo, undo, useDocument } from '../../store/documentStore';
import { sideColor, usePrefs } from '../../store/prefs';
import { useUi } from '../../store/uiStore';
import { IconButton } from '../../ui/Button';
import { EyeIcon, EyeOffIcon, FitIcon, FullscreenIcon, PencilIcon, PlayIcon, RedoIcon, ShareIcon, UndoIcon } from '../../ui/icons';
import { uiState } from '../../db/uiState';
import { activeBeta } from '../../model/edit';
import { playbackSteps } from '../../model/playback';
import { LimbIcon } from './toolbar/LimbIcon';
import { SheetHeader, TurnButton } from '../sheet/Sheet';
import { ExportSheet } from '../io/ExportSheet';
import { EditorCanvas } from './canvas/EditorCanvas';
import { LINE } from './canvas/lineLayout';
import { BackgroundSheet } from './toolbar/BackgroundSheet';
import { ColorsSheet } from './toolbar/ColorsSheet';
import { EditorToolbar, hideBar, type SheetName } from './toolbar/EditorToolbar';
import { ItemSheet } from './toolbar/ItemSheet';
import { LayersSheet } from './toolbar/LayersSheet';
import { DiaryBar } from './diary/DiaryBar';
import { FallSheet } from './diary/FallSheet';
import { PlaybackBar } from './playback/PlaybackBar';
import { Tour } from '../tour/Tour';

type LoadState = 'loading' | 'ready' | 'missing';

export function EditorScreen({ projectId, log = false }: { projectId: string; log?: boolean }) {
  const [state, setState] = useState<LoadState>('loading');
  const [sheet, setSheet] = useState<SheetName | 'export' | null>(null);
  const project = useDocument((s) => s.project);
  const canUndo = useStore(useDocument.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useDocument.temporal, (s) => s.futureStates.length > 0);
  usePrefs(); // the phone can switch between light and dark while the wall is open
  const saveError = useUi((s) => s.saveError);
  const playing = useUi((s) => s.playback !== null);
  const logging = useUi((s) => s.diary !== null);
  const barHidden = useUi((s) => s.barHidden);
  const selected = useUi((s) => s.selection !== null);
  const inSection = useUi((s) => s.section !== null);
  const tool = useUi((s) => s.tool);
  const requestFit = useUi((s) => s.requestFit);
  const startPlayback = useUi((s) => s.startPlayback);
  const drawingsHidden = useUi((s) => s.drawingsHidden);
  const setDrawingsHidden = useUi((s) => s.setDrawingsHidden);
  const fullscreen = useUi((s) => s.fullscreen);
  const setFullscreen = useUi((s) => s.setFullscreen);
  const close = () => setSheet(null);
  const canPlay = !!project && playbackSteps(activeBeta(project)).length > 0;
  // A selected item (or a section) always shows its actions, even with the bar folded away.
  const showBar = !barHidden || selected || inSection;
  // The route line has its own column, left of the wall; the eye hides it with the rest of the drawing.
  const lineShown = state === 'ready' && (!drawingsHidden || playing || logging);

  useFullscreen(fullscreen);

  // The wall is on screen (or there is none): the sheet can turn to it.
  const wallShown = useUi((s) => s.viewport !== null);
  useEffect(() => {
    if ((state === 'ready' && wallShown) || state === 'missing') sideShown('wall');
  }, [state, wallShown]);

  useEffect(() => {
    void uiState.getBarHidden().then((hidden) => useUi.getState().setBarHidden(hidden));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ui = useUi.getState();
    const saver = startAutosave(
      async (p) => {
        await projects.save(p);
        useUi.getState().setSaveError(false);
      },
      {
        onError: (err) => {
          console.error('Autosave failed', err);
          useUi.getState().setSaveError(true);
        },
      },
    );
    editorSession.autosave = saver;
    void projects.get(projectId).then(
      (p) => {
        if (cancelled) return;
        if (!p) return setState('missing');
        useDocument.getState().load(p);
        if (log) useUi.getState().setDiary({ step: 'idle' });
        setState('ready');
      },
      (err: unknown) => {
        console.error('Project could not be read', err);
        if (!cancelled) setState('missing');
      },
    );

    const onHide = () => {
      if (document.visibilityState === 'hidden') void saver.flush();
    };
    const onPageHide = () => void saver.flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      saver.stop();
      if (editorSession.autosave === saver) editorSession.autosave = null;
      // Last write, then drop photos this session replaced.
      void saver.flush().then(() => images.collectGarbage());
      useDocument.getState().unload();
      ui.reset();
    };
  }, [projectId]);

  // A route with its own side colours: the toolbar and sheets (CSS variables) follow the canvas.
  const routeColors = project?.limbColors;
  const colorVars = routeColors
    ? ({ '--color-limb-l': sideColor('left', routeColors), '--color-limb-r': sideColor('right', routeColors) } as CSSProperties)
    : undefined;

  return (
    <div className="flex h-full flex-col" style={colorVars}>
      {!fullscreen && (
        <SheetHeader project={project} onBack={() => void leave()}>
          {project && (
            <>
              <IconButton label={t.editor.undo} disabled={!canUndo || playing} className="disabled:opacity-35" onClick={undo}>
                <UndoIcon />
              </IconButton>
              <IconButton label={t.editor.redo} disabled={!canRedo || playing} className="disabled:opacity-35" onClick={redo}>
                <RedoIcon />
              </IconButton>
              <IconButton label={t.io.export} data-tour="editor-share" onClick={() => setSheet('export')}>
                <ShareIcon />
              </IconButton>
            </>
          )}
        </SheetHeader>
      )}

      {saveError && (
        <p role="alert" className="bg-danger px-4 py-2 text-sm font-semibold text-page">
          {t.editor.saveError}
        </p>
      )}

      {/* The whole sheet turns to the diary, the route line beside the wall included. */}
      <main data-sheet className="flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1" style={lineShown ? { marginLeft: LINE.width } : undefined}>
          {state === 'missing' && (
            <p className="flex h-full items-center justify-center p-6 text-center text-muted">{t.editor.notFound}</p>
          )}
          {state === 'ready' && project && <EditorCanvas project={project} />}
          {state === 'ready' && project && fullscreen && (
            <p
              key="fullscreen-hint"
              role="status"
              className="fade-out pointer-events-none absolute top-[max(env(safe-area-inset-top),0.75rem)] left-1/2 -translate-x-1/2 rounded-full bg-fg/85 px-4 py-2 text-[14px] font-semibold whitespace-nowrap text-page shadow-md"
            >
              {t.editor.fullscreenHint}
            </p>
          )}
          {/* The same spot as in the diary. */}
          {state === 'ready' && project && !playing && !fullscreen && (
            <TurnButton to="diary" onTurn={() => void openJournal(project.id)} data-tour="editor-diary" className="absolute top-1 right-1" />
          )}
          {state === 'ready' && project && !playing && !logging && !fullscreen && (
            <>
              <div className="absolute top-12 right-2 flex flex-col items-center gap-1.5" data-tour="editor-view">
                <IconButton
                  label={t.playback.start}
                  title={t.playback.startHint}
                  disabled={!canPlay}
                  onClick={startPlayback}
                  className="size-12! rounded-full bg-accent text-on-accent! shadow-[0_3px_8px_rgb(47_93_70/0.3)] active:brightness-90 disabled:opacity-40"
                >
                  <PlayIcon />
                </IconButton>
                <IconButton label={t.editor.fit} onClick={requestFit} className="rounded-full border border-line bg-panel/95 shadow-sm">
                  <FitIcon />
                </IconButton>
                <IconButton
                  label={drawingsHidden ? t.editor.showDrawings : t.editor.hideDrawings}
                  aria-pressed={drawingsHidden}
                  onClick={() => setDrawingsHidden(!drawingsHidden)}
                  className={`rounded-full border shadow-sm ${drawingsHidden ? 'border-accent bg-accent text-on-accent!' : 'border-line bg-panel/95'}`}
                >
                  {drawingsHidden ? <EyeOffIcon /> : <EyeIcon />}
                </IconButton>
                <IconButton
                  label={t.editor.fullscreen}
                  onClick={() => setFullscreen(true)}
                  className="rounded-full border border-line bg-panel/95 shadow-sm"
                >
                  <FullscreenIcon />
                </IconButton>
              </div>
              {!showBar && (
                <button
                  type="button"
                  onClick={() => hideBar(false)}
                  className="mb-safe absolute right-3 bottom-0 flex min-h-11 items-center gap-2 rounded-full border border-line bg-panel px-4 text-[14px] font-semibold shadow-md"
                >
                  {tool?.type === 'node' ? <LimbIcon limb={tool.limb} size={18} /> : <PencilIcon className="size-[18px]" />}
                  {t.tools.show}
                </button>
              )}
            </>
          )}
        </div>
      </main>

      {state === 'ready' && project && (
        <>
          {fullscreen ? null : playing ? (
            <PlaybackBar project={project} />
          ) : logging ? (
            <DiaryBar project={project} />
          ) : (
            showBar && <EditorToolbar project={project} onSheet={setSheet} />
          )}
          <FallSheet project={project} />
          <BackgroundSheet open={sheet === 'background'} onClose={close} project={project} />
          <ColorsSheet open={sheet === 'colors'} onClose={close} project={project} />
          <LayersSheet open={sheet === 'layers'} onClose={close} project={project} />
          <ItemSheet open={sheet === 'item'} onClose={close} project={project} />
          <ExportSheet open={sheet === 'export'} onClose={close} project={project} flush={flushPending} />
        </>
      )}
      <Tour name="editor" ready={state === 'ready' && !!project && !playing && !logging && !fullscreen && !selected && !inSection && sheet === null} />
    </div>
  );
}

/**
 * Full screen also asks the browser to hide its own bars where it can (Android, desktop; not iOS
 * Safari, where the app's bars still go away). Leaving the browser's full screen (back, Esc)
 * brings the app's bars back too.
 */
function useFullscreen(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    if (!document.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(() => {});
    const onChange = () => {
      if (!document.fullscreenElement) useUi.getState().setFullscreen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUi.getState().setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [on]);
}
