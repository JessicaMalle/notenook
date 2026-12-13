import { useEffect, useMemo, useState } from 'react';
import { GitCommit, History, RotateCcw } from 'lucide-react';
import { formatRelativeTime, useI18n } from '@/i18n';
import { computeLineDiff } from '@/lib/diff';
import { api } from '@/lib/tauri';
import type { GitCommitItem } from '@/types';

interface FileHistoryPanelProps {
  grimoireId: string;
  notePath: string;
  currentContent: string;
  onRestored: (restoredContent: string) => void;
  onCreateSnapshot: () => void;
}

export function FileHistoryPanel({
  grimoireId,
  notePath,
  currentContent,
  onRestored,
  onCreateSnapshot,
}: FileHistoryPanelProps) {
  const { locale, t } = useI18n();
  const [commits, setCommits] = useState<GitCommitItem[]>([]);
  const [selectedHash, setSelectedHash] = useState<string | null>(null);
  const [historicalContent, setHistoricalContent] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSelectedHash(null);
    setHistoricalContent('');
    api
      .getFileHistory(grimoireId, notePath)
      .then((list) => {
        setCommits(list);
        if (list.length > 0) {
          setSelectedHash(list[0].hash);
        }
      })
      .catch(() => setCommits([]));
  }, [grimoireId, notePath]);

  useEffect(() => {
    if (!selectedHash) return;
    setLoading(true);
    api
      .getFileAtCommit(grimoireId, notePath, selectedHash)
      .then((text) => setHistoricalContent(text))
      .catch(() => setHistoricalContent(''))
      .finally(() => setLoading(false));
  }, [grimoireId, notePath, selectedHash]);

  const diffLines = useMemo(() => {
    if (!selectedHash) return [];
    return computeLineDiff(historicalContent, currentContent);
  }, [historicalContent, currentContent, selectedHash]);

  const handleRestore = async () => {
    if (!selectedHash) return;
    const restored = await api.restoreFileVersion(grimoireId, notePath, selectedHash);
    onRestored(restored);
  };

  return (
    <aside
      className="w-80 shrink-0 h-full flex flex-col border-l"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="px-4 py-2.5 border-b flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <History className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>{t.workspace.history}</span>
      </div>

      <div className="flex-1 overflow-y-auto scroller p-4 flex flex-col gap-4">
        {commits.length === 0 ? (
          <div className="flex flex-col items-start gap-3.5">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {t.workspace.historyEmpty}
            </p>
            <button
              type="button"
              onClick={onCreateSnapshot}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <GitCommit className="w-3.5 h-3.5" />
              {t.workspace.createSnapshotCta}
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {commits.map((c) => {
                const active = selectedHash === c.hash;
                return (
                  <button
                    key={c.hash}
                    type="button"
                    onClick={() => setSelectedHash(c.hash)}
                    className="w-full text-left p-2.5 rounded-xl border transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: active ? 'var(--border-strong)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {c.message}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mt-1">
                      <span>{c.hash.slice(0, 7)}</span>
                      <span>{formatRelativeTime(c.timestamp, locale)}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedHash && (
              <div
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div
                  className="px-3 py-2 flex items-center justify-between border-b"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {selectedHash.slice(0, 7)} → local
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRestore()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-white"
                    style={{ backgroundColor: 'var(--accent-strong)' }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t.workspace.restoreVersion}
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto scroller p-2 font-mono text-[11px] leading-relaxed bg-[var(--bg-canvas)]">
                  {loading ? (
                    <div className="text-[var(--text-muted)] p-2">…</div>
                  ) : (
                    diffLines.map((line, i) => (
                      <div
                        key={i}
                        className="px-1.5 whitespace-pre-wrap break-words rounded"
                        style={{
                          backgroundColor:
                            line.type === 'add'
                              ? 'rgba(74, 222, 128, 0.12)'
                              : line.type === 'remove'
                                ? 'rgba(248, 113, 113, 0.14)'
                                : 'transparent',
                          color:
                            line.type === 'add'
                              ? 'var(--status-success)'
                              : line.type === 'remove'
                                ? 'var(--status-danger)'
                                : 'var(--text-muted)',
                        }}
                      >
                        {line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : '  '}
                        {line.text}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
