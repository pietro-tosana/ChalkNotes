import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { uiState } from '../../db/uiState';
import { isLocale, LOCALE_NAMES, LOCALES, setLocale, t, useLocale } from '../../i18n';
import { totals } from '../../model/overview';
import type { Project } from '../../model/types';
import { Button } from '../../ui/Button';
import { ChevronDownIcon, DownloadIcon, UserIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Stat } from '../../ui/Stat';
import { startImport } from '../library/LibrarySheets';

type Storage = { persisted?: boolean; usage?: number } | null;

/** Profile, local to this device until accounts arrive with the cloud sync (M6). */
export function ProfileScreen({ list }: { list: Project[] }) {
  const stored = useLiveQuery(() => uiState.getProfileName(), []);
  const [name, setName] = useState<string | undefined>(undefined);
  const all = totals(list);
  const locale = useLocale();
  const [storage, setStorage] = useState<Storage>(null);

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
        <section className="card flex items-center gap-3 p-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <UserIcon />
          </span>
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

        <section>
          <SectionTitle>{t.profile.settings}</SectionTitle>
          <label className="card relative flex min-h-12 items-center gap-3 px-4">
            <span className="flex-1 text-[15px] font-semibold text-fg">{t.profile.language}</span>
            <span className="flex items-center gap-1 text-[15px] text-muted" aria-hidden>
              {LOCALE_NAMES[locale]}
              <ChevronDownIcon />
            </span>
            {/* The native picker (a wheel on iOS) covers the whole row, so any tap on it opens it. */}
            <select
              className="absolute inset-0 min-h-11 w-full cursor-pointer appearance-none opacity-0"
              value={locale}
              onChange={(e) => {
                if (isLocale(e.target.value)) setLocale(e.target.value);
              }}
            >
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_NAMES[l]}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section>
          <SectionTitle>{t.profile.stats}</SectionTitle>
          <div className="grid grid-cols-2 gap-2" data-testid="profile-stats">
            <Stat label={t.profile.projects} value={all.projects} />
            <Stat label={t.profile.sent} value={all.sent} />
            <Stat label={t.profile.attempts} value={all.attempts} />
            <Stat label={t.profile.days} value={all.days} />
          </div>
        </section>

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

        <section className="card p-4">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 font-serif text-[19px] font-semibold">{t.profile.account}</h2>
            <span className="rounded-full bg-rust-soft px-2.5 py-1 text-[12px] font-semibold text-rust">{t.explore.soon}</span>
          </div>
          <p className="mt-2 text-[13px] text-muted">{t.profile.accountText}</p>
        </section>

        <p className="text-center text-xs text-muted" data-testid="build-id">
          {t.profile.version} {__BUILD_ID__}
        </p>
      </div>
    </>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
