import { ArrowRight, FolderOpen, GitBranch, Plus, Settings, Sparkles } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { GrimoireCard as GrimoireCardType } from '@/types';
import { GrimoireCard } from './GrimoireCard';

interface HomeScreenProps {
  grimoires: GrimoireCardType[];
  openDumpCount: number;
  appVersion: string;
  onOpenGrimoire: (card: GrimoireCardType) => void;
  onOpenDump: () => void;
  onCreateNew: () => void;
  onOpenExisting: () => void;
  onCloneRepo: () => void;
  onEditGrimoire: (card: GrimoireCardType) => void;
  onRemoveGrimoire: (card: GrimoireCardType) => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  grimoires,
  openDumpCount,
  appVersion,
  onOpenGrimoire,
  onOpenDump,
  onCreateNew,
  onOpenExisting,
  onCloneRepo,
  onEditGrimoire,
  onRemoveGrimoire,
  onOpenSettings,
}: HomeScreenProps) {
  const { t } = useI18n();
  const noteGrimoires = grimoires.filter((g) => !g.isDumpVault);

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* macOS overlay titlebar drag area */}
      <header
        data-tauri-drag-region
        className="h-12 shrink-0 flex items-center justify-between pl-20 pr-5 border-b select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5" data-tauri-drag-region>
          <img
            src="/nooki-icon.png"
            alt="NoteNook"
            className="w-7 h-7 rounded-lg object-cover ring-1 ring-white/15 shadow-sm"
          />
          <span className="font-semibold text-sm tracking-tight">{t.app.name}</span>
          <span
            className="px-1.5 py-0.5 rounded-md text-[10px] font-mono border text-[var(--text-muted)]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            v{appVersion}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            {t.home.newGrimoire}
          </button>
          <button
            type="button"
            onClick={onOpenExisting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {t.home.openFolder}
          </button>
          <button
            type="button"
            onClick={onCloneRepo}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <GitBranch className="w-3.5 h-3.5" />
            {t.home.cloneRepo}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t.home.settings}
            title={t.home.settings}
            className="p-2 rounded-lg border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto scroller px-10 py-10">
        <div className="max-w-5xl mx-auto flex flex-col gap-10">
          {/* Sas de décharge mentale Hero Sanctuary Card */}
          <section
            onClick={onOpenDump}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenDump();
              }
            }}
            className="relative overflow-hidden rounded-2xl p-7 cursor-pointer border transition-all hover:border-[var(--border-strong)]"
            style={{
              background:
                'radial-gradient(circle at 88% 20%, rgba(167, 139, 250, 0.16), transparent 48%), var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex flex-col gap-2.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.home.dumpOpenCount(openDumpCount)}</span>
                </div>
                <h1 className="text-xl font-semibold tracking-tight">
                  🔮 {t.home.dumpHeroTitle}
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {t.home.dumpHeroSubtitle}
                </p>
              </div>

              <span
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border self-start sm:self-center transition-colors"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {t.home.dumpHeroButton}
                <ArrowRight className="w-4 h-4 text-[var(--accent)]" />
              </span>
            </div>
          </section>

          {/* Grimoire Cards Grid */}
          <section className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold tracking-tight">{t.home.title}</h2>
              <p className="text-xs text-[var(--text-muted)]">{t.home.subtitle}</p>
            </div>

            {noteGrimoires.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-12 flex flex-col items-center text-center gap-6"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <img
                  src="/nooki.png"
                  alt="Nooki"
                  className="w-24 h-24 rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
                />
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {t.home.emptyTitle}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{t.home.emptySubtitle}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-strong)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.home.emptyCreateCta}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenExisting}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {t.home.openFolder}
                  </button>
                  <button
                    type="button"
                    onClick={onCloneRepo}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    {t.home.cloneRepo}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {noteGrimoires.map((card) => (
                  <GrimoireCard
                    key={card.id}
                    card={card}
                    onOpen={onOpenGrimoire}
                    onEdit={onEditGrimoire}
                    onRemove={onRemoveGrimoire}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
