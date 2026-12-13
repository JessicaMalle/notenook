import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { api } from '@/lib/tauri';
import type { ConflictChoice, ConflictResolution, GitConflictFile, SyncResult } from '@/types';

interface ConflictResolutionModalProps {
  open: boolean;
  grimoireId: string | null;
  conflicts: GitConflictFile[];
  onClose: () => void;
  onResolved: (res: SyncResult) => void;
}

export function ConflictResolutionModal({
  open,
  grimoireId,
  conflicts,
  onClose,
  onResolved,
}: ConflictResolutionModalProps) {
  const { t } = useI18n();
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>({});
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, ConflictChoice> = {};
    for (const c of conflicts) {
      initial[c.path] = 'keep_both';
    }
    setChoices(initial);
    setError(null);
  }, [conflicts]);

  const handleApply = async () => {
    if (!grimoireId || resolving) return;
    setResolving(true);
    setError(null);
    try {
      const resolutions: ConflictResolution[] = conflicts.map((c) => ({
        path: c.path,
        choice: choices[c.path] ?? 'keep_both',
        localContent: c.localContent,
        remoteContent: c.remoteContent,
      }));
      const res = await api.resolveGitConflicts(grimoireId, resolutions);
      onResolved(res);
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setResolving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.git.conflictsTitle}
      locked
      maxWidthClass="w-[740px]"
    >
      <div className="p-6 flex flex-col gap-5 overflow-y-auto scroller max-h-[75vh]">
        <div
          className="flex items-start gap-3 p-3.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'rgba(251, 191, 36, 0.1)',
            borderColor: 'rgba(251, 191, 36, 0.35)',
            color: 'var(--text-primary)',
          }}
        >
          <AlertTriangle className="w-4 h-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">{t.git.conflictsSubtitle}</p>
        </div>

        {conflicts.map((conflict) => {
          const selected = choices[conflict.path] ?? 'keep_both';
          return (
            <div
              key={conflict.path}
              className="rounded-xl border p-5 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="font-mono text-xs font-semibold text-[var(--accent)]">
                {conflict.path}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {t.git.localVersion}
                  </div>
                  <pre
                    className="h-36 overflow-y-auto scroller p-3 rounded-lg border text-[11px] font-mono whitespace-pre-wrap"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {conflict.localContent}
                  </pre>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {t.git.remoteVersion}
                  </div>
                  <pre
                    className="h-36 overflow-y-auto scroller p-3 rounded-lg border text-[11px] font-mono whitespace-pre-wrap"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {conflict.remoteContent}
                  </pre>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {(
                  [
                    ['keep_local', t.git.choiceKeepLocal],
                    ['keep_remote', t.git.choiceKeepRemote],
                    ['keep_both', t.git.choiceKeepBoth],
                  ] as [ConflictChoice, string][]
                ).map(([choice, label]) => {
                  const active = selected === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() =>
                        setChoices((prev) => ({ ...prev, [conflict.path]: choice }))
                      }
                      className="px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: active
                          ? 'var(--border-strong)'
                          : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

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
            disabled={resolving}
            onClick={() => void handleApply()}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            {t.git.applyResolutions}
          </button>
        </div>
      </div>
    </Modal>
  );
}
