import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { api } from '@/lib/tauri';
import type { GrimoireCard } from '@/types';

type CaptureDest = 'dump' | 'daily' | 'inbox';

interface QuickCaptureModalProps {
  open: boolean;
  activeGrimoire: GrimoireCard | null;
  onClose: () => void;
  onCapturedToNote: (grimoireId: string, relPath: string, openFull: boolean) => void;
  onCapturedToDump: () => void;
}

export function QuickCaptureModal({
  open,
  activeGrimoire,
  onClose,
  onCapturedToNote,
  onCapturedToDump,
}: QuickCaptureModalProps) {
  const { t } = useI18n();
  const [dest, setDest] = useState<CaptureDest>('dump');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    if (activeGrimoire && !activeGrimoire.isDumpVault) {
      setDest(activeGrimoire.captureMode === 'inbox' ? 'inbox' : 'daily');
    } else {
      setDest('dump');
    }
    setContent('');
    setTagsText('');
    window.setTimeout(() => textareaRef.current?.focus(), 20);
  }, [open, activeGrimoire]);

  const handleSave = async (openFull: boolean) => {
    const trimmed = content.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(/[,\s]+/)
        .map((s) => s.trim().replace(/^#/, ''))
        .filter(Boolean);

      if (dest === 'dump' || !activeGrimoire) {
        const category = tags[0];
        await api.addDumpEntry(trimmed, category);
        onCapturedToDump();
        onClose();
      } else {
        const relPath = await api.appendQuickCapture(
          activeGrimoire.id,
          trimmed,
          tags,
          dest
        );
        onCapturedToNote(activeGrimoire.id, relPath, openFull);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t.capture.title} maxWidthClass="w-[560px]">
      <div className="p-6 flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t.capture.destinationLabel}
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDest('dump')}
              className="px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors"
              style={{
                backgroundColor: dest === 'dump' ? 'var(--accent-soft)' : 'transparent',
                borderColor: dest === 'dump' ? 'var(--border-strong)' : 'var(--border-subtle)',
              }}
            >
              {t.capture.destDump}
            </button>
            {activeGrimoire && !activeGrimoire.isDumpVault && (
              <>
                <button
                  type="button"
                  onClick={() => setDest('daily')}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor: dest === 'daily' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      dest === 'daily' ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  {t.capture.destDaily}
                </button>
                <button
                  type="button"
                  onClick={() => setDest('inbox')}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor: dest === 'inbox' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      dest === 'inbox' ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  {t.capture.destInbox}
                </button>
              </>
            )}
          </div>
        </div>

        <textarea
          ref={textareaRef}
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSave(false);
            }
          }}
          placeholder={t.capture.contentPlaceholder}
          className="w-full p-3.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-none leading-relaxed"
          style={{ borderColor: 'var(--border-subtle)' }}
        />

        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder={t.capture.tagsPlaceholder}
          className="w-full px-3.5 py-2.5 rounded-xl border text-xs bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          style={{ borderColor: 'var(--border-subtle)' }}
        />

        <div className="flex items-center justify-end gap-2.5 pt-2">
          {dest !== 'dump' && activeGrimoire && (
            <button
              type="button"
              disabled={!content.trim() || saving}
              onClick={() => void handleSave(true)}
              className="px-4 py-2 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)] disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {t.capture.saveAndOpen}
            </button>
          )}
          <button
            type="button"
            disabled={!content.trim() || saving}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t.capture.saveAndClose}
          </button>
        </div>
      </div>
    </Modal>
  );
}
