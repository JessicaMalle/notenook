import { useEffect, useRef } from 'react';
import { api } from '@/lib/tauri';
import type { GrimoireCard, SyncResult } from '@/types';

interface UseAutoSyncOptions {
  grimoire: GrimoireCard | null;
  lastTypedAtRef: React.MutableRefObject<number>;
  hasPendingConflicts: boolean;
  onSynced: (res: SyncResult) => void;
}

export function useAutoSync({
  grimoire,
  lastTypedAtRef,
  hasPendingConflicts,
  onSynced,
}: UseAutoSyncOptions) {
  const runningRef = useRef(false);

  useEffect(() => {
    if (!grimoire || !grimoire.autoSyncEnabled || grimoire.missingOnDisk) {
      return;
    }

    const intervalMs = Math.max(30, grimoire.autoSyncIntervalSecs || 300) * 1000;

    const timer = window.setInterval(async () => {
      if (runningRef.current || hasPendingConflicts) return;
      if (Date.now() - lastTypedAtRef.current < 10_000) return;

      runningRef.current = true;
      try {
        const res = await api.commitAndSync(grimoire.id, undefined, grimoire.hasRemote);
        onSynced(res);
      } catch {
        // Silent in background auto-sync; manual sync reports detailed errors
      } finally {
        runningRef.current = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [grimoire, lastTypedAtRef, hasPendingConflicts, onSynced]);
}
