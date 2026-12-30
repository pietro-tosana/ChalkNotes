// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { publicNotes, publishProject, someLayerHidden, spotOf, takeDown } from '../../community/actions';
import { api, errorCode } from '../../community/api';
import type { ApiErrorCode, MyBeta } from '../../community/protocol';
import { communityDb, type LocalProfile } from '../../db/community';
import { t } from '../../i18n';
import { isExample } from '../../model/samples';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { CheckIcon, LockIcon, PinIcon } from '../../ui/icons';
import { canShareBeta, encodeBeta } from '../io/betaLink';
import { GradeChip, metaLine } from '../library/ProjectCard';
import { useProfile, useServer } from './hooks';
import { ErrorLine, Waiting } from './parts';
import { ProfileSetup } from './ProfileSetup';

/** ⋯ › Publish: what everyone will see and what stays private, then the beta goes public; or, once public, update and take down. */
export function PublishSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const profile = useProfile();
  const link = useLiveQuery(async () => (await communityDb.published())[project.id] ?? null, [project.id]);
  const [setup, setSetup] = useState(false);
  const [done, setDone] = useState<MyBeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const p = t.community.publish;

  const publish = async (as: LocalProfile) => {
    setBusy(true);
    setError(null);
    try {
      setDone(await publishProject(as, project));
    } catch (err) {
      setError(errorCode(err));
    } finally {
      setBusy(false);
    }
  };

  if (profile === undefined || link === undefined) return null;
  if (setup) {
    return (
      <ProfileSetup
        onClose={() => setSetup(false)}
        onDone={(made) => {
          setSetup(false);
          void publish(made);
        }}
      />
    );
  }
  if (done) {
    return (
      <BottomSheet
        open
        title={p.done}
        onClose={onClose}
        footer={
          <Button
            variant="primary"
            block
            onClick={() => {
              onClose();
              navigate.publicBeta(done.id);
            }}
          >
            {p.open}
          </Button>
        }
      >
        <p role="status" className="pb-2 text-[15px]">
          {done.state === 'public' ? p.doneHint : p.checking}
        </p>
      </BottomSheet>
    );
  }
  if (profile && link) return <ManageSheet profile={profile} betaId={link.id} name={project.meta.name} project={project} onClose={onClose} />;
  return <CheckSheet project={project} busy={busy} error={error} onPublish={() => (profile ? void publish(profile) : setSetup(true))} onClose={onClose} />;
}

function CheckSheet({ project, busy, error, onPublish, onClose }: { project: Project; busy: boolean; error: ApiErrorCode | null; onPublish: () => void; onClose: () => void }) {
  const openSheet = useLibraryUi((s) => s.openSheet);
  const p = t.community.publish;
  const spot = spotOf(project);
  const empty = !canShareBeta(project);
  const notes = publicNotes(project);
  return (
    <BottomSheet
      open
      title={p.title}
      onClose={onClose}
      footer={
        !empty && !spot ? (
          <Button variant="primary" block onClick={() => openSheet({ mode: 'edit', project, thenPublish: true })}>
            <PinIcon />
            {p.addPlace}
          </Button>
        ) : (
          <Button variant="primary" block disabled={busy || empty} onClick={onPublish}>
            {busy ? p.working : p.go}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <div>
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-serif text-[19px] font-semibold">{project.meta.name}</span>
            <GradeChip grade={project.meta.grade} />
          </p>
          <p className="truncate text-[14px] text-muted">{metaLine(project)}</p>
        </div>
        {empty ? (
          <p className="text-[15px] font-semibold">{t.community.errors.empty}</p>
        ) : !spot ? (
          <p className="text-[15px] font-semibold">{p.noPlace}</p>
        ) : (
          <p className="flex items-center gap-1.5 text-[15px] font-semibold">
            <PinIcon className="size-5 shrink-0 text-rust" />
            {p.appears(spot.name)}
          </p>
        )}
        {spot?.kind === 'pin' && <Warning>{p.pin}</Warning>}
        {project.origin?.author ? <Warning>{p.notYours(project.origin.author)}</Warning> : isExample(project) && <Warning>{p.example}</Warning>}
        <WhatList title={p.seen} icon={<CheckIcon className="size-5 text-accent" />}>
          <li>{p.seenDrawing}</li>
          <li>
            {p.seenNotes}
            {notes > 0 && <strong className="block font-semibold">{p.noteCount(notes)}</strong>}
          </li>
          <li>{p.seenRoute}</li>
          <li>{p.seenName}</li>
        </WhatList>
        <WhatList title={p.private} icon={<LockIcon className="size-5 text-muted" />}>
          <li>{p.privateDiary}</li>
          <li>{p.privateMedia}</li>
          <li>{p.privateProfile}</li>
        </WhatList>
        {someLayerHidden(project) && <p className="text-[14px] text-muted">{p.hidden}</p>}
        <p className="text-[14px] text-muted">{p.stays}</p>
        <ErrorLine error={error} />
      </div>
    </BottomSheet>
  );
}

function WhatList({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="card px-3.5 py-3">
      <h3 className="mb-1 flex items-center gap-1.5 text-[15px] font-semibold">
        {icon}
        {title}
      </h3>
      <ul className="flex list-disc flex-col gap-1 pl-6 text-[15px] leading-snug">{children}</ul>
    </section>
  );
}

const Warning = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-rust-soft px-3 py-2 text-[15px] leading-snug">{children}</p>;

/** Data of the project as it would be published now, to tell if something changed since. */
export function useChanged(project: Project | undefined, published: string | undefined): boolean {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    setChanged(false);
    if (!project || !published || !canShareBeta(project)) return;
    let live = true;
    encodeBeta(project).then(
      (now) => live && setChanged(now !== published),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [project, published]);
  return changed;
}

/** One of the climber's public betas: how it stands, see it, update it, take it down. */
export function ManageSheet({ profile, betaId, name, project, onClose }: { profile: LocalProfile; betaId: string; name: string; project?: Project; onClose: () => void }) {
  const { data: me, error, reload } = useServer(`me ${profile.key.id}`, () => api.me(profile.key));
  const link = useLiveQuery(async () => (project ? (await communityDb.published())[project.id] : undefined), [project?.id]);
  const changed = useChanged(project, link?.payload);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);
  const setNotice = useLibraryUi((s) => s.setNotice);
  const p = t.community.publish;
  const beta = me?.betas.find((b) => b.id === betaId);
  const gone = !!me && !beta;

  // Taken down from another phone: here the project goes back to unpublished.
  useEffect(() => {
    if (gone && !busy) void communityDb.dropPublished(betaId);
  }, [gone]);

  const run = async (work: () => Promise<unknown>, then: () => void) => {
    setBusy(true);
    setFailed(null);
    try {
      await work();
      then();
    } catch (err) {
      setFailed(errorCode(err));
    } finally {
      setBusy(false);
    }
  };

  if (asking) {
    return (
      <BottomSheet
        open
        title={p.remove}
        onClose={onClose}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setAsking(false)}>{t.actions.cancel}</Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() =>
                void run(
                  () => takeDown(profile, betaId),
                  () => {
                    setNotice({ kind: 'ok', text: p.removed });
                    onClose();
                  },
                )
              }
            >
              {t.community.moderation.remove}
            </Button>
          </div>
        }
      >
        <p className="pb-1 text-[15px]">{p.removeText(name)}</p>
        <ErrorLine error={failed} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet open title={name} onClose={onClose}>
      {!me ? (
        <Waiting error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-2 pb-2">
          <p role="status" className="text-[15px]">
            {beta?.state === 'removed' ? p.moderated(beta.reason ?? '') : beta?.state === 'checking' ? p.checking : changed ? p.changes : p.upToDate}
          </p>
          {project && changed && beta?.state !== 'removed' && (
            <Button
              variant="primary"
              block
              disabled={busy}
              onClick={() =>
                void run(
                  () => publishProject(profile, project),
                  () => {
                    setNotice({ kind: 'ok', text: p.upToDate });
                    onClose();
                  },
                )
              }
            >
              {busy ? p.working : p.update}
            </Button>
          )}
          <Button
            block
            onClick={() => {
              onClose();
              navigate.publicBeta(betaId);
            }}
          >
            {p.open}
          </Button>
          <Button block className="text-danger" onClick={() => setAsking(true)}>
            {p.remove}
          </Button>
          <ErrorLine error={failed} />
        </div>
      )}
    </BottomSheet>
  );
}
