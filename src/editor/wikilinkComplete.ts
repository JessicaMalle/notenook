import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import type { NoteIndexItem } from '@/types';

export function createMarkdownAutocomplete(
  getNotes: () => NoteIndexItem[],
  getTags: () => string[]
) {
  const source = (context: CompletionContext): CompletionResult | null => {
    const before = context.matchBefore(/\[\[[^\]\n]*$/);
    if (before) {
      const query = before.text.slice(2).toLowerCase();
      const options = getNotes()
        .filter((n) => {
          const stem = n.path.replace(/\.md$/i, '');
          return (
            n.title.toLowerCase().includes(query) ||
            stem.toLowerCase().includes(query)
          );
        })
        .map((n) => {
          const stem = n.path.replace(/\.md$/i, '');
          return {
            label: stem,
            detail: n.title !== stem ? n.title : undefined,
            apply: `${stem}]]`,
            type: 'text',
          };
        });

      return {
        from: before.from + 2,
        options,
        validFor: /^[^\]\n]*$/,
      };
    }

    const tagMatch = context.matchBefore(/(?:^|\s)#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]*$/);
    if (tagMatch) {
      const hashIdx = tagMatch.text.lastIndexOf('#');
      const query = tagMatch.text.slice(hashIdx + 1).toLowerCase();
      const options = getTags()
        .filter((t) => t.toLowerCase().includes(query))
        .map((t) => ({
          label: `#${t}`,
          apply: `#${t}`,
          type: 'keyword',
        }));
      return {
        from: tagMatch.from + hashIdx,
        options,
        validFor: /^#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]*$/,
      };
    }

    return null;
  };

  return autocompletion({
    override: [source],
    activateOnTyping: true,
  });
}
