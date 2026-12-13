import { syntaxTree } from '@codemirror/language';
import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';

export interface LivePreviewCallbacks {
  resolveAssetSrc: (relPath: string) => string;
  onOpenWikilink: (target: string) => void;
}

class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly bracketFrom: number
  ) {
    super();
  }

  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked && other.bracketFrom === this.bracketFrom;
  }

  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = this.checked;
    input.className = 'cm-lp-checkbox';
    input.setAttribute('aria-label', 'Task checkbox');
    input.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const next = this.checked ? '[ ]' : '[x]';
      view.dispatch({
        changes: { from: this.bracketFrom, to: this.bracketFrom + 3, insert: next },
      });
    });
    return input;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class HorizontalRuleWidget extends WidgetType {
  toDOM(): HTMLElement {
    const hr = document.createElement('hr');
    hr.className = 'cm-lp-hr';
    return hr;
  }
}

class InlineImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string
  ) {
    super();
  }

  eq(other: InlineImageWidget): boolean {
    return other.src === this.src && other.alt === this.alt;
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-image-widget';
    const img = document.createElement('img');
    img.src = this.src;
    img.alt = this.alt;
    img.loading = 'lazy';
    wrap.appendChild(img);
    return wrap;
  }
}

function selectionTouchesRange(view: EditorView, from: number, to: number): boolean {
  for (const r of view.state.selection.ranges) {
    if (r.from <= to && r.to >= from) {
      return true;
    }
  }
  return false;
}

interface PendingDeco {
  from: number;
  to: number;
  side: number;
  deco: Decoration;
}

function buildLiveDecorations(
  view: EditorView,
  callbacks: LivePreviewCallbacks
): DecorationSet {
  const items: PendingDeco[] = [];
  const tree = syntaxTree(view.state);
  const doc = view.state.doc;

  for (const { from, to } of view.visibleRanges) {
    // 1. Lezer Markdown AST decorations
    tree.iterate({
      from,
      to,
      enter(node) {
        const name = node.name;
        const startLine = doc.lineAt(node.from);
        const endLine = doc.lineAt(node.to);
        const singleLine = startLine.number === endLine.number;
        const active = selectionTouchesRange(view, startLine.from, endLine.to);

        if (name === 'ATXHeading1' || name === 'ATXHeading2' || name === 'ATXHeading3' || name === 'ATXHeading4' || name === 'ATXHeading5' || name === 'ATXHeading6') {
          const cls =
            name === 'ATXHeading1'
              ? 'cm-lp-h1'
              : name === 'ATXHeading2'
                ? 'cm-lp-h2'
                : 'cm-lp-h3';
          items.push({
            from: startLine.from,
            to: startLine.from,
            side: -1,
            deco: Decoration.line({ class: cls }),
          });
        } else if (name === 'HeaderMark' && singleLine && !active) {
          // Hide `# ` prefix when cursor is on another line
          const afterMark = Math.min(node.to + 1, startLine.to);
          const sliceAfter = doc.sliceString(node.to, afterMark);
          const hideTo = sliceAfter === ' ' ? afterMark : node.to;
          items.push({
            from: node.from,
            to: hideTo,
            side: 0,
            deco: Decoration.replace({}),
          });
        } else if (name === 'StrongEmphasis' && singleLine) {
          items.push({
            from: node.from,
            to: node.to,
            side: 1,
            deco: Decoration.mark({ class: 'cm-lp-bold' }),
          });
        } else if (name === 'Emphasis' && singleLine) {
          items.push({
            from: node.from,
            to: node.to,
            side: 1,
            deco: Decoration.mark({ class: 'cm-lp-italic' }),
          });
        } else if (name === 'Strikethrough' && singleLine) {
          items.push({
            from: node.from,
            to: node.to,
            side: 1,
            deco: Decoration.mark({ class: 'cm-lp-strike' }),
          });
        } else if (name === 'InlineCode' && singleLine) {
          items.push({
            from: node.from,
            to: node.to,
            side: 1,
            deco: Decoration.mark({ class: 'cm-lp-code' }),
          });
        } else if (
          (name === 'EmphasisMark' || name === 'CodeMark' || name === 'StrikethroughMark') &&
          singleLine &&
          !selectionTouchesRange(view, node.node.parent?.from ?? node.from, node.node.parent?.to ?? node.to)
        ) {
          items.push({
            from: node.from,
            to: node.to,
            side: 0,
            deco: Decoration.replace({}),
          });
        } else if (name === 'Blockquote') {
          for (let ln = startLine.number; ln <= endLine.number; ln++) {
            const line = doc.line(ln);
            items.push({
              from: line.from,
              to: line.from,
              side: -1,
              deco: Decoration.line({ class: 'cm-lp-quote' }),
            });
          }
        } else if (name === 'QuoteMark' && singleLine && !active) {
          const after = Math.min(node.to + 1, startLine.to);
          const hideTo = doc.sliceString(node.to, after) === ' ' ? after : node.to;
          items.push({
            from: node.from,
            to: hideTo,
            side: 0,
            deco: Decoration.replace({}),
          });
        } else if (name === 'HorizontalRule' && singleLine && !active) {
          items.push({
            from: node.from,
            to: node.to,
            side: 0,
            deco: Decoration.replace({ widget: new HorizontalRuleWidget() }),
          });
        }
      },
    });

    // 2. Line-by-line decorations for task checkboxes, #tags, [[wikilinks]], and local images
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      const text = line.text;
      const lineActive = selectionTouchesRange(view, line.from, line.to);

      // Task checkbox: `- [ ] ` or `- [x] `
      const taskMatch = /^(\s*[-*+]\s+)(\[[ xX]\])(\s+.*)$/.exec(text);
      if (taskMatch && !lineActive) {
        const bracketFrom = line.from + taskMatch[1].length;
        const checked = taskMatch[2].toLowerCase() === '[x]';
        items.push({
          from: line.from + taskMatch[1].indexOf(taskMatch[1].trimStart()),
          to: bracketFrom + 3,
          side: 0,
          deco: Decoration.replace({
            widget: new CheckboxWidget(checked, bracketFrom),
          }),
        });
      }

      // Wikilinks: [[Target]] or [[Target|Alias]]
      const wikiRe = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
      let wm: RegExpExecArray | null;
      while ((wm = wikiRe.exec(text)) !== null) {
        const wFrom = line.from + wm.index;
        const wTo = wFrom + wm[0].length;
        const target = wm[1].trim();
        items.push({
          from: wFrom,
          to: wTo,
          side: 2,
          deco: Decoration.mark({
            class: 'cm-lp-wikilink',
            attributes: { 'data-wikilink': target },
          }),
        });
        if (!lineActive) {
          // Hide [[ and ]] (and target| if alias exists)
          if (wm[2]) {
            const aliasStart = wFrom + wm[0].indexOf('|') + 1;
            items.push({ from: wFrom, to: aliasStart, side: 0, deco: Decoration.replace({}) });
            items.push({ from: wTo - 2, to: wTo, side: 0, deco: Decoration.replace({}) });
          } else {
            items.push({ from: wFrom, to: wFrom + 2, side: 0, deco: Decoration.replace({}) });
            items.push({ from: wTo - 2, to: wTo, side: 0, deco: Decoration.replace({}) });
          }
        }
      }

      // Inline #tags (outside headings)
      if (!text.trimStart().startsWith('#')) {
        const tagRe = /(^|[\s(])(#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]+)/g;
        let tm: RegExpExecArray | null;
        while ((tm = tagRe.exec(text)) !== null) {
          const tFrom = line.from + tm.index + tm[1].length;
          const tTo = tFrom + tm[2].length;
          items.push({
            from: tFrom,
            to: tTo,
            side: 2,
            deco: Decoration.mark({ class: 'cm-lp-tag' }),
          });
        }
      }

      // Inline image preview: ![alt](src) on its own line when not active
      const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(text.trim());
      if (imgMatch && !lineActive) {
        const src = imgMatch[2].startsWith('http') || imgMatch[2].startsWith('data:')
          ? imgMatch[2]
          : callbacks.resolveAssetSrc(imgMatch[2]);
        items.push({
          from: line.to,
          to: line.to,
          side: 3,
          deco: Decoration.widget({
            widget: new InlineImageWidget(src, imgMatch[1]),
            side: 1,
          }),
        });
      }

      if (line.to >= to) break;
      pos = line.to + 1;
    }
  }

  items.sort((a, b) => a.from - b.from || a.side - b.side || a.to - b.to);

  const builder = new RangeSetBuilder<Decoration>();
  let lastReplaceTo = -1;
  for (const item of items) {
    // Prevent overlapping replace ranges which CodeMirror forbids
    if (item.deco.spec.widget !== undefined || item.from !== item.to) {
      if (item.from < item.to && item.deco.spec.class === undefined) {
        if (item.from < lastReplaceTo) continue;
        lastReplaceTo = item.to;
      }
    }
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}

export function livePreviewExtension(callbacks: LivePreviewCallbacks) {
  return [
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
          this.decorations = buildLiveDecorations(view, callbacks);
        }
        update(update: ViewUpdate) {
          if (update.docChanged || update.selectionSet || update.viewportChanged) {
            this.decorations = buildLiveDecorations(update.view, callbacks);
          }
        }
      },
      {
        decorations: (v) => v.decorations,
        eventHandlers: {
          mousedown(e, _view) {
            const target = e.target as HTMLElement | null;
            const el = target?.closest?.('[data-wikilink]') as HTMLElement | null;
            if (el && (e.metaKey || e.ctrlKey || e.detail === 1)) {
              const wikiTarget = el.getAttribute('data-wikilink');
              if (wikiTarget && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                callbacks.onOpenWikilink(wikiTarget);
                return true;
              }
            }
            return false;
          },
        },
      }
    ),
  ];
}
