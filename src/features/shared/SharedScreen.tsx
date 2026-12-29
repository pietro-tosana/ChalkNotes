// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type CSSProperties } from 'react';
import { isIosBrowser } from '../../app/platform';
import { navigate } from '../../app/router';
import { projects } from '../../db/projects';
import { requestPersistentStorage } from '../../db/storage';
import { uiState } from '../../db/uiState';
import { rememberLocale, t } from '../../i18n';
import { activeBeta } from '../../model/edit';
import { playbackSteps } from '../../model/playback';
import { sectionAt } from '../../model/section';
import { lastMove } from '../../model/sequence';
import type { ID, Project } from '../../model/types';
import { useDocument } from '../../store/documentStore';
import { sideColor, usePrefs } from '../../store/prefs';
import { useUi } from '../../store/uiStore';
import { Button, IconButton } from '../../ui/Button';
import { CloseIcon, CopyIcon, FitIcon, PlayIcon } from '../../ui/icons';
import { EditorCanvas } from '../editor/canvas/EditorCanvas';
import { LINE } from '../editor/canvas/lineLayout';
import { PlaybackBar } from '../editor/playback/PlaybackBar';
import { SectionRow } from '../editor/toolbar/EditorToolbar';
import { itemLine, selectedItem, type SelectedItem } from '../editor/toolbar/selected';
import { BetaLinkError, decodeBeta, type BetaLinkProblem, type SharedBeta } from '../io/betaLink';
import { copyText } from '../io/share';
import { SheetHeader } from '../sheet/Sheet';

type State = { status: 'opening' } | { status: 'ready'; beta: SharedBeta } | { status: 'error'; problem: BetaLinkProblem };

/**
 * A beta opened from a link (`#/b/<data>`): often the first screen of ChalkNotes a climber sees.
 * The wall is the editor's canvas, read-only (`uiStore.viewing`): tap a hold for its details, slide
 * along the route line, play the sequence. Nothing is stored on the device until "Save to my
 * notebook"; a link saved before opens that project instead of making a second one.
 */
export function SharedScreen({ payload }: { payload: string }) {
  const [state, setState] = useState<State>({ status: 'opening' });
  const [savedAs, setSavedAs] = useState<ID | null>(null);
  const project = useDocument((s) => s.project);
  const playing = useUi((s) => s.playback !== null);
  const requestFit = useUi((s) => s.requestFit);
  usePrefs(); // the phone can switch between light and dark while the wall is open

  useEffect(() => {
    let cancelled = false;
    useUi.getState().setViewing(true);
    decodeBeta(payload).then(
      (beta) => {
        if (cancelled) return;
        useDocument.getState().load(beta.project);
        setState({ status: 'ready', beta });
      },
      (err: unknown) => {
        console.error('Beta link not opened', err);
        if (!cancelled) setState({ status: 'error', problem: err instanceof BetaLinkError ? err.problem : 'invalid' });
      },
    );
    void savedProject(payload).then((id) => !cancelled && id && setSavedAs(id));
    return () => {
      cancelled = true;
      useDocument.getState().unload();
      useUi.getState().reset();
    };
  }, [payload]);

  const home = () => navigate.tab('home');
  const ready = state.status === 'ready' && project;
  const colors = project?.limbColors;
  const colorVars = colors
    ? ({ '--color-limb-l': sideColor('left', colors), '--color-limb-r': sideColor('right', colors) } as CSSProperties)
    : undefined;

  return (
    <div className="flex h-full flex-col" style={colorVars}>
      <SheetHeader project={ready ? project : null} title={t.appName} onBack={home} />
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1" style={ready ? { marginLeft: LINE.width } : undefined}>
          {state.status === 'opening' && (
            <p role="status" className="flex h-full items-center justify-center text-muted">
              {t.shared.opening}
            </p>
          )}
          {state.status === 'error' && (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
              <p role="alert" className="max-w-sm text-[17px]">
                {t.shared[state.problem]}
              </p>
              <Button variant="primary" onClick={home}>
                {t.shared.home}
              </Button>
            </div>
          )}
          {ready && (
            <>
              <EditorCanvas project={project} />
              {!playing && (
                <IconButton label={t.editor.fit} onClick={requestFit} className="absolute! top-2 right-2 rounded-full border border-line bg-panel/95 shadow-sm">
                  <FitIcon />
                </IconButton>
              )}
            </>
          )}
        </div>
      </main>
      {ready &&
        (playing ? (
          <PlaybackBar project={project} />
        ) : (
          <SharedBar project={project} photoLeftOut={state.beta.photoLeftOut} payload={payload} savedAs={savedAs} />
        ))}
    </div>
  );
}

async function savedProject(payload: string): Promise<ID | undefined> {
  try {
    const id = await uiState.getSavedBeta(payload);
    return id && (await projects.exists(id)) ? id : undefined;
  } catch {
    return undefined; // no database (private mode): the beta can still be looked at
  }
}

/** What the beta is (or the hold just tapped), then play and save in the thumb zone. */
function SharedBar({ project, photoLeftOut, payload, savedAs }: { project: Project; photoLeftOut: boolean; payload: string; savedAs: ID | null }) {
  const selection = useUi((s) => s.selection);
  const sectionIndex = useUi((s) => s.section);
  const startPlayback = useUi((s) => s.startPlayback);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const beta = activeBeta(project);
  const item = selectedItem(project, selection);
  const section = sectionIndex === null ? null : sectionAt(beta, sectionIndex);

  const save = async () => {
    if (savedAs) return navigate.editor(savedAs);
    setSaving(true);
    setError(false);
    try {
      const stored = await projects.importBundle({ project, assets: {} }, 'replace');
      await uiState.setSavedBeta(payload, stored.id).catch(() => {});
      rememberLocale();
      void requestPersistentStorage();
      navigate.editor(stored.id);
    } catch (err) {
      console.error('Shared beta not saved', err);
      setSaving(false);
      setError(true);
    }
  };

  return (
    <section className="pb-safe-tab flex flex-col gap-2 border-t border-line bg-panel px-3 pt-2.5" aria-label={t.shared.region}>
      {item ? (
        <ItemRow project={project} item={item} />
      ) : section ? (
        <SectionRow beta={beta} section={section} />
      ) : (
        <div className="min-h-11 px-1">
          <p className="text-[16px] font-semibold">{t.shared.intro(lastMove(beta))}</p>
          <p className="text-[14px] text-muted">{t.shared.tip}</p>
          {photoLeftOut && <p className="text-[14px] text-muted">{t.shared.photo}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="px-1 text-[15px] font-semibold text-danger">
          {t.shared.saveError}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={startPlayback} disabled={playbackSteps(beta).length === 0}>
          <PlayIcon />
          {t.playback.start}
        </Button>
        <Button variant="primary" className="flex-1" disabled={saving} onClick={() => void save()}>
          {savedAs ? t.shared.open : t.shared.save}
        </Button>
      </div>
      <p className="px-1 text-center text-[13px] text-muted">{t.shared.free}</p>
      {isIosBrowser() && !savedAs && <HomeScreenHint />}
    </section>
  );
}

/** The hold or marker just tapped, with its note. */
export function ItemRow({ project, item }: { project: Project; item: SelectedItem }) {
  const select = useUi((s) => s.select);
  const note = item.type === 'node' ? item.node.note : item.marker.note;
  return (
    <div className="flex items-start gap-1" data-testid="shared-item">
      <div className="min-w-0 flex-1 px-1 py-2" aria-live="polite">
        <p className="text-[16px] font-semibold">{itemLine(project, item)}</p>
        {note && <p className="max-h-24 overflow-y-auto font-serif text-[17px] leading-snug break-words italic">{note}</p>}
      </div>
      <IconButton label={t.item.deselect} onClick={() => select(null)}>
        <CloseIcon />
      </IconButton>
    </div>
  );
}

/**
 * On iPhone a link opens in Safari, whose storage is not the one of the app on the Home Screen:
 * who has it there is told to take the link along.
 */
function HomeScreenHint() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => void copyText(window.location.href).then(setCopied)}
      className="flex min-h-11 items-center gap-2 rounded-xl bg-panel-2 px-3 py-1.5 text-left text-[13px] active:brightness-95"
    >
      <CopyIcon className="size-5 shrink-0" />
      <span role="status">{copied ? t.shared.copied : t.shared.iosHint}</span>
    </button>
  );
}
