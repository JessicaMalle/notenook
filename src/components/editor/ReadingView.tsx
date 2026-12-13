import { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { resolveLocalAssetUrl } from '@/lib/tauri';

interface ReadingViewProps {
  grimoirePath: string;
  content: string;
  onOpenWikilink: (target: string) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripFrontmatter(md: string): string {
  const clean = md.replace(/^\ufeff/, '');
  if (clean.startsWith('---\n')) {
    const end = clean.indexOf('\n---\n', 4);
    if (end !== -1) {
      return clean.slice(end + 5);
    }
  }
  return clean;
}

export function ReadingView({ grimoirePath, content, onOpenWikilink }: ReadingViewProps) {
  const html = useMemo(() => {
    let body = stripFrontmatter(content);
    // Transform [[Target|Alias]] and [[Target]] into clickable wikilink anchors
    body = body.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) => {
      const cleanTarget = target.trim();
      const label = (alias ?? cleanTarget).trim();
      return `<a href="#wikilink" class="nn-wikilink" data-wikilink="${escapeHtml(cleanTarget)}">${escapeHtml(label)}</a>`;
    });

    // Transform local image paths ![alt](assets/...)
    body = body.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt: string, src: string) => {
      const resolved =
        src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')
          ? src
          : resolveLocalAssetUrl(grimoirePath, src);
      return `![${alt}](${resolved})`;
    });

    const rawHtml = marked.parse(body, { gfm: true, breaks: true }) as string;
    return DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ['data-wikilink'],
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    });
  }, [content, grimoirePath]);

  return (
    <div className="h-full overflow-y-auto scroller px-6 py-8">
      <article
        className="nn-prose max-w-[760px] mx-auto pb-24"
        onClick={(e) => {
          const el = (e.target as HTMLElement)?.closest?.('[data-wikilink]') as HTMLElement | null;
          if (el) {
            e.preventDefault();
            const target = el.getAttribute('data-wikilink');
            if (target) onOpenWikilink(target);
          }
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
