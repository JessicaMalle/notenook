import { useEffect, useRef } from 'react';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { livePreviewExtension } from '@/editor/livePreview';
import { createMarkdownAutocomplete } from '@/editor/wikilinkComplete';
import { api, resolveLocalAssetUrl } from '@/lib/tauri';
import type { NoteIndexItem } from '@/types';

interface MarkdownEditorProps {
  grimoireId: string;
  grimoirePath: string;
  notePath: string;
  value: string;
  viewMode: 'live' | 'source';
  notesIndex: NoteIndexItem[];
  allTags: string[];
  onChange: (nextValue: string) => void;
  onOpenWikilink: (target: string) => void;
}

export function MarkdownEditor({
  grimoireId,
  grimoirePath,
  notePath,
  value,
  viewMode,
  notesIndex,
  allTags,
  onChange,
  onOpenWikilink,
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const modeCompartmentRef = useRef(new Compartment());

  const notesRef = useRef(notesIndex);
  const tagsRef = useRef(allTags);
  const onChangeRef = useRef(onChange);
  const onOpenWikilinkRef = useRef(onOpenWikilink);
  const grimoirePathRef = useRef(grimoirePath);
  const grimoireIdRef = useRef(grimoireId);
  const applyingExternalRef = useRef(false);

  notesRef.current = notesIndex;
  tagsRef.current = allTags;
  onChangeRef.current = onChange;
  onOpenWikilinkRef.current = onOpenWikilink;
  grimoirePathRef.current = grimoirePath;
  grimoireIdRef.current = grimoireId;

  const buildModeExtension = (mode: 'live' | 'source'): Extension => {
    if (mode === 'source') {
      return [];
    }
    return livePreviewExtension({
      resolveAssetSrc: (rel) => resolveLocalAssetUrl(grimoirePathRef.current, rel),
      onOpenWikilink: (target) => onOpenWikilinkRef.current(target),
    });
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const uploadAndInsertImage = async (view: EditorView, file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result !== 'string') return;
        try {
          const relPath = await api.savePastedImage(
            grimoireIdRef.current,
            file.name || 'capture.png',
            reader.result
          );
          const pos = view.state.selection.main.head;
          const insert = `![${file.name || 'image'}](${relPath})\n`;
          view.dispatch({
            changes: { from: pos, to: pos, insert },
            selection: { anchor: pos + insert.length },
          });
        } catch (err) {
          console.error('Failed to save pasted image', err);
        }
      };
      reader.readAsDataURL(file);
    };

    const state = EditorState.create({
      doc: value,
      extensions: [
        history(),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        createMarkdownAutocomplete(
          () => notesRef.current,
          () => tagsRef.current
        ),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        modeCompartmentRef.current.of(buildModeExtension(viewMode)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !applyingExternalRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.domEventHandlers({
          paste(e, view) {
            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
              const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
              if (imageFile) {
                e.preventDefault();
                void uploadAndInsertImage(view, imageFile);
                return true;
              }
            }
            return false;
          },
          drop(e, view) {
            const files = e.dataTransfer?.files;
            if (files && files.length > 0) {
              const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
              if (imageFile) {
                e.preventDefault();
                void uploadAndInsertImage(view, imageFile);
                return true;
              }
            }
            return false;
          },
        }),
        EditorView.theme({
          '&': { fontSize: '15.5px' },
          '.cm-content': {
            padding: '24px 0 120px 0',
            maxWidth: '760px',
            margin: '0 auto',
          },
          '.cm-line': {
            padding: '1px 16px',
          },
          '.cm-cursor': {
            borderLeftColor: 'var(--accent)',
          },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: 'var(--accent-soft) !important',
          },
        }),
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor cleanly when switching notes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notePath, grimoireId]);

  // Sync external updates (e.g. file watcher reload or restored version)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      applyingExternalRef.current = true;
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
      applyingExternalRef.current = false;
    }
  }, [value]);

  // Reconfigure Live Preview vs Source without losing document/cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: modeCompartmentRef.current.reconfigure(buildModeExtension(viewMode)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  return <div ref={hostRef} className="h-full overflow-y-auto scroller px-4" />;
}
