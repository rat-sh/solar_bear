import { create } from "zustand";

import type { SqlDialectId } from "../extensions/language-extension";

export type CommandPaletteMode = "commands" | "files" | "recent" | "search";

interface EditorPreferencesState {
  vimMode: boolean;
  vimStatusText: string;
  cursorPosition: { line: number; column: number };
  sqlDialect: SqlDialectId;
  commandPaletteOpen: boolean;
  commandPaletteMode: CommandPaletteMode;
  terminalOpen: boolean;
  toggleVimMode: () => void;
  setVimMode: (enabled: boolean) => void;
  setVimStatusText: (mode: string) => void;
  setCursorPosition: (line: number, column: number) => void;
  setSqlDialect: (dialect: SqlDialectId) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  openPaletteWithMode: (mode: CommandPaletteMode) => void;
  setTerminalOpen: (open: boolean) => void;
}

export const useEditorPreferences = create<EditorPreferencesState>((set) => ({
  // Default to VS Code standard keybindings while preserving AstroNvim UI/UX
  vimMode: false,
  vimStatusText: "VSCODE",
  cursorPosition: { line: 1, column: 1 },
  sqlDialect: "postgres",
  commandPaletteOpen: false,
  commandPaletteMode: "commands",
  terminalOpen: false,
  toggleVimMode: () =>
    set((state) => ({
      vimMode: !state.vimMode,
      vimStatusText: !state.vimMode ? "NORMAL" : "VSCODE",
    })),
  setVimMode: (enabled) =>
    set({
      vimMode: enabled,
      vimStatusText: enabled ? "NORMAL" : "VSCODE",
    }),
  setVimStatusText: (mode) => set({ vimStatusText: mode }),
  setCursorPosition: (line, column) =>
    set({ cursorPosition: { line, column } }),
  setSqlDialect: (sqlDialect) => set({ sqlDialect }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  openPaletteWithMode: (commandPaletteMode) =>
    set({ commandPaletteOpen: true, commandPaletteMode }),
  setTerminalOpen: (terminalOpen) => set({ terminalOpen }),
}));
