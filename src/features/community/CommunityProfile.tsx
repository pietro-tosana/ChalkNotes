// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { navigate } from '../../app/router';
import { deleteProfile } from '../../community/actions';
import { api, errorCode } from '../../community/api';
import type { ApiErrorCode, MyBeta, MyProfile } from '../../community/protocol';
import { communityDb, type LocalProfile } from '../../db/community';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { ChevronRightIcon } from '../../ui/icons';
import { SectionTitle } from '../../ui/ScreenHeader';
import { canShareFile, downloadFile, shareFile } from '../io/share';
import { GradeChip } from '../library/ProjectCard';
import { useProfile, useServer } from './hooks';
import { ErrorLine, Waiting } from './parts';
import { CodeCard, ProfileSetup } from './ProfileSetup';
import { ManageSheet, useChanged } from './PublishSheet';

type Sheet = { mode: 'name' | 'recover' | 'code' | 'delete' } | { mode: 'beta'; beta: MyBeta } | null;

/** Profile › the public side: the username, the public betas, the code, own data and the way out. */
export function CommunityProfile({ list }: { list: Project[] }) {
  const profile = useProfile();
  if (profile === undefined) return null;
  return profile ? <WithProfile profile={profile} list={list} /> : <Invite />;
}

function Invite() {
  const [sheet, setSheet] = useState<'name' | 'recover' | null>(null);
  const p = t.community.profile;
  return (
    <section data-tour="profile-community">
      <SectionTitle>{t.community.name}</SectionTitle>
      <div className="card flex flex-col gap-2 p-4">
        <p className="text-[15px]">{p.invite}</p>
        <Button variant="primary" block onClick={() => setSheet('name')}>
          {p.choose}
        </Button>
        <Button block onClick={() => setSheet('recover')}>
          {p.haveOne}
        </Button>
        <Button variant="ghost" block className="text-accent" onClick={navigate.rules}>
          {p.rules}
        </Button>
      </div>
      {sheet && <ProfileSetup start={sheet} onDone={() => setSheet(null)} onClose={() => setSheet(null)} />}
    </section>
  );
}

function WithProfile({ profile, list }: { profile: LocalProfile; list: Project[] }) {
  const { data: me, error, reload } = useServer(`profile ${profile.key.id}`, () => api.me(profile.key));
  const links = useLiveQuery(() => communityDb.published(), []);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);
  const c = t.community;
  const p = c.profile;
  const close = () => {
    setSheet(null);
    reload();
  };
  const projectOf = (betaId: string) => list.find((x) => links?.[x.id]?.id === betaId);

  const download = async () => {
    setFailed(null);
    try {
      const file = new File([JSON.stringify(await api.exportMe(profile.key), null, 2)], `chalknotes-${profile.username}.json`, { type: 'application/json' });
      if (canShareFile(file)) await shareFile(file, p.data);
      else downloadFile(file);
    } catch (err) {
      setFailed(errorCode(err));
    }
  };

  const opened = sheet?.mode === 'beta' ? sheet.beta : null;
  return (
    <>
      <section data-tour="profile-community">
        <SectionTitle>{p.username}</SectionTitle>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[20px] font-bold text-accent uppercase" aria-hidden>
            {profile.username[0]}
          </span>
          <div className="min-w-0">
            <p className="truncate font-serif text-[20px] leading-tight font-semibold" data-testid="username">
              {profile.username}
            </p>
            {me && <p className="text-[13px] text-muted">{[c.count(me.betas.length), c.thanksCount(me.betas.reduce((n, b) => n + b.thanks, 0))].join(' · ')}</p>}
          </div>
        </div>
      </section>

      <section>
        <SectionTitle>{p.betas}</SectionTitle>
        {error === 'no-profile' ? (
          <div className="card flex flex-col gap-3 p-4">
            <p role="alert" className="text-[15px]">
              {p.gone}
            </p>
            <Button block onClick={() => void communityDb.forget()}>
              {p.startAgain}
            </Button>
          </div>
        ) : !me ? (
          <Waiting error={error} onRetry={reload} />
        ) : (
          <>
            {me.blocked && (
              <p role="alert" className="mb-2 rounded-xl bg-rust-soft px-3 py-2 text-[15px]">
                {p.blocked}
              </p>
            )}
            {me.betas.length === 0 ? (
              <p className="px-1 text-[14px] text-muted">{p.noBetas}</p>
            ) : (
              <ul className="card divide-y divide-line overflow-hidden" aria-label={p.betas}>
                {me.betas.map((b) => (
                  <MyBetaRow key={b.id} beta={b} project={projectOf(b.id)} published={links?.[projectOf(b.id)?.id ?? '']?.payload} onOpen={() => setSheet({ mode: 'beta', beta: b })} />
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section>
        <SectionTitle>{c.name}</SectionTitle>
        <div className="card divide-y divide-line overflow-hidden">
          {me?.moderator && <Row label={p.moderation} onClick={navigate.moderation} />}
          <Row label={p.code} onClick={() => setSheet({ mode: 'code' })} />
          <Row label={p.data} onClick={() => void download()} />
          <Row label={p.rules} onClick={navigate.rules} />
          <Row label={p.delete} danger onClick={() => setSheet({ mode: 'delete' })} />
        </div>
        <ErrorLine error={failed} />
      </section>

      {opened && <ManageSheet profile={profile} betaId={opened.id} name={opened.name} project={projectOf(opened.id)} onClose={close} />}
      {sheet?.mode === 'code' && (
        <BottomSheet open title={p.code} onClose={close}>
          <CodeCard profile={profile} />
        </BottomSheet>
      )}
      {sheet?.mode === 'delete' && <DeleteSheet profile={profile} me={me} onClose={() => setSheet(null)} />}
    </>
  );
}

function Row({ label, danger, onClick }: { label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-semibold active:bg-panel-2 ${danger ? 'text-danger' : 'text-fg'}`}>
      <span className="flex-1">{label}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted" />
    </button>
  );
}

function MyBetaRow({ beta, project, published, onOpen }: { beta: MyBeta; project?: Project; published?: string; onOpen: () => void }) {
  const p = t.community.profile;
  const changed = useChanged(project, published);
  const state = beta.state === 'removed' ? p.removed : beta.state === 'checking' ? p.checking : changed ? p.toUpdate : p.upToDate;
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-panel-2">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-serif text-[18px] leading-tight font-semibold">{beta.name}</span>
            <GradeChip grade={beta.grade} />
          </span>
          <span className="block truncate text-[13px] text-muted">
            {t.community.thanksCount(beta.thanks)} · <span className={changed || beta.state !== 'public' ? 'font-semibold text-rust' : ''}>{state}</span>
          </span>
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted" />
      </button>
    </li>
  );
}

function DeleteSheet({ profile, me, onClose }: { profile: LocalProfile; me: MyProfile | undefined; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const setNotice = useLibraryUi((s) => s.setNotice);
  const p = t.community.profile;
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteProfile(profile);
      setNotice({ kind: 'ok', text: p.deleted });
      onClose();
    } catch (err) {
      setError(errorCode(err));
      setBusy(false);
    }
  };
  return (
    <BottomSheet
      open
      title={p.delete}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="danger" block disabled={busy} onClick={() => void remove()}>
            {p.delete}
          </Button>
          <Button block onClick={onClose}>
            {t.actions.cancel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-[15px]">
        <div>
          <p className="font-semibold">{p.deleteNow}</p>
          <ul className="mt-1 list-disc pl-6">
            <li>{p.deleteName(profile.username)}</li>
            {(me?.betas.length ?? 0) > 0 && <li>{p.deleteBetas(me!.betas.length)}</li>}
            <li>{p.deleteThanks}</li>
          </ul>
        </div>
        <p>{p.deleteStays}</p>
        <p>{p.deleteCopies}</p>
        <p className="font-semibold">{p.deleteForever}</p>
        <ErrorLine error={error} />
      </div>
    </BottomSheet>
  );
}
