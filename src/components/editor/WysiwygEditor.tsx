import { useEffect, useRef, useState } from 'react';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  CheckSquare,
  Code,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from 'lucide-react';
import {
  markdownBodyToTiptapHtml,
  splitFrontmatter,
  tiptapJsonToMarkdown,
} from '@/editor/markdownBridge';
import { useI18n } from '@/i18n';
import { api, resolveLocalAssetUrl } from '@/lib/tauri';

interface WysiwygEditorProps {
  grimoireId: string;
  grimoirePath: string;
  notePath: string;
  value: string;
  onChange: (nextValue: string) => void;
  compact?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmitShortcut?: () => void;
}

const NoteImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      relSrc: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-rel-src'),
        renderHTML: (attrs) => (attrs.relSrc ? { 'data-rel-src': attrs.relSrc } : {}),
      },
    };
  },
});

export function WysiwygEditor({
  grimoireId,
  grimoirePath,
  notePath,
  value,
  onChange,
  compact = false,
  placeholder,
  autoFocus = false,
  onSubmitShortcut,
}: WysiwygEditorProps) {
  const { t } = useI18n();
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const frontmatterRef = useRef<string | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const onChangeRef = useRef(onChange);
  const onSubmitShortcutRef = useRef(onSubmitShortcut);
  const grimoireIdRef = useRef(grimoireId);
  const grimoirePathRef = useRef(grimoirePath);
  const applyingExternalRef = useRef(false);

  onChangeRef.current = onChange;
  onSubmitShortcutRef.current = onSubmitShortcut;
  grimoireIdRef.current = grimoireId;
  grimoirePathRef.current = grimoirePath;

  const insertImageFile = async (
    file: File,
    insertFn: (src: string, relSrc: string, alt: string) => void
  ) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      try {
        const relPath = await api.savePastedImage(
          grimoireIdRef.current,
          file.name || 'capture.png',
          reader.result
        );
        const resolved = resolveLocalAssetUrl(grimoirePathRef.current, relPath);
        insertFn(resolved, relPath, file.name || 'image');
      } catch (err) {
        console.error('Failed to save image in WYSIWYG editor', err);
      }
    };
    reader.readAsDataURL(file);
  };

  const initialSplit = splitFrontmatter(value);
  frontmatterRef.current = initialSplit.frontmatter;
  const initialHtml = markdownBodyToTiptapHtml(initialSplit.body, (rel) =>
    resolveLocalAssetUrl(grimoirePath, rel)
  );

  const editor = useEditor(
    {
      immediatelyRender: true,
      shouldRerenderOnTransaction: true,
      autofocus: autoFocus ? 'end' : false,
      extensions: [
        StarterKit.configure({
          link: {
            openOnClick: false,
            autolink: true,
          },
        }),
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        NoteImage,
        Placeholder.configure({
          placeholder: placeholder ?? t.editor.placeholder,
        }),
      ],
      content: initialHtml,
      editorProps: {
        attributes: {
          class: compact ? 'nn-wysiwyg-content nn-wysiwyg-compact' : 'nn-wysiwyg-content',
        },
        handleKeyDown(_view, event) {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && onSubmitShortcutRef.current) {
            event.preventDefault();
            onSubmitShortcutRef.current();
            return true;
          }
          return false;
        },
        handlePaste(_view, event) {
          const files = event.clipboardData?.files;
          if (files && files.length > 0) {
            const img = Array.from(files).find((f) => f.type.startsWith('image/'));
            if (img) {
              event.preventDefault();
              void insertImageFile(img, (src, relSrc, alt) => {
                editor
                  ?.chain()
                  .focus()
                  .setImage({ src, alt, ...({ relSrc } as Record<string, string>) })
                  .run();
              });
              return true;
            }
          }
          return false;
        },
        handleDrop(_view, event) {
          const files = event.dataTransfer?.files;
          if (files && files.length > 0) {
            const img = Array.from(files).find((f) => f.type.startsWith('image/'));
            if (img) {
              event.preventDefault();
              void insertImageFile(img, (src, relSrc, alt) => {
                editor
                  ?.chain()
                  .focus()
                  .setImage({ src, alt, ...({ relSrc } as Record<string, string>) })
                  .run();
              });
              return true;
            }
          }
          return false;
        },
      },
      onUpdate({ editor: ed }) {
        if (applyingExternalRef.current) return;
        const md = tiptapJsonToMarkdown(ed.getJSON(), frontmatterRef.current);
        lastEmittedRef.current = md;
        onChangeRef.current(md);
      },
    },
    [grimoireId, notePath]
  );

  // Sync external updates (note switch, watcher reload, task toggle, git restore)
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedRef.current) return;

    const split = splitFrontmatter(value);
    frontmatterRef.current = split.frontmatter;
    const html = markdownBodyToTiptapHtml(split.body, (rel) =>
      resolveLocalAssetUrl(grimoirePath, rel)
    );

    applyingExternalRef.current = true;
    editor.commands.setContent(html, { emitUpdate: false });
    lastEmittedRef.current = value;
    applyingExternalRef.current = false;
  }, [editor, value, grimoirePath]);

  const toggleLinkBar = () => {
    if (!editor) return;
    const currentHref = editor.getAttributes('link').href as string | undefined;
    setLinkUrl(currentHref ?? '');
    setLinkBarOpen((v) => !v);
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    }
    setLinkBarOpen(false);
  };

  if (!editor) return null;

  const toolBtn = (
    active: boolean,
    title: string,
    onClick: () => void,
    icon: React.ReactNode,
    disabled = false
  ) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="p-1.5 rounded-lg transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-35"
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text-secondary)',
      }}
    >
      {icon}
    </button>
  );

  return (
    <div className={compact ? 'flex flex-col' : 'h-full flex flex-col overflow-hidden'}>
      {/* WYSIWYG formatting toolbar */}
      <div
        className={`shrink-0 px-4 py-2 border-b flex flex-wrap items-center gap-1 select-none ${
          compact ? 'justify-start rounded-t-2xl' : 'justify-center'
        }`}
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {!compact && (
          <>
            {toolBtn(
              editor.isActive('heading', { level: 1 }),
              t.editor.h1,
              () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
              <Heading1 className="w-4 h-4" />
            )}
            {toolBtn(
              editor.isActive('heading', { level: 2 }),
              t.editor.h2,
              () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
              <Heading2 className="w-4 h-4" />
            )}
            {toolBtn(
              editor.isActive('heading', { level: 3 }),
              t.editor.h3,
              () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
              <Heading3 className="w-4 h-4" />
            )}
            <span
              className="w-px h-4 mx-1"
              style={{ backgroundColor: 'var(--border-subtle)' }}
              aria-hidden="true"
            />
          </>
        )}

        {toolBtn(
          editor.isActive('bold'),
          t.editor.bold,
          () => editor.chain().focus().toggleBold().run(),
          <Bold className="w-4 h-4" />
        )}
        {toolBtn(
          editor.isActive('italic'),
          t.editor.italic,
          () => editor.chain().focus().toggleItalic().run(),
          <Italic className="w-4 h-4" />
        )}
        {toolBtn(
          editor.isActive('strike'),
          t.editor.strike,
          () => editor.chain().focus().toggleStrike().run(),
          <Strikethrough className="w-4 h-4" />
        )}
        {toolBtn(
          editor.isActive('code'),
          t.editor.code,
          () => editor.chain().focus().toggleCode().run(),
          <Code className="w-4 h-4" />
        )}

        <span
          className="w-px h-4 mx-1"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        {toolBtn(
          editor.isActive('bulletList'),
          t.editor.bulletList,
          () => editor.chain().focus().toggleBulletList().run(),
          <List className="w-4 h-4" />
        )}
        {toolBtn(
          editor.isActive('orderedList'),
          t.editor.orderedList,
          () => editor.chain().focus().toggleOrderedList().run(),
          <ListOrdered className="w-4 h-4" />
        )}
        {toolBtn(
          editor.isActive('taskList'),
          t.editor.taskList,
          () => editor.chain().focus().toggleTaskList().run(),
          <CheckSquare className="w-4 h-4" />
        )}

        <span
          className="w-px h-4 mx-1"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        {toolBtn(
          editor.isActive('blockquote'),
          t.editor.blockquote,
          () => editor.chain().focus().toggleBlockquote().run(),
          <Quote className="w-4 h-4" />
        )}
        {!compact && (
          <>
            {toolBtn(
              editor.isActive('codeBlock'),
              t.editor.codeBlock,
              () => editor.chain().focus().toggleCodeBlock().run(),
              <FileCode2 className="w-4 h-4" />
            )}
            {toolBtn(
              false,
              t.editor.hr,
              () => editor.chain().focus().setHorizontalRule().run(),
              <Minus className="w-4 h-4" />
            )}

            <span
              className="w-px h-4 mx-1"
              style={{ backgroundColor: 'var(--border-subtle)' }}
              aria-hidden="true"
            />

            {toolBtn(
              editor.isActive('link') || linkBarOpen,
              t.editor.link,
              toggleLinkBar,
              <LinkIcon className="w-4 h-4" />
            )}
            {toolBtn(
              false,
              t.editor.image,
              () => fileInputRef.current?.click(),
              <ImagePlus className="w-4 h-4" />
            )}
          </>
        )}

        <span
          className="w-px h-4 mx-1"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        {toolBtn(
          false,
          t.editor.undo,
          () => editor.chain().focus().undo().run(),
          <Undo2 className="w-4 h-4" />,
          !editor.can().undo()
        )}
        {toolBtn(
          false,
          t.editor.redo,
          () => editor.chain().focus().redo().run(),
          <Redo2 className="w-4 h-4" />,
          !editor.can().redo()
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              void insertImageFile(file, (src, relSrc, alt) => {
                editor
                  .chain()
                  .focus()
                  .setImage({ src, alt, ...({ relSrc } as Record<string, string>) })
                  .run();
              });
            }
          }}
        />
      </div>

      {/* Inline link editor bar */}
      {linkBarOpen && (
        <div
          className="shrink-0 px-4 py-2 border-b flex items-center justify-center gap-2"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <input
            autoFocus
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                setLinkBarOpen(false);
              }
            }}
            placeholder={t.editor.linkPlaceholder}
            className="w-72 px-3 py-1.5 rounded-lg border text-xs bg-[var(--bg-surface)] text-[var(--text-primary)] outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="button"
            onClick={applyLink}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-strong)' }}
          >
            {t.editor.linkApply}
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setLinkBarOpen(false);
              }}
              className="px-3 py-1.5 rounded-lg text-xs border hover:bg-[var(--bg-surface)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {t.editor.linkRemove}
            </button>
          )}
        </div>
      )}

      {/* Rich text surface */}
      <div
        className={
          compact
            ? 'px-5 py-4 nn-wysiwyg'
            : 'flex-1 overflow-y-auto scroller px-6 py-8 nn-wysiwyg'
        }
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
