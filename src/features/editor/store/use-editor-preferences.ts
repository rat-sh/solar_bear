import { create } from "zustand";

import type { SqlDialectId } from "../extensions/language-extension";

interface EditorPreferencesState {
  vimMode: boolean;
  vimStatusText: string;
  cursorPosition: { line: number; column: number };
  sqlDialect: SqlDialectId;
  commandPaletteOpen: boolean;
  terminalOpen: boolean;
  toggleVimMode: () => void;
  setVimMode: (enabled: boolean) => void;
  setVimStatusText: (mode: string) => void;
  setCursorPosition: (line: number, column: number) => void;
  setSqlDialect: (dialect: SqlDialectId) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setTerminalOpen: (open: boolean) => void;
}

export const useEditorPreferences = create<EditorPreferencesState>((set) => ({
  vimMode: true,
  vimStatusText: "NORMAL",
  cursorPosition: { line: 1, column: 1 },
  sqlDialect: "postgres",
  commandPaletteOpen: false,
  terminalOpen: false,
  toggleVimMode: () =>
    set((state) => ({
      vimMode: !state.vimMode,
      vimStatusText: !state.vimMode ? "NORMAL" : "STANDARD",
    })),
  setVimMode: (enabled) =>
    set({
      vimMode: enabled,
      vimStatusText: enabled ? "NORMAL" : "STANDARD",
    }),
  setVimStatusText: (mode) => set({ vimStatusText: mode }),
  setCursorPosition: (line, column) =>
    set({ cursorPosition: { line, column } }),
  setSqlDialect: (sqlDialect) => set({ sqlDialect }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setTerminalOpen: (terminalOpen) => set({ terminalOpen }),
}));
