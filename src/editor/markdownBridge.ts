import type { JSONContent } from '@tiptap/core';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

export interface SplitMarkdown {
  frontmatter: string | null;
  body: string;
}

export function splitFrontmatter(md: string): SplitMarkdown {
  const normalized = md.replace(/^\ufeff/, '');
  if (normalized.startsWith('---\n')) {
    const end = normalized.indexOf('\n---\n', 4);
    if (end !== -1) {
      return {
        frontmatter: normalized.slice(0, end + 5),
        body: normalized.slice(end + 5),
      };
    }
    const endEof = normalized.indexOf('\n---', 4);
    if (endEof !== -1 && endEof + 4 === normalized.length) {
      return {
        frontmatter: normalized.slice(0, endEof + 4),
        body: '',
      };
    }
  }
  return { frontmatter: null, body: normalized };
}

function isRemoteOrDataUrl(src: string): boolean {
  return /^(https?:|data:|blob:|asset:)/i.test(src);
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function transformTaskListsInHtml(html: string): string {
  // Convert GFM checkbox <li> into Tiptap taskItem <li data-type="taskItem" data-checked="...">
  const withTaskItems = html.replace(
    /<li>\s*(?:<p>)?\s*<input\b([^>]*\btype="checkbox"[^>]*)>\s*/gi,
    (_match, attrs: string) => {
      const checked = /\bchecked\b/i.test(attrs);
      const wasParagraph = _match.includes('<p>');
      return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}">${wasParagraph ? '<p>' : '<p>'}`;
    }
  );

  // Close <p> before </li> or nested <ul> if marked didn't wrap tight list items in <p>
  const balancedTaskItems = withTaskItems.replace(
    /(<li data-type="taskItem" data-checked="(?:true|false)">)<p>([\s\S]*?)<\/li>/gi,
    (_m, openLi: string, inner: string) => {
      let body = inner;
      if (body.includes('</p>')) {
        return `${openLi}<p>${body}</li>`;
      }
      const nestedIdx = body.search(/<(?:ul|ol)\b/i);
      if (nestedIdx !== -1) {
        const beforeNested = body.slice(0, nestedIdx).trim();
        const nestedPart = body.slice(nestedIdx);
        return `${openLi}<p>${beforeNested}</p>${nestedPart}</li>`;
      }
      return `${openLi}<p>${body.trim()}</p></li>`;
    }
  );

  // Mark <ul> whose direct child is a taskItem as <ul data-type="taskList">
  return balancedTaskItems.replace(
    /<ul>(\s*<li data-type="taskItem")/gi,
    '<ul data-type="taskList">$1'
  );
}

export function markdownBodyToTiptapHtml(
  body: string,
  resolveAssetSrc: (rel: string) => string
): string {
  const rawHtml = marked.parse(body, { gfm: true, breaks: false }) as string;
  const withTasks = transformTaskListsInHtml(rawHtml);

  // Rewrite local image src attributes while preserving original relative path in data-rel-src
  const rewrittenHtml = withTasks.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    const srcMatch = /\bsrc="([^"]*)"/i.exec(attrs);
    if (!srcMatch) return `<img${attrs}>`;
    const origSrc = srcMatch[1];
    if (isRemoteOrDataUrl(origSrc)) {
      return `<img${attrs}>`;
    }
    const resolved = escapeHtmlAttr(resolveAssetSrc(origSrc));
    const relAttr = `data-rel-src="${escapeHtmlAttr(origSrc)}"`;
    const replacedAttrs = attrs.replace(/\bsrc="[^"]*"/i, `src="${resolved}" ${relAttr}`);
    return `<img${replacedAttrs}>`;
  });

  if (typeof (DOMPurify as unknown as { sanitize?: unknown })?.sanitize === 'function') {
    return DOMPurify.sanitize(rewrittenHtml, {
      ADD_ATTR: ['data-type', 'data-checked', 'data-rel-src'],
      ALLOWED_URI_REGEXP:
        /^(?:(?:https?|mailto|asset|data|blob):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    });
  }

  // Fallback for DOM-less Node test environments (Tauri WebView always executes DOMPurify above)
  return rewrittenHtml
    .replace(/<(script|style|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript):[^"']*\2/gi, '$1=$2#$2');
}

function serializeMarks(text: string, marks: JSONContent['marks']): string {
  if (!marks || marks.length === 0) return text;
  let out = text;

  const hasCode = marks.some((m) => m.type === 'code');
  if (hasCode) {
    const backticks = out.includes('`') ? '``' : '`';
    out = `${backticks}${out}${backticks}`;
  }

  for (const mark of marks) {
    if (mark.type === 'bold') {
      out = `**${out}**`;
    } else if (mark.type === 'italic') {
      out = `*${out}*`;
    } else if (mark.type === 'strike') {
      out = `~~${out}~~`;
    } else if (mark.type === 'link') {
      const href = String(mark.attrs?.href ?? '');
      out = `[${out}](${href})`;
    }
  }
  return out;
}

function serializeInline(nodes: JSONContent[] | undefined): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return serializeMarks(node.text ?? '', node.marks);
      }
      if (node.type === 'hardBreak') {
        return '  \n';
      }
      if (node.type === 'image') {
        const alt = String(node.attrs?.alt ?? '');
        const rel = node.attrs?.relSrc ? String(node.attrs.relSrc) : '';
        const src = rel || String(node.attrs?.src ?? '');
        return `![${alt}](${src})`;
      }
      return '';
    })
    .join('');
}

function serializeList(listNode: JSONContent, depth: number): string {
  const items = listNode.content ?? [];
  const isOrdered = listNode.type === 'orderedList';
  const isTaskList = listNode.type === 'taskList';
  const start = Number(listNode.attrs?.start ?? 1);
  const indent = '  '.repeat(depth);

  return items
    .map((item, idx) => {
      const prefix = isTaskList
        ? `${indent}- [${item.attrs?.checked ? 'x' : ' '}] `
        : isOrdered
          ? `${indent}${start + idx}. `
          : `${indent}- `;

      const children = item.content ?? [];
      if (children.length === 0) {
        return prefix.trimEnd();
      }

      const lines: string[] = [];
      children.forEach((child, cIdx) => {
        if (
          child.type === 'bulletList' ||
          child.type === 'orderedList' ||
          child.type === 'taskList'
        ) {
          lines.push(serializeList(child, depth + 1));
        } else {
          const rendered = serializeBlock(child, depth);
          if (cIdx === 0) {
            lines.push(`${prefix}${rendered}`);
          } else {
            lines.push(
              rendered
                .split('\n')
                .map((l) => `${indent}  ${l}`)
                .join('\n')
            );
          }
        }
      });

      return lines.join('\n');
    })
    .join('\n');
}

function serializeBlock(node: JSONContent, depth = 0): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInline(node.content);
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${'#'.repeat(level)} ${serializeInline(node.content)}`;
    }
    case 'blockquote': {
      const inner = (node.content ?? []).map((c) => serializeBlock(c, depth)).join('\n\n');
      return inner
        .split('\n')
        .map((line) => (line.trim() === '' ? '>' : `> ${line}`))
        .join('\n');
    }
    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '');
      const code = (node.content ?? []).map((n) => n.text ?? '').join('');
      const fence = code.includes('```') ? '~~~~' : '```';
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    case 'horizontalRule':
      return '---';
    case 'image': {
      const alt = String(node.attrs?.alt ?? '');
      const rel = node.attrs?.relSrc ? String(node.attrs.relSrc) : '';
      const src = rel || String(node.attrs?.src ?? '');
      return `![${alt}](${src})`;
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return serializeList(node, depth);
    default:
      return serializeInline(node.content);
  }
}

export function tiptapJsonToMarkdown(doc: JSONContent, frontmatter: string | null): string {
  const blocks = (doc.content ?? []).map((node) => serializeBlock(node, 0));
  const body = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trimEnd();
  const prefix = frontmatter
    ? frontmatter.endsWith('\n')
      ? `${frontmatter}\n`
      : `${frontmatter}\n\n`
    : '';

  if (!body) {
    return prefix;
  }
  return `${prefix}${body}\n`;
}
