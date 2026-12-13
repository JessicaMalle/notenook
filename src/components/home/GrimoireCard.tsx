import { Folder, Globe, Lock, Settings2, Trash2 } from 'lucide-react';
import { formatRelativeTime, useI18n } from '@/i18n';
import type { GrimoireCard as GrimoireCardType } from '@/types';

interface GrimoireCardProps {
  card: GrimoireCardType;
  onOpen: (card: GrimoireCardType) => void;
  onEdit: (card: GrimoireCardType) => void;
  onRemove: (card: GrimoireCardType) => void;
}

export function GrimoireCard({ card, onOpen, onEdit, onRemove }: GrimoireCardProps) {
  const { locale, t } = useI18n();

  const visibilityLabel =
    card.visibility === 'public'
      ? t.home.visibility.public
      : card.visibility === 'local'
        ? t.home.visibility.local
        : t.home.visibility.private;

  const VisibilityIcon =
    card.visibility === 'public' ? Globe : card.visibility === 'local' ? Folder : Lock;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !card.missingOnDisk && onOpen(card)}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !card.missingOnDisk) {
          e.preventDefault();
          onOpen(card);
        }
      }}
      className={`grimoire-card group relative rounded-2xl p-6 text-left select-none cursor-pointer flex flex-col justify-between gap-4 ${
        card.missingOnDisk ? 'opacity-65 cursor-not-allowed' : ''
      }`}
    >
      {/* Top row: Folder-branch icon + owner/repo slug + visibility pill + hover actions */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            aria-hidden="true"
          >
            {/* Custom folder + git-branch emblem matching reference card */}
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path
                d="M3 6.5A2.5 2.5 0 0 1 5.5 4H9l2 2h7.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z"
                strokeLinejoin="round"
              />
              <circle cx="9.5" cy="11.5" r="1.3" fill="currentColor" stroke="none" />
              <circle cx="14.5" cy="14.5" r="1.3" fill="currentColor" stroke="none" />
              <path d="M9.5 12.8V16M9.5 13.5c0 .9 5 .1 5 1" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-semibold text-[15px] tracking-tight truncate text-[var(--text-primary)]">
            {card.slug}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1">
            <button
              type="button"
              title={t.home.editCard}
              aria-label={t.home.editCard}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(card);
              }}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
            {!card.isDumpVault && (
              <button
                type="button"
                title={t.home.removeFromList}
                aria-label={t.home.removeFromList}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(card);
                }}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--status-danger)] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border"
            style={{
              backgroundColor: 'var(--bg-pill)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <VisibilityIcon className="w-3 h-3" />
            {visibilityLabel}
          </span>
        </div>
      </div>

      {/* Middle row: Description + emoji */}
      <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] line-clamp-2">
        {card.missingOnDisk ? t.home.missingFolder : card.description}{' '}
        {!card.missingOnDisk && card.emoji && <span>{card.emoji}</span>}
      </p>

      {/* Bottom row: Commit message + relative timestamp */}
      <div className="flex items-center justify-between gap-3 pt-1 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-2 min-w-0">
          {card.dirtyCount > 0 && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
              title={t.home.uncommittedDot(card.dirtyCount)}
            />
          )}
          <span className="truncate font-mono text-[12px]">
            {card.lastCommitMessage || t.home.noCommitsYet}
          </span>
        </div>
        <span className="shrink-0 whitespace-nowrap">
          {formatRelativeTime(card.lastCommitTimestamp, locale)}
        </span>
      </div>
    </div>
  );
}
