"use client";

import { useEffect, useMemo, useRef } from "react";
import { indentWithTab } from "@codemirror/commands";
import { Compartment } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import { indentationMarkers } from "@replit/codemirror-indentation-markers";
import { getCM, Vim, vim } from "@replit/codemirror-vim";

import { customSetup } from "../extensions/custom-setup";
import { getLanguageExtension } from "../extensions/language-extension";
import { minimap } from "../extensions/minimap";
import { quickEdit } from "../extensions/quick-edit";
import { selectionTooltip } from "../extensions/selection-tooltip";
import { suggestion } from "../extensions/suggestion";
import { customTheme } from "../extensions/theme";
import { useEditorPreferences } from "../store/use-editor-preferences";

interface CodeEditorProps {
  fileName: string;
  initialValue?: string;
  onChange: (value: string) => void;
  onSave?: (value: string) => void;
  onRun?: () => void;
}

const vimWriteRegistry = new WeakMap<object, () => void>();
let vimExRegistered = false;

function ensureVimSaveExCommand() {
  if (vimExRegistered) return;
  vimExRegistered = true;
  Vim.defineEx("write", "w", (cm) => {
    const saveHandler = vimWriteRegistry.get(cm);
    saveHandler?.();
  });
}

export const CodeEditor = ({
  fileName,
  initialValue = "",
  onChange,
  onSave,
  onRun,
}: CodeEditorProps) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const vimCompartmentRef = useRef(new Compartment());
  const languageCompartmentRef = useRef(new Compartment());

  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const onRunRef = useRef(onRun);

  const vimMode = useEditorPreferences((s) => s.vimMode);
  const sqlDialect = useEditorPreferences((s) => s.sqlDialect);
  const setVimStatusText = useEditorPreferences((s) => s.setVimStatusText);
  const setCursorPosition = useEditorPreferences((s) => s.setCursorPosition);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  const languageExtension = useMemo(
    () => getLanguageExtension(fileName, sqlDialect),
    [fileName, sqlDialect],
  );

  useEffect(() => {
    if (!editorRef.current) return;
    ensureVimSaveExCommand();

    const vimComp = vimCompartmentRef.current;
    const langComp = languageCompartmentRef.current;

    const view = new EditorView({
      doc: initialValue,
      parent: editorRef.current,
      extensions: [
        vimComp.of(useEditorPreferences.getState().vimMode ? vim() : []),
        oneDark,
        customTheme,
        customSetup,
        langComp.of(
          getLanguageExtension(
            fileName,
            useEditorPreferences.getState().sqlDialect,
          ),
        ),
        suggestion(fileName),
        quickEdit(fileName),
        selectionTooltip(fileName),
        keymap.of([
          indentWithTab,
          {
            key: "Mod-s",
            run: (editorView) => {
              onSaveRef.current?.(editorView.state.doc.toString());
              return true;
            },
          },
          {
            key: "F5",
            run: () => {
              onRunRef.current?.();
              return true;
            },
          },
          {
            key: "Mod-Enter",
            run: () => {
              onRunRef.current?.();
              return true;
            },
          },
        ]),
        minimap(),
        indentationMarkers(),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            setCursorPosition(lineObj.number, head - lineObj.from + 1);
          }
        }),
      ],
    });

    viewRef.current = view;

    const cm = getCM(view);
    if (cm) {
      vimWriteRegistry.set(cm, () => {
        onSaveRef.current?.(view.state.doc.toString());
      });
      cm.on("vim-mode-change", (payload: unknown) => {
        const mode = (payload as { mode?: string } | null)?.mode;
        if (mode) {
          setVimStatusText(mode.toUpperCase());
        }
      });
    }

    return () => {
      if (cm) {
        vimWriteRegistry.delete(cm);
      }
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initialValue seeds editor per mounted file key; compartments handle vimMode/sqlDialect
  }, [fileName, setCursorPosition, setVimStatusText]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: vimCompartmentRef.current.reconfigure(vimMode ? vim() : []),
    });
    const cm = getCM(view);
    if (cm && vimMode) {
      vimWriteRegistry.set(cm, () => {
        onSaveRef.current?.(view.state.doc.toString());
      });
      cm.on("vim-mode-change", (payload: unknown) => {
        const mode = (payload as { mode?: string } | null)?.mode;
        if (mode) {
          setVimStatusText(mode.toUpperCase());
        }
      });
    }
  }, [setVimStatusText, vimMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: languageCompartmentRef.current.reconfigure(languageExtension),
    });
  }, [languageExtension]);

  return (
    <div ref={editorRef} className="size-full pl-2 bg-background select-text" />
  );
};
