import { useEffect, useState } from 'react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { api } from '@/lib/tauri';
import type { GrimoireCard } from '@/types';

export type GrimoireModalMode = 'create' | 'clone' | 'edit';

interface GrimoireSetupModalProps {
  open: boolean;
  mode: GrimoireModalMode;
  editingCard: GrimoireCard | null;
  defaultBaseDir: string;
  onClose: () => void;
  onCompleted: (card: GrimoireCard, shouldOpen: boolean) => void;
}

function slugifyFolderName(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'mon-grimoire';
}

function extractRepoNameFromUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  const parts = cleaned.split(/[/:]/).filter(Boolean);
  return parts[parts.length - 1] || 'mon-grimoire';
}

export function GrimoireSetupModal({
  open,
  mode,
  editingCard,
  defaultBaseDir,
  onClose,
  onCompleted,
}: GrimoireSetupModalProps) {
  const { t } = useI18n();
  const [path, setPath] = useState('');
  const [pathManuallyEdited, setPathManuallyEdited] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('🔮');
  const [visibility, setVisibility] = useState('private');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  const [autoSyncInterval, setAutoSyncInterval] = useState(300);
  const [captureMode, setCaptureMode] = useState('daily');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPathManuallyEdited(false);
    if (mode === 'edit' && editingCard) {
      setPath(editingCard.path);
      setName(editingCard.displayName);
      setSlug(editingCard.slug);
      setDescription(editingCard.description);
      setEmoji(editingCard.emoji);
      setVisibility(editingCard.visibility);
      setRemoteUrl(editingCard.remoteUrl ?? '');
      setAutoSyncEnabled(editingCard.autoSyncEnabled);
      setAutoSyncInterval(editingCard.autoSyncIntervalSecs);
      setCaptureMode(editingCard.captureMode);
    } else {
      const base = defaultBaseDir.replace(/\/+$/, '');
      setPath(base ? `${base}/mon-grimoire` : '');
      setName('');
      setSlug('');
      setDescription('Grimoire de notes Markdown & idées tardives');
      setEmoji('🔮');
      setVisibility('private');
      setRemoteUrl('');
      setAutoSyncEnabled(false);
      setAutoSyncInterval(300);
      setCaptureMode('daily');
    }
  }, [open, mode, editingCard, defaultBaseDir]);

  const browseFolder = async () => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
    });
    if (typeof selected === 'string') {
      setPathManuallyEdited(true);
      setPath(selected);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        if (!path.trim()) {
          setError('Choisis un dossier');
          return;
        }
        const card = await api.createNewGrimoire({
          path: path.trim(),
          name: name.trim() || undefined,
          description: description.trim() || undefined,
          emoji: emoji.trim() || undefined,
          visibility,
          remoteUrl: remoteUrl.trim() || undefined,
        });
        onCompleted(card, true);
        onClose();
      } else if (mode === 'clone') {
        if (!remoteUrl.trim() || !path.trim()) {
          setError('URL Git et dossier de destination requis');
          return;
        }
        const card = await api.cloneGrimoire(remoteUrl.trim(), path.trim());
        onCompleted(card, true);
        onClose();
      } else if (mode === 'edit' && editingCard) {
        const card = await api.updateGrimoireSettings({
          id: editingCard.id,
          name,
          slug,
          description,
          emoji,
          visibility,
          captureMode,
          autoSyncEnabled,
          autoSyncIntervalSecs: autoSyncInterval,
          remoteUrl: remoteUrl.trim() || undefined,
        });
        onCompleted(card, false);
        onClose();
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'create'
      ? t.setup.createTitle
      : mode === 'clone'
        ? t.setup.cloneTitle
        : t.setup.editTitle;

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="w-[560px]">
      <div className="p-6 flex flex-col gap-5 overflow-y-auto scroller max-h-[75vh]">
        {mode === 'clone' && (
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t.setup.remoteLabel}
            </label>
            <input
              autoFocus
              type="text"
              value={remoteUrl}
              onChange={(e) => {
                const nextUrl = e.target.value;
                setRemoteUrl(nextUrl);
                if (!pathManuallyEdited && defaultBaseDir) {
                  const base = defaultBaseDir.replace(/\/+$/, '');
                  setPath(`${base}/${extractRepoNameFromUrl(nextUrl)}`);
                }
              }}
              placeholder="git@github.com:luna/gitnook-notes.git"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
        )}

        {mode !== 'clone' && (
          <>
            <div className="grid grid-cols-3 gap-3.5">
              <div className="col-span-2 flex flex-col gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {mode === 'edit' ? t.setup.slugLabel : t.setup.nameLabel}
                </label>
                <input
                  autoFocus={mode === 'create'}
                  type="text"
                  value={mode === 'edit' ? slug : name}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (mode === 'edit') {
                      setSlug(nextVal);
                    } else {
                      setName(nextVal);
                      if (!pathManuallyEdited && defaultBaseDir) {
                        const base = defaultBaseDir.replace(/\/+$/, '');
                        setPath(`${base}/${slugifyFolderName(nextVal)}`);
                      }
                    }
                  }}
                  placeholder="gitnook-notes"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.setup.emojiLabel}
                </label>
                <input
                  type="text"
                  value={emoji}
                  onChange={(e) => setEmoji(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm text-center bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.setup.descriptionLabel}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.setup.visibilityLabel}
                </label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="private">{t.home.visibility.private}</option>
                  <option value="public">{t.home.visibility.public}</option>
                  <option value="local">{t.home.visibility.local}</option>
                </select>
              </div>

              {mode === 'edit' && (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t.setup.captureModeLabel}
                  </label>
                  <select
                    value={captureMode}
                    onChange={(e) => setCaptureMode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="daily">{t.setup.captureDaily}</option>
                    <option value="inbox">{t.setup.captureInbox}</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.setup.remoteLabel}
              </label>
              <input
                type="text"
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                placeholder="git@github.com:luna/gitnook-notes.git"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>
          </>
        )}

        {mode !== 'edit' && (
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t.setup.folderLabel}
            </label>
            <div className="flex gap-2.5">
              <input
                type="text"
                value={path}
                onChange={(e) => {
                  setPathManuallyEdited(true);
                  setPath(e.target.value);
                }}
                placeholder="/Users/.../Documents/NoteNook/gitnook-notes"
                className="flex-1 px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <button
                type="button"
                onClick={() => void browseFolder()}
                className="px-3.5 py-2.5 rounded-xl border text-xs font-medium hover:bg-[var(--bg-elevated)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {t.setup.chooseFolder}
              </button>
            </div>
          </div>
        )}

        {mode === 'edit' && (
          <div
            className="rounded-xl border p-4 flex flex-col gap-3.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="font-medium text-[var(--text-primary)]">
                {t.setup.autoSyncLabel}
              </span>
              <input
                type="checkbox"
                checked={autoSyncEnabled}
                onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                className="accent-[var(--accent-strong)]"
              />
            </label>
            {autoSyncEnabled && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {t.setup.autoSyncIntervalLabel}
                </span>
                <input
                  type="number"
                  min={30}
                  value={autoSyncInterval}
                  onChange={(e) => setAutoSyncInterval(Number(e.target.value) || 300)}
                  className="w-24 px-2.5 py-1.5 rounded-lg border text-xs bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
            )}
          </div>
        )}

        {error && <p className="text-xs text-[var(--status-danger)]">{error}</p>}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs border hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {t.setup.cancel}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            {mode === 'create'
              ? t.setup.createAction
              : mode === 'clone'
                ? t.setup.cloneAction
                : t.setup.saveAction}
          </button>
        </div>
      </div>
    </Modal>
  );
}
