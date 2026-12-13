import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import type { GrimoireCard, Locale, ThemeMode } from '@/types';

interface SettingsModalProps {
  open: boolean;
  theme: ThemeMode;
  locale: Locale;
  appVersion: string;
  dumpVault: GrimoireCard | null;
  onClose: () => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeLocale: (locale: Locale) => void;
  onConfigureDumpVault: (card: GrimoireCard) => void;
}

export function SettingsModal({
  open,
  theme,
  locale,
  appVersion,
  dumpVault,
  onClose,
  onChangeTheme,
  onChangeLocale,
  onConfigureDumpVault,
}: SettingsModalProps) {
  const { t } = useI18n();

  return (
    <Modal open={open} onClose={onClose} title={t.settings.title} maxWidthClass="w-[520px]">
      <div className="p-6 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t.settings.themeLabel}
          </label>
          <select
            value={theme}
            onChange={(e) => onChangeTheme(e.target.value as ThemeMode)}
            className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <option value="dark">{t.settings.themeDark}</option>
            <option value="light">{t.settings.themeLight}</option>
            <option value="system">{t.settings.themeSystem}</option>
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t.settings.languageLabel}
          </label>
          <select
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as Locale)}
            className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </div>

        {dumpVault && (
          <div
            className="rounded-xl border p-4 flex flex-col gap-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              🔮 {t.settings.dumpConfigTitle}
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t.settings.dumpConfigHelp}
            </p>
            <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
              {dumpVault.path}
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onConfigureDumpVault(dumpVault);
              }}
              className="self-start px-3.5 py-2 rounded-lg text-xs font-medium border hover:bg-[var(--bg-surface)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {t.settings.configureDumpRemote}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            NoteNook v{appVersion}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            {t.settings.close}
          </button>
        </div>
      </div>
    </Modal>
  );
}
