import { EditorState, StateField } from "@codemirror/state";
import { EditorView, showTooltip, Tooltip } from "@codemirror/view";
import { toast } from "sonner";

import { useAiSettingsStore } from "@/features/ai/store/use-ai-settings-store";

import { quickEditState, showQuickEditEffect } from "./quick-edit";

const createActionButton = (label: string, onClick: () => void) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.className =
    "font-sans text-xs px-2 py-1 hover:bg-accent hover:text-accent-foreground rounded-sm transition-colors";
  button.onclick = onClick;
  return button;
};

const createTooltipForSelection = (
  state: EditorState,
  fileName: string,
): readonly Tooltip[] => {
  const selection = state.selection.main;
  if (selection.empty) return [];

  if (state.field(quickEditState).open) {
    return [];
  }

  return [
    {
      pos: selection.to,
      above: false,
      strictSide: false,
      create(view: EditorView) {
        const dom = document.createElement("div");
        dom.className =
          "bg-popover text-popover-foreground z-50 rounded-md border border-input p-1 shadow-md flex items-center gap-1";

        const captureSelection = () => {
          const current = view.state.selection.main;
          const code = view.state.doc.sliceString(current.from, current.to);
          const startLine = view.state.doc.lineAt(current.from).number;
          const endLine = view.state.doc.lineAt(current.to).number;
          return { fileName, code, startLine, endLine };
        };

        const addToChatButton = createActionButton("Add to Chat", () => {
          useAiSettingsStore.getState().attachSnippet(captureSelection());
          toast.success("Selection attached to Agent Chat");
        });

        const explainButton = createActionButton("Explain", () => {
          const snippet = captureSelection();
          useAiSettingsStore.getState().attachSnippet(snippet);
          window.dispatchEvent(
            new CustomEvent("solar-bear:chat-preset", {
              detail: {
                prompt: `Explain lines ${snippet.startLine}-${snippet.endLine} in ${fileName}`,
              },
            }),
          );
          toast.info("Sent selection to Agent Chat");
        });

        const refactorButton = createActionButton("Refactor", () => {
          view.dispatch({
            effects: showQuickEditEffect.of({
              open: true,
              presetInstruction:
                "Refactor for clarity, type safety, and concise structure",
            }),
          });
        });

        const fixButton = createActionButton("Fix", () => {
          view.dispatch({
            effects: showQuickEditEffect.of({
              open: true,
              presetInstruction: "Fix any bugs, edge cases, or type issues",
            }),
          });
        });

        const quickEditButton = document.createElement("button");
        quickEditButton.type = "button";
        quickEditButton.className =
          "font-sans text-xs px-2 py-1 hover:bg-accent hover:text-accent-foreground rounded-sm flex items-center gap-1";
        quickEditButton.innerHTML = `<span>Quick Edit</span><span class="opacity-60">⌘K</span>`;
        quickEditButton.onclick = () => {
          view.dispatch({
            effects: showQuickEditEffect.of({ open: true }),
          });
        };

        dom.appendChild(addToChatButton);
        dom.appendChild(explainButton);
        dom.appendChild(refactorButton);
        dom.appendChild(fixButton);
        dom.appendChild(quickEditButton);

        return { dom };
      },
    },
  ];
};

const createSelectionTooltipField = (fileName: string) =>
  StateField.define<readonly Tooltip[]>({
    create(state) {
      return createTooltipForSelection(state, fileName);
    },
    update(tooltips, transaction) {
      if (transaction.docChanged || transaction.selection) {
        return createTooltipForSelection(transaction.state, fileName);
      }
      for (const effect of transaction.effects) {
        if (effect.is(showQuickEditEffect)) {
          return createTooltipForSelection(transaction.state, fileName);
        }
      }
      return tooltips;
    },
    provide: (field) => showTooltip.computeN([field], (state) => state.field(field)),
  });

export const selectionTooltip = (fileName: string) => [
  createSelectionTooltipField(fileName),
];
