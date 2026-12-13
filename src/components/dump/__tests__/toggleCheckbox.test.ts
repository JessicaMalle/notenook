import { describe, expect, it } from 'vitest';
import { toggleMarkdownCheckboxAtIndex } from '@/components/dump/DumpContentView';

describe('toggleMarkdownCheckboxAtIndex', () => {
  it('toggles the targeted checkbox while ignoring fenced code blocks', () => {
    const md = [
      '- [ ] Première tâche',
      '```md',
      '- [ ] Faux todo',
      '```',
      '- [x] Deuxième tâche `code`',
    ].join('\n');

    const toggledFirst = toggleMarkdownCheckboxAtIndex(md, 0);
    expect(toggledFirst).toContain('- [x] Première tâche');
    expect(toggledFirst).toContain('- [ ] Faux todo');
    expect(toggledFirst).toContain('- [x] Deuxième tâche `code`');

    const toggledSecond = toggleMarkdownCheckboxAtIndex(toggledFirst, 1);
    expect(toggledSecond).toContain('- [ ] Deuxième tâche `code`');
  });
});
