import type { DumpEntry, Locale } from '@/types';

export interface DumpGroup {
  key: string;
  label: string;
  entries: DumpEntry[];
}

export function groupDumpEntriesByDay(
  entries: DumpEntry[],
  locale: Locale,
  todayLabel: string,
  yesterdayLabel: string
): DumpGroup[] {
  const now = new Date();
  const todayKey = toDayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = toDayKey(yesterday);

  const map = new Map<string, DumpGroup>();

  for (const entry of entries) {
    const parsed = new Date(entry.createdAt);
    const key = Number.isNaN(parsed.getTime()) ? 'unknown' : toDayKey(parsed);
    let label = key;
    if (key === todayKey) {
      label = todayLabel;
    } else if (key === yesterdayKey) {
      label = yesterdayLabel;
    } else if (!Number.isNaN(parsed.getTime())) {
      label = parsed.toLocaleDateString(locale === 'en' ? 'en-US' : 'fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
    }

    const existing = map.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      map.set(key, { key, label, entries: [entry] });
    }
  }

  return Array.from(map.values());
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeOnly(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(locale === 'en' ? 'en-US' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
