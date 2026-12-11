import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { navigate } from '../../app/router';
import { images } from '../../db/images';
import { projects } from '../../db/projects';
import { t } from '../../i18n/it';
import { startAutosave, type Autosave } from '../../store/autosave';
import { redo, undo, useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { IconButton } from '../../ui/Button';
import { BackIcon, BookIcon, FitIcon, PencilIcon, PlayIcon, RedoIcon, ShareIcon, UndoIcon } from '../../ui/icons';
import { uiState } from '../../db/uiState';
import { activeBeta } from '../../model/edit';
import { playbackSteps } from '../../model/playback';
import { LimbIcon } from './toolbar/LimbIcon';
import { ExportSheet } from '../io/ExportSheet';
import { EditorCanvas } from './canvas/EditorCanvas';
import { BackgroundSheet } from './toolbar/BackgroundSheet';
import { EditorToolbar, hideBar, type SheetName } from './toolbar/EditorToolbar';
import { ItemSheet } from './toolbar/ItemSheet';
import { LayersSheet } from './toolbar/LayersSheet';
import { MarkerSheet } from './toolbar/MarkerSheet';
import { DiaryBar } from './diary/DiaryBar';
import { FallSheet } from './diary/FallSheet';
import { PlaybackBar } from './playback/PlaybackBar';

type LoadState = 'loading' | 'ready' | 'missing';

let autosave: Autosave | null = null;

async function flushPending() {
  await autosave?.flush();
}

/** Writes any pending change before leaving the editor. */
async function leave() {
  await autosave?.flush();
  navigate.back();
}

export function EditorScreen({ projectId }: { projectId: string }) {
  const [state, setState] = useState<LoadState>('loading');
  const [sheet, setSheet] = useState<SheetName | 'export' | null>(null);
  const project = useDocument((s) => s.project);
  const canUndo = useStore(useDocument.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useDocument.temporal, (s) => s.futureStates.length > 0);
  const saveError = useUi((s) => s.saveError);
  const playing = useUi((s) => s.playback !== null);
  const logging = useUi((s) => s.diary !== null);
  const setDiary = useUi((s) => s.setDiary);
  const barHidden = useUi((s) => s.barHidden);
  const selected = useUi((s) => s.selection !== null);
  const tool = useUi((s) => s.tool);
  const requestFit = useUi((s) => s.requestFit);
  const startPlayback = useUi((s) => s.startPlayback);
  const close = () => setSheet(null);
  const canPlay = !!project && playbackSteps(activeBeta(project)).length > 0;
  // A selected item always shows its actions, even with the bar folded away.
  const showBar = !barHidden || selected;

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
    autosave = saver;
    void projects.get(projectId).then(
      (p) => {
        if (cancelled) return;
        if (!p) return setState('missing');
        useDocument.getState().load(p);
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
      if (autosave === saver) autosave = null;
      // Last write, then drop photos this session replaced.
      void saver.flush().then(() => images.collectGarbage());
      useDocument.getState().unload();
      ui.reset();
    };
  }, [projectId]);

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe flex items-center gap-1 border-b border-line bg-panel pr-1 pb-1 pl-1">
        <IconButton label={t.editor.back} onClick={() => void leave()}>
          <BackIcon />
        </IconButton>
        <div className="min-w-0 flex-1">
          {project && (
            <>
              <h1 className="truncate text-lg leading-tight font-semibold">{project.meta.name}</h1>
              <p className="truncate text-sm text-muted">
                {[project.meta.grade, t.style[project.meta.style], project.meta.crag ?? project.meta.area].filter(Boolean).join(' · ')}
              </p>
            </>
          )}
        </div>
        {project && (
          <>
            <IconButton label={t.editor.undo} disabled={!canUndo || playing} className="disabled:opacity-35" onClick={undo}>
              <UndoIcon />
            </IconButton>
            <IconButton label={t.editor.redo} disabled={!canRedo || playing} className="disabled:opacity-35" onClick={redo}>
              <RedoIcon />
            </IconButton>
            <IconButton
              label={t.log.open}
              aria-pressed={logging}
              onClick={() => setDiary(logging ? null : { step: 'idle' })}
              className={logging ? 'bg-accent text-accent-ink!' : ''}
            >
              <BookIcon />
            </IconButton>
            <IconButton label={t.io.export} onClick={() => setSheet('export')}>
              <ShareIcon />
            </IconButton>
          </>
        )}
      </header>

      {saveError && (
        <p role="alert" className="bg-danger px-4 py-2 text-sm font-semibold text-ink">
          {t.editor.saveError}
        </p>
      )}

      <main className="relative min-h-0 flex-1">
        {state === 'missing' && (
          <p className="flex h-full items-center justify-center p-6 text-center text-muted">{t.editor.notFound}</p>
        )}
        {state === 'ready' && project && <EditorCanvas project={project} />}
        {state === 'ready' && project && !playing && !logging && (
          <>
            <div className="absolute top-2 right-2 flex flex-col gap-2">
              <IconButton
                label={t.playback.start}
                title={t.playback.startHint}
                disabled={!canPlay}
                onClick={startPlayback}
                className="rounded-full bg-accent text-accent-ink! shadow-lg active:brightness-90 disabled:opacity-40"
              >
                <PlayIcon />
              </IconButton>
              <IconButton label={t.editor.fit} onClick={requestFit} className="rounded-full border border-line bg-panel/90 shadow-lg">
                <FitIcon />
              </IconButton>
            </div>
            {!showBar && (
              <button
                type="button"
                onClick={() => hideBar(false)}
                className="mb-safe absolute right-3 bottom-0 flex min-h-11 items-center gap-2 rounded-full border border-line bg-panel/95 px-4 text-sm font-semibold shadow-xl"
              >
                {tool?.type === 'node' ? <LimbIcon limb={tool.limb} size={18} /> : <PencilIcon className="size-[18px]" />}
                {t.tools.show}
              </button>
            )}
          </>
        )}
      </main>

      {state === 'ready' && project && (
        <>
          {playing ? (
            <PlaybackBar project={project} />
          ) : logging ? (
            <DiaryBar project={project} />
          ) : (
            showBar && <EditorToolbar project={project} onSheet={setSheet} />
          )}
          <FallSheet project={project} />
          <BackgroundSheet open={sheet === 'background'} onClose={close} project={project} />
          <LayersSheet open={sheet === 'layers'} onClose={close} project={project} />
          <MarkerSheet open={sheet === 'markers'} onClose={close} project={project} />
          <ItemSheet open={sheet === 'item'} onClose={close} project={project} />
          <ExportSheet open={sheet === 'export'} onClose={close} project={project} flush={flushPending} />
        </>
      )}
    </div>
  );
}
