import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from '@/i18n';
import { computeLineDiff } from '@/lib/diff';
import { groupDumpEntriesByDay } from '@/lib/dumpHelpers';
import type { DumpEntry } from '@/types';

describe('computeLineDiff', () => {
  it('computes additions, removals, and unchanged lines', () => {
    const diff = computeLineDiff('alpha\nbeta\ngamma', 'alpha\nbeta-2\ngamma\ndelta');
    expect(diff).toEqual([
      { type: 'same', text: 'alpha' },
      { type: 'remove', text: 'beta' },
      { type: 'add', text: 'beta-2' },
      { type: 'same', text: 'gamma' },
      { type: 'add', text: 'delta' },
    ]);
  });
});

describe('groupDumpEntriesByDay', () => {
  it('groups entries into today and yesterday buckets', () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);

    const entries: DumpEntry[] = [
      {
        id: '1',
        filePath: 'thoughts/1.md',
        content: 'Idée ce soir',
        createdAt: now.toISOString(),
        category: 'idee',
        status: 'open',
        movedTo: null,
      },
      {
        id: '2',
        filePath: 'thoughts/2.md',
        content: 'Pensée hier',
        createdAt: yesterday.toISOString(),
        category: null,
        status: 'open',
        movedTo: null,
      },
    ];

    const groups = groupDumpEntriesByDay(entries, 'fr', 'Ce soir', 'Hier');
    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe('Ce soir');
    expect(groups[1].label).toBe('Hier');
  });
});

describe('formatRelativeTime', () => {
  it('handles null timestamps cleanly', () => {
    expect(formatRelativeTime(null, 'fr')).toBe('Aucun commit');
    expect(formatRelativeTime(null, 'en')).toBe('No commits yet');
  });
});
