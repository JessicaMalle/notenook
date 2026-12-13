import { useEffect, useState } from 'react';
import { GitCommit, UploadCloud } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { api } from '@/lib/tauri';
import type { GitStatusInfo, GrimoireCard, SyncResult } from '@/types';

interface CommitSyncModalProps {
  open: boolean;
  grimoire: GrimoireCard | null;
  onClose: () => void;
  onConfigureRemote?: (grimoire: GrimoireCard) => void;
  onResult: (result: SyncResult) => void;
}

export function CommitSyncModal({
  open,
  grimoire,
  onClose,
  onConfigureRemote,
  onResult,
}: CommitSyncModalProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<GitStatusInfo | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open || !grimoire) return;
    setError(null);
    api
      .getGitStatus(grimoire.id)
      .then((info) => {
        setStatus(info);
        setMessage(info.suggestedMessage);
      })
      .catch((e) => setError(String(e)));
  }, [open, grimoire]);

  const runSync = async (push: boolean) => {
    if (!grimoire || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.commitAndSync(grimoire.id, message, push);
      onClose();
      onResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t.git.modalTitle} maxWidthClass="w-[560px]">
      <div className="p-6 flex flex-col gap-5">
        {status && (
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>
              Branche : <strong className="text-[var(--text-primary)]">{status.branch}</strong>
            </span>
            <span>{status.hasRemote ? status.remoteUrl : t.git.localOnly}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.git.changedFiles} ({status?.files.length ?? 0})
          </div>
          <div
            className="max-h-40 overflow-y-auto scroller rounded-xl border p-3 flex flex-col gap-1.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {!status || status.files.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{t.git.noChanges}</p>
            ) : (
              status.files.map((f) => (
                <div
                  key={f.path}
                  className="flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="truncate text-[var(--text-primary)]">{f.path}</span>
                  <span className="text-[10px] uppercase text-[var(--accent)] shrink-0">
                    {f.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t.git.commitMessageLabel}
          </label>
          <input
            autoFocus
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>

        {status && !status.hasRemote && grimoire && onConfigureRemote && (
          <div
            className="rounded-xl border p-4 flex items-center justify-between gap-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-col gap-1 min-w-0">
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {t.git.noRemoteTitle}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                {t.git.noRemoteHelp}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onConfigureRemote(grimoire);
              }}
              className="shrink-0 px-3.5 py-2 rounded-lg text-xs font-medium border hover:bg-[var(--bg-surface)] text-[var(--accent)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {t.git.configureRemoteCta}
            </button>
          </div>
        )}

        {error && (
          <p className="text-xs text-[var(--status-danger)] whitespace-pre-wrap">{error}</p>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          {status?.hasRemote ? (
            <>
              <button
                type="button"
                disabled={running}
                onClick={() => void runSync(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <GitCommit className="w-3.5 h-3.5" />
                {t.git.commitLocalOnly}
              </button>

              <button
                type="button"
                disabled={running}
                onClick={() => void runSync(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-strong)' }}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                {running ? t.git.syncing : t.git.commitAndSync}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={running}
              onClick={() => void runSync(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-strong)' }}
            >
              <GitCommit className="w-3.5 h-3.5" />
              {running ? t.git.syncing : t.git.commitLocalOnly}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
