import { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

export function toggleMarkdownCheckboxAtIndex(
  markdown: string,
  checkboxIndex: number
): string {
  const lines = markdown.split('\n');
  let inFence = false;
  let currentIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/.exec(lines[i]);
    if (match) {
      if (currentIdx === checkboxIndex) {
        const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
        lines[i] = `${match[1]}${nextMark}${match[3]}`;
        break;
      }
      currentIdx++;
    }
  }

  return lines.join('\n');
}

interface DumpContentViewProps {
  content: string;
  onToggleCheckbox?: (nextMarkdown: string) => void;
}

export function DumpContentView({ content, onToggleCheckbox }: DumpContentViewProps) {
  const html = useMemo(() => {
    const rawHtml = marked.parse(content, { gfm: true, breaks: true }) as string;
    let idx = 0;
    const interactiveHtml = rawHtml.replace(
      /<input\b([^>]*\btype="checkbox"[^>]*)>/gi,
      (_match, attrs: string) => {
        const cleaned = attrs.replace(/\s*\bdisabled(?:="[^"]*")?/gi, '');
        const current = idx++;
        return `<input${cleaned} data-checkbox-index="${current}">`;
      }
    );

    return DOMPurify.sanitize(interactiveHtml, {
      ADD_TAGS: ['input'],
      ADD_ATTR: ['type', 'checked', 'data-checkbox-index'],
    });
  }, [content]);

  return (
    <div
      className="nn-prose nn-prose-compact min-w-0 flex-1"
      onChange={(e) => {
        if (!onToggleCheckbox) return;
        const target = e.target as HTMLInputElement;
        if (target?.tagName === 'INPUT' && target.type === 'checkbox') {
          const rawIdx = target.getAttribute('data-checkbox-index');
          if (rawIdx !== null) {
            const parsed = Number(rawIdx);
            if (!Number.isNaN(parsed)) {
              onToggleCheckbox(toggleMarkdownCheckboxAtIndex(content, parsed));
            }
          }
        }
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
