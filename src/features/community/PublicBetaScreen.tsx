// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { navigate, publicBetaUrl } from '../../app/router';
import { saveCopy, savedCopy } from '../../community/actions';
import { api, errorCode } from '../../community/api';
import type { ApiErrorCode, OpenBeta } from '../../community/protocol';
import type { LocalProfile } from '../../db/community';
import { requestPersistentStorage } from '../../db/storage';
import { rememberLocale, t } from '../../i18n';
import { activeBeta } from '../../model/edit';
import { playbackSteps } from '../../model/playback';
import { sectionAt } from '../../model/section';
import type { ID, Project } from '../../model/types';
import { useDocument } from '../../store/documentStore';
import { sideColor, usePrefs } from '../../store/prefs';
import { useUi } from '../../store/uiStore';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, IconButton } from '../../ui/Button';
import { FitIcon, FlagIcon, HeartIcon, MoreIcon, NotebookIcon, PlayIcon, ShareIcon } from '../../ui/icons';
import { EditorCanvas } from '../editor/canvas/EditorCanvas';
import { LINE } from '../editor/canvas/lineLayout';
import { PlaybackBar } from '../editor/playback/PlaybackBar';
import { SectionRow } from '../editor/toolbar/EditorToolbar';
import { markerName, selectedItem } from '../editor/toolbar/selected';
import { decodeBeta } from '../io/betaLink';
import { copyText, shareLink } from '../io/share';
import { GradeChip } from '../library/ProjectCard';
import { ItemRow } from '../shared/SharedScreen';
import { longDate, useProfile, useServer } from './hooks';
import { ErrorLine, PageHeader, placeLine, Waiting } from './parts';
import { ProfileSetup } from './ProfileSetup';
import { ReportSheet } from './ReportSheet';

type Sheet = 'menu' | 'report' | 'setup' | null;

/**
 * A public beta (`#/c/<id>`): the wall read-only as in a shared link, then whose it is, the notes
 * and "Save to my notebook" in the thumb zone. Anyone can look; a thank you needs a profile.
 */
export function PublicBetaScreen({ id }: { id: string }) {
  const profile = useProfile();
  const { data: beta, error, reload, set } = useServer(profile === undefined ? null : id, () => api.beta(id, profile?.key));
  const project = useDocument((s) => s.project);
  const playing = useUi((s) => s.playback !== null);
  const requestFit = useUi((s) => s.requestFit);
  const startPlayback = useUi((s) => s.startPlayback);
  const [broken, setBroken] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  usePrefs(); // the phone can switch between light and dark while the wall is open

  useEffect(() => {
    useUi.getState().setViewing(true);
    return () => {
      useDocument.getState().unload();
      useUi.getState().reset();
    };
  }, []);

  // A profile made on this page (to say thanks): asked again as that climber, with the wall still open.
  const asked = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (profile === undefined) return;
    const who = profile?.key.id ?? null;
    if (asked.current !== undefined && asked.current !== who) reload();
    asked.current = who;
  }, [profile]);

  const payload = beta?.payload;
  useEffect(() => {
    if (!payload) return;
    let live = true;
    decodeBeta(payload).then(
      ({ project: p }) => live && useDocument.getState().load(p),
      (err: unknown) => {
        console.error('Public beta not opened', err);
        if (live) setBroken(true);
      },
    );
    return () => {
      live = false;
    };
  }, [payload]);

  const c = t.community;
  if (!beta || broken) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader title={c.name} />
        {broken ? (
          <p role="alert" className="p-6 text-center">
            {t.shared.newer}
          </p>
        ) : error === 'not-found' ? (
          <p role="alert" className="p-6 text-center">
            {c.gone}
          </p>
        ) : (
          <Waiting error={error} onRetry={reload} />
        )}
      </div>
    );
  }

  const colors = project?.limbColors;
  const colorVars = colors
    ? ({ '--color-limb-l': sideColor('left', colors), '--color-limb-r': sideColor('right', colors) } as CSSProperties)
    : undefined;

  return (
    <div className="flex h-full flex-col" style={colorVars}>
      <PageHeader
        title={
          <>
            <span className="truncate">{beta.name}</span>
            <GradeChip grade={beta.grade} />
          </>
        }
        sub={placeLine(beta)}
      >
        <IconButton label={c.more} onClick={() => setSheet('menu')}>
          <MoreIcon />
        </IconButton>
      </PageHeader>
      <div className={`relative ${playing ? 'min-h-0 flex-1' : 'h-[46dvh] shrink-0'}`}>
        <div className="relative h-full" style={{ marginLeft: LINE.width }}>
          {project && (
            <>
              <EditorCanvas project={project} />
              {!playing && (
                <>
                  <IconButton label={t.editor.fit} onClick={requestFit} className="absolute! top-2 right-2 rounded-full border border-line bg-panel/95 shadow-sm">
                    <FitIcon />
                  </IconButton>
                  <button
                    type="button"
                    aria-label={t.playback.start}
                    title={t.playback.start}
                    disabled={playbackSteps(activeBeta(project)).length === 0}
                    onClick={startPlayback}
                    className="absolute right-3 bottom-3 flex size-13 items-center justify-center rounded-2xl bg-accent text-on-accent shadow-md active:brightness-90"
                  >
                    <PlayIcon />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {project && playing ? (
        <PlaybackBar project={project} />
      ) : (
        <Details beta={beta} project={project} profile={profile ?? null} onChange={set} onNeedProfile={() => setSheet('setup')} />
      )}

      {sheet === 'menu' && <MenuSheet beta={beta} onReport={() => setSheet('report')} onClose={() => setSheet(null)} />}
      {sheet === 'report' && <ReportSheet beta={beta} onClose={() => setSheet(null)} />}
      {sheet === 'setup' && (
        <ProfileSetup
          onClose={() => setSheet(null)}
          onDone={(p) => {
            setSheet(null);
            // The thank you that asked for the profile.
            void api.thank(p.key, beta.id, true).then(reload, reload);
          }}
        />
      )}
    </div>
  );
}

function Details({
  beta,
  project,
  profile,
  onChange,
  onNeedProfile,
}: {
  beta: OpenBeta;
  project: Project | null;
  profile: LocalProfile | null;
  onChange: (b: OpenBeta) => void;
  onNeedProfile: () => void;
}) {
  const selection = useUi((s) => s.selection);
  const sectionIndex = useUi((s) => s.section);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [savedAs, setSavedAs] = useState<ID>();
  const c = t.community;
  const item = project && selectedItem(project, selection);
  const section = project && sectionIndex !== null ? sectionAt(activeBeta(project), sectionIndex) : null;

  useEffect(() => {
    void savedCopy(beta.id).then(setSavedAs, () => {});
  }, [beta.id]);

  const thank = async () => {
    if (!profile) return onNeedProfile();
    setBusy(true);
    setError(null);
    try {
      const thanked = !beta.thanked;
      onChange({ ...beta, thanked, thanks: await api.thank(profile.key, beta.id, thanked) });
    } catch (err) {
      setError(errorCode(err));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (savedAs) return navigate.editor(savedAs);
    setSaving(true);
    setSaveError(false);
    try {
      const stored = await saveCopy(beta);
      rememberLocale();
      void requestPersistentStorage();
      navigate.editor(stored.id);
    } catch (err) {
      console.error('Public beta not saved', err);
      setSaving(false);
      setSaveError(true);
    }
  };

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto border-t border-line px-4 py-3">
        {project && item ? (
          <div className="card px-1">
            <ItemRow project={project} item={item} />
          </div>
        ) : project && section ? (
          <div className="card px-1">
            <SectionRow beta={activeBeta(project)} section={section} />
          </div>
        ) : null}
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[18px] font-bold text-accent uppercase" aria-hidden>
            {beta.author[0]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">{beta.author}</p>
            <p className="truncate text-[13px] text-muted">
              {beta.updatedAt - beta.createdAt > 24 * 3600_000 ? c.updated(longDate(beta.updatedAt)) : c.published(longDate(beta.createdAt))}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={beta.thanked}
            disabled={busy || beta.mine}
            onClick={() => void thank()}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-rust px-3.5 text-[15px] font-semibold text-rust disabled:opacity-70 [&>svg]:size-5 ${beta.thanked ? 'bg-rust-soft' : 'bg-panel'}`}
          >
            <HeartIcon fill={beta.thanked ? 'currentColor' : 'none'} />
            {beta.mine ? c.thanksCount(beta.thanks) : c.thank(beta.thanks)}
          </button>
        </div>
        <ErrorLine error={error} />
        {project && <Notes project={project} />}
        <p className="text-[14px] text-muted">{c.saveHint}</p>
      </main>
      <div className="pb-safe-tab border-t border-line bg-panel px-4 pt-3">
        {saveError && (
          <p role="alert" className="pb-2 text-[15px] font-semibold text-danger">
            {t.shared.saveError}
          </p>
        )}
        <Button variant="primary" block disabled={saving || !project} onClick={() => void save()}>
          <NotebookIcon />
          {savedAs ? t.shared.open : t.shared.save}
        </Button>
      </div>
    </>
  );
}

/** Every note on the drawing, in the order of the climb; a tap shows its hold on the wall. */
function Notes({ project }: { project: Project }) {
  const select = useUi((s) => s.select);
  const notes = useMemo(() => {
    const beta = activeBeta(project);
    return [
      ...beta.nodes.map((n) => ({ type: 'node' as const, id: n.id, note: n.note, move: n.move, at: n.move, name: t.community.move(n.move) })),
      ...beta.markers.map((m) => {
        const move = m.layer === 'tactics' ? m.afterMove : m.move;
        return { type: 'marker' as const, id: m.id, note: m.note, move, at: (move ?? 0) + 0.5, name: markerName(project, m) };
      }),
    ]
      .filter((n) => n.note?.trim())
      .sort((a, b) => a.at - b.at);
  }, [project]);
  if (!notes.length) return null;
  return (
    <section className="card px-3.5 py-2.5" aria-label={t.community.notes}>
      <h2 className="text-[14px] font-semibold text-muted">{t.community.notes}</h2>
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            <button type="button" className="flex min-h-11 w-full items-baseline gap-3 py-2 text-left" onClick={() => select({ type: n.type, id: n.id })}>
              <span className="w-20 shrink-0 text-[15px] font-semibold">{n.name}</span>
              <span className="min-w-0 flex-1 font-serif text-[17px] leading-snug break-words italic">{n.note}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MenuSheet({ beta, onReport, onClose }: { beta: OpenBeta; onReport: () => void; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const c = t.community;
  const share = () => {
    const url = publicBetaUrl(beta.id);
    const route = [beta.name, beta.grade].filter(Boolean).join(' ');
    if (typeof navigator.share === 'function') void shareLink(url, c.shareMessage(route, beta.author), beta.name).then(onClose, () => {});
    else void copyText(url).then(setCopied);
  };
  return (
    <BottomSheet open title={beta.name} onClose={onClose}>
      <div className="flex flex-col gap-2 pb-2">
        <Button block onClick={share}>
          <ShareIcon />
          {c.share}
        </Button>
        {copied && (
          <p role="status" className="text-center text-[15px] font-semibold text-accent">
            {t.shared.copied}
          </p>
        )}
        {!beta.mine && (
          <Button block onClick={onReport}>
            <FlagIcon />
            {c.report}
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
