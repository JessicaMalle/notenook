import { useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { BacklinkItem } from '@/types';

interface BacklinksPanelProps {
  activeNotePath: string;
  backlinks: BacklinkItem[];
  onOpenNote: (relPath: string) => void;
}

export function BacklinksPanel({
  activeNotePath,
  backlinks,
  onOpenNote,
}: BacklinksPanelProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const noteStem = activeNotePath.split('/').pop()?.replace(/\.md$/i, '') ?? activeNotePath;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`[[${noteStem}]]`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <aside
      className="w-72 shrink-0 h-full flex flex-col border-l"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="px-4 py-2.5 border-b flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Link2 className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>
          {t.workspace.backlinks} ({backlinks.length})
        </span>
      </div>

      <div className="flex-1 overflow-y-auto scroller p-4 flex flex-col gap-3">
        {backlinks.length === 0 ? (
          <div className="flex flex-col items-start gap-3.5">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {t.workspace.backlinksEmpty}
            </p>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t.workspace.copiedWikilink : t.workspace.copyWikilink(noteStem)}
            </button>
          </div>
        ) : (
          backlinks.map((item, idx) => (
            <button
              key={`${item.sourcePath}-${item.lineNumber}-${idx}`}
              type="button"
              onClick={() => onOpenNote(item.sourcePath)}
              className="w-full text-left p-3.5 rounded-xl border transition-colors hover:border-[var(--border-strong)] flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--accent)] truncate">
                  {item.sourceTitle}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">L{item.lineNumber}</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                {item.snippet}
              </p>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
