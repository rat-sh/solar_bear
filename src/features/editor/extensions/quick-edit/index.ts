import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { EditorView, keymap, showTooltip, Tooltip } from "@codemirror/view";

import { useAiSettingsStore } from "@/features/ai/store/use-ai-settings-store";

import { fetchQuickEdit } from "./fetcher";

export interface QuickEditTriggerPayload {
  open: boolean;
  presetInstruction?: string;
}

export const showQuickEditEffect = StateEffect.define<QuickEditTriggerPayload>();

interface QuickEditInternalState {
  open: boolean;
  presetInstruction: string;
}

export const quickEditState = StateField.define<QuickEditInternalState>({
  create() {
    return { open: false, presetInstruction: "" };
  },
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(showQuickEditEffect)) {
        return {
          open: effect.value.open,
          presetInstruction: effect.value.presetInstruction ?? "",
        };
      }
    }
    if (transaction.selection && transaction.state.selection.main.empty) {
      return { open: false, presetInstruction: "" };
    }
    return value;
  },
});

const createQuickEditTooltip = (
  state: EditorState,
  fileName: string,
): readonly Tooltip[] => {
  const selection = state.selection.main;
  if (selection.empty) return [];

  const { open, presetInstruction } = state.field(quickEditState);
  if (!open) return [];

  return [
    {
      pos: selection.to,
      above: false,
      strictSide: false,
      create(view: EditorView) {
        let abortController: AbortController | null = null;

        const dom = document.createElement("div");
        dom.className =
          "bg-popover text-popover-foreground z-50 rounded-md border border-input p-2 shadow-lg flex flex-col gap-2 text-sm min-w-80";

        const form = document.createElement("form");
        form.className = "flex flex-col gap-2";

        const input = document.createElement("input");
        input.type = "text";
        input.value = presetInstruction;
        input.placeholder = "Describe how to edit the selection...";
        input.className =
          "bg-background/60 border border-input rounded px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-ring w-full";

        const buttonRow = document.createElement("div");
        buttonRow.className = "flex items-center justify-end gap-1.5";

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = "Cancel";
        cancelButton.className =
          "px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded";

        const close = () => {
          if (abortController) {
            abortController.abort();
            abortController = null;
          }
          view.dispatch({
            effects: showQuickEditEffect.of({ open: false }),
          });
        };

        cancelButton.onclick = close;

        input.onkeydown = (e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        };

        const submitButton = document.createElement("button");
        submitButton.type = "submit";
        submitButton.textContent = "Apply Edit";
        submitButton.className =
          "px-2.5 py-1 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 rounded disabled:opacity-50";

        form.onsubmit = async (e) => {
          e.preventDefault();

          const instruction = input.value.trim();
          if (!instruction) return;

          const currentSelection = view.state.selection.main;
          const selectedCode = view.state.doc.sliceString(
            currentSelection.from,
            currentSelection.to,
          );
          const fullCode = view.state.doc.toString();

          submitButton.disabled = true;
          submitButton.textContent = "Applying...";

          abortController = new AbortController();
          const editedCode = await fetchQuickEdit(
            {
              fileName,
              selectedCode,
              fullCode,
              instruction,
              modelId: useAiSettingsStore.getState().modelId,
            },
            abortController.signal,
          );

          if (editedCode && view.dom.isConnected) {
            view.dispatch({
              changes: {
                from: currentSelection.from,
                to: currentSelection.to,
                insert: editedCode,
              },
              selection: {
                anchor: currentSelection.from + editedCode.length,
              },
              effects: showQuickEditEffect.of({ open: false }),
            });
          } else {
            submitButton.disabled = false;
            submitButton.textContent = "Apply Edit";
          }

          abortController = null;
        };

        buttonRow.appendChild(cancelButton);
        buttonRow.appendChild(submitButton);
        form.appendChild(input);
        form.appendChild(buttonRow);
        dom.appendChild(form);

        window.setTimeout(() => input.focus(), 0);

        return {
          dom,
          destroy() {
            abortController?.abort();
          },
        };
      },
    },
  ];
};

const createQuickEditTooltipField = (fileName: string) =>
  StateField.define<readonly Tooltip[]>({
    create(state) {
      return createQuickEditTooltip(state, fileName);
    },
    update(tooltips, transaction) {
      if (transaction.docChanged || transaction.selection) {
        return createQuickEditTooltip(transaction.state, fileName);
      }
      for (const effect of transaction.effects) {
        if (effect.is(showQuickEditEffect)) {
          return createQuickEditTooltip(transaction.state, fileName);
        }
      }
      return tooltips;
    },
    provide: (field) => showTooltip.computeN([field], (state) => state.field(field)),
  });

const quickEditKeymap = keymap.of([
  {
    key: "Mod-k",
    run: (view) => {
      if (view.state.selection.main.empty) return false;

      view.dispatch({
        effects: showQuickEditEffect.of({ open: true }),
      });
      return true;
    },
  },
]);

export const quickEdit = (fileName: string) => [
  quickEditState,
  createQuickEditTooltipField(fileName),
  quickEditKeymap,
];
