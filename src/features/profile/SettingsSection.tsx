// SPDX-License-Identifier: AGPL-3.0-only
import { isLocale, LOCALE_NAMES, LOCALES, setLocale, t, useLocale } from '../../i18n';
import { setPrefs, THEME_MODES, usePrefs } from '../../store/prefs';
import { ColorRow } from '../../ui/ColorRow';
import { ChevronDownIcon } from '../../ui/icons';
import { SectionTitle } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Segmented';

/**
 * Profile › Settings: every personal option (theme, language, arrows, hand colours). All are
 * device preferences, never part of a project.
 */
export function SettingsSection() {
  const prefs = usePrefs();
  const locale = useLocale();

  return (
    <section data-tour="profile-settings">
      <SectionTitle>{t.profile.settings}</SectionTitle>
      <div className="card divide-y divide-line">
        <div className="px-4 pt-3 pb-3">
          <span className="block text-[15px] font-semibold text-fg">{t.settings.theme}</span>
          <span className="mt-0.5 mb-2 block text-[13px] text-muted">{t.settings.themeHint}</span>
          <Segmented
            label={t.settings.theme}
            value={prefs.themeMode}
            options={THEME_MODES.map((value) => ({ value, label: t.settings.themes[value] }))}
            onChange={(themeMode) => setPrefs({ themeMode })}
          />
        </div>

        <label className="relative flex min-h-12 items-center gap-3 px-4">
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

        <SwitchRow
          label={t.settings.arrows}
          hint={t.settings.arrowsHint}
          checked={prefs.arrows}
          onChange={(arrows) => setPrefs({ arrows })}
        />

        <ColorRow label={t.settings.leftColor} value={prefs.left} other={prefs.right} dark={prefs.theme === 'dark'} onChange={(left) => setPrefs({ left })} />
        <ColorRow label={t.settings.rightColor} value={prefs.right} other={prefs.left} dark={prefs.theme === 'dark'} onChange={(right) => setPrefs({ right })} />
      </div>
    </section>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className={`flex min-h-12 items-center gap-3 px-4 py-2 ${disabled ? 'opacity-50' : ''}`}>
      <span className="flex-1">
        <span className="block text-[15px] font-semibold text-fg">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="size-7 shrink-0 accent-accent"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
