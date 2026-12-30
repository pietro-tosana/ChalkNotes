// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { uiState } from '../../db/uiState';
import { COMMUNITY_ON } from '../../community/api';
import { t } from '../../i18n';
import { totals } from '../../model/overview';
import type { Project } from '../../model/types';
import { Button } from '../../ui/Button';
import { ChatIcon, DownloadIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Stat } from '../../ui/Stat';
import { CommunityProfile } from '../community/CommunityProfile';
import { startImport } from '../library/LibrarySheets';
import { SettingsSection } from './SettingsSection';
import { FEEDBACK_KEY, FEEDBACK_TO } from '../../app/release';
import { FeedbackSheet, versionLabel } from './FeedbackSheet';
import { ProfilePhotoField } from './ProfilePhoto';
import { HelpSection } from './HelpSection';

type Storage = { persisted?: boolean; usage?: number } | null;

/** Profile: this device's name, numbers, settings and backup, and the public profile of the community. */
export function ProfileScreen({ list }: { list: Project[] }) {
  const stored = useLiveQuery(() => uiState.getProfileName(), []);
  const [name, setName] = useState<string | undefined>(undefined);
  const all = totals(list);
  const [storage, setStorage] = useState<Storage>(null);
  const [feedback, setFeedback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : undefined;
        const usage = navigator.storage?.estimate ? (await navigator.storage.estimate()).usage : undefined;
        if (!cancelled) setStorage({ persisted, usage });
      } catch {
        if (!cancelled) setStorage({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <ScreenHeader title={t.profile.title} />
      <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
        <section className="card flex items-start gap-4 p-4" data-tour="profile-card">
          <ProfilePhotoField />
          <label className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-muted">{t.profile.name}</span>
            <input
              className="block min-h-11 w-full border-0 border-b border-line bg-transparent px-0.5 font-serif text-[22px] font-semibold text-fg placeholder:font-normal placeholder:text-muted/60 focus:border-accent focus:outline-none"
              value={name ?? stored ?? ''}
              placeholder={t.profile.namePlaceholder}
              maxLength={40}
              autoComplete="given-name"
              enterKeyHint="done"
              onChange={(e) => {
                setName(e.target.value);
                void uiState.setProfileName(e.target.value.trim() ? e.target.value : '');
              }}
            />
            <span className="mt-1 block text-xs text-muted">{t.profile.nameHint}</span>
          </label>
        </section>

        {COMMUNITY_ON && <CommunityProfile list={list} />}

        <section>
          <SectionTitle>{t.profile.stats}</SectionTitle>
          <div className="grid grid-cols-2 gap-2" data-testid="profile-stats">
            <Stat label={t.profile.projects} value={all.projects} />
            <Stat label={t.profile.sent} value={all.sent} />
            <Stat label={t.profile.attempts} value={all.attempts} />
            <Stat label={t.profile.days} value={all.days} />
          </div>
        </section>

        {(FEEDBACK_KEY || FEEDBACK_TO) && (
          <section data-tour="profile-feedback">
            <SectionTitle>{t.profile.feedback}</SectionTitle>
            <p className="mb-2 text-[13px] text-muted">{t.profile.feedbackText}</p>
            <Button variant="primary" block onClick={() => setFeedback(true)}>
              <ChatIcon />
              {t.profile.feedbackSend}
            </Button>
            <FeedbackSheet open={feedback} onClose={() => setFeedback(false)} name={stored ?? ''} />
          </section>
        )}

        <SettingsSection />

        <HelpSection />

        <section>
          <SectionTitle>{t.profile.backup}</SectionTitle>
          <p className="mb-2 text-[13px] text-muted">{t.profile.backupHint}</p>
          <Button block onClick={startImport}>
            <DownloadIcon />
            {t.io.import}
          </Button>
        </section>

        <section>
          <SectionTitle>{t.profile.storage}</SectionTitle>
          <div className="card px-4 py-3 text-[14px]">
            <p className={storage?.persisted === false ? 'text-fg' : 'text-muted'}>
              {storage?.persisted === true
                ? t.profile.persisted
                : storage?.persisted === false
                  ? t.profile.notPersisted
                  : t.profile.unknown}
            </p>
            {storage?.usage !== undefined && <p className="mt-1 text-muted">{t.profile.used(formatSize(storage.usage))}</p>}
          </div>
        </section>

        <p className="text-center text-xs text-muted" data-testid="build-id">
          {t.profile.version} {versionLabel()} · {__BUILD_ID__}
        </p>
      </div>
    </>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
