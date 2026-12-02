import { StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from "@codemirror/view";

import { useAiSettingsStore } from "@/features/ai/store/use-ai-settings-store";

import { fetchSuggestion } from "./fetcher";

const setSuggestionEffect = StateEffect.define<string | null>();

const suggestionState = StateField.define<string | null>({
  create() {
    return null;
  },
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setSuggestionEffect)) {
        return effect.value;
      }
    }
    if (transaction.docChanged || transaction.selection) {
      return null;
    }
    return value;
  },
});

class SuggestionWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }

  toDOM() {
    const span = document.createElement("span");
    span.textContent = this.text;
    span.style.opacity = "0.42";
    span.style.pointerEvents = "none";
    return span;
  }
}

const DEBOUNCE_DELAY_MS = 450;

const generatePayload = (view: EditorView, fileName: string) => {
  const code = view.state.doc.toString();
  if (!code.trim()) return null;

  const selection = view.state.selection.main;
  if (!selection.empty) return null;

  const cursorPosition = selection.head;
  const currentLine = view.state.doc.lineAt(cursorPosition);
  const cursorInLine = cursorPosition - currentLine.from;

  const previousLines: string[] = [];
  const prevCount = Math.min(5, currentLine.number - 1);
  for (let i = prevCount; i >= 1; i--) {
    previousLines.push(view.state.doc.line(currentLine.number - i).text);
  }

  const nextLines: string[] = [];
  const totalLines = view.state.doc.lines;
  const nextCount = Math.min(5, totalLines - currentLine.number);
  for (let i = 1; i <= nextCount; i++) {
    nextLines.push(view.state.doc.line(currentLine.number + i).text);
  }

  return {
    fileName,
    code,
    currentLine: currentLine.text,
    previousLines: previousLines.join("\n"),
    textBeforeCursor: currentLine.text.slice(0, cursorInLine),
    textAfterCursor: currentLine.text.slice(cursorInLine),
    nextLines: nextLines.join("\n"),
    lineNumber: currentLine.number,
    modelId: useAiSettingsStore.getState().modelId,
  };
};

const createSuggestionDebouncePlugin = (fileName: string) =>
  ViewPlugin.fromClass(
    class {
      private debounceTimer: number | null = null;
      private abortController: AbortController | null = null;

      update(update: ViewUpdate) {
        if (update.docChanged) {
          this.triggerSuggestion(update.view);
        }
      }

      triggerSuggestion(view: EditorView) {
        if (this.debounceTimer !== null) {
          window.clearTimeout(this.debounceTimer);
        }
        if (this.abortController !== null) {
          this.abortController.abort();
        }

        this.debounceTimer = window.setTimeout(async () => {
          const payload = generatePayload(view, fileName);
          if (!payload) {
            view.dispatch({ effects: setSuggestionEffect.of(null) });
            return;
          }

          const controller = new AbortController();
          this.abortController = controller;
          const result = await fetchSuggestion(payload, controller.signal);

          if (!controller.signal.aborted && view.dom.isConnected) {
            view.dispatch({
              effects: setSuggestionEffect.of(result),
            });
          }
        }, DEBOUNCE_DELAY_MS);
      }

      destroy() {
        if (this.debounceTimer !== null) {
          window.clearTimeout(this.debounceTimer);
        }
        if (this.abortController !== null) {
          this.abortController.abort();
        }
      }
    },
  );

const renderPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }

    update(update: ViewUpdate) {
      const suggestionChanged = update.transactions.some((tr) =>
        tr.effects.some((effect) => effect.is(setSuggestionEffect)),
      );

      if (update.docChanged || update.selectionSet || suggestionChanged) {
        this.decorations = this.build(update.view);
      }
    }

    build(view: EditorView) {
      const text = view.state.field(suggestionState);
      if (!text) {
        return Decoration.none;
      }

      const cursor = view.state.selection.main.head;
      return Decoration.set([
        Decoration.widget({
          widget: new SuggestionWidget(text),
          side: 1,
        }).range(cursor),
      ]);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const suggestionKeymap = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      const text = view.state.field(suggestionState);
      if (!text) return false;

      const cursor = view.state.selection.main.head;
      view.dispatch({
        changes: { from: cursor, insert: text },
        selection: { anchor: cursor + text.length },
        effects: setSuggestionEffect.of(null),
      });
      return true;
    },
  },
  {
    key: "Escape",
    run: (view) => {
      const text = view.state.field(suggestionState);
      if (!text) return false;

      view.dispatch({ effects: setSuggestionEffect.of(null) });
      return true;
    },
  },
]);

export const suggestion = (fileName: string) => [
  suggestionState,
  createSuggestionDebouncePlugin(fileName),
  renderPlugin,
  suggestionKeymap,
];
