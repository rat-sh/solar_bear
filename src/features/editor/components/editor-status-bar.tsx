"use client";

import { CommandIcon, TerminalSquareIcon } from "lucide-react";

import type { SqlDialectId } from "@/features/editor/extensions/language-extension";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import {
  detectRunnerLanguage,
  isSqlFileName,
  RUNNER_PROFILES,
} from "@/features/runner/lib/runtime-profiles";
import { cn } from "@/lib/utils";

export const EditorStatusBar = ({
  fileName,
}: {
  fileName?: string;
}) => {
  const vimMode = useEditorPreferences((s) => s.vimMode);
  const vimStatusText = useEditorPreferences((s) => s.vimStatusText);
  const cursorPosition = useEditorPreferences((s) => s.cursorPosition);
  const sqlDialect = useEditorPreferences((s) => s.sqlDialect);
  const terminalOpen = useEditorPreferences((s) => s.terminalOpen);
  const toggleVimMode = useEditorPreferences((s) => s.toggleVimMode);
  const setSqlDialect = useEditorPreferences((s) => s.setSqlDialect);
  const setCommandPaletteOpen = useEditorPreferences(
    (s) => s.setCommandPaletteOpen,
  );
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const langId = fileName ? detectRunnerLanguage(fileName, sqlDialect) : null;
  const profileLabel = langId
    ? RUNNER_PROFILES[langId].shortLabel
    : fileName?.split(".").pop()?.toUpperCase() || "TEXT";
  const showSqlPicker = Boolean(fileName && isSqlFileName(fileName));

  return (
    <footer className="h-6 px-2 bg-sidebar border-t flex items-center justify-between text-[11px] text-muted-foreground shrink-0 select-none">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleVimMode}
          title="Toggle AstroNvim Vim Modal Editing"
          className={cn(
            "px-1.5 h-4 rounded font-mono font-semibold text-[10px] tracking-wide cursor-pointer transition-colors",
            vimMode
              ? vimStatusText === "INSERT"
                ? "bg-emerald-500/20 text-emerald-300"
                : vimStatusText === "VISUAL"
                  ? "bg-purple-500/20 text-purple-300"
                  : "bg-sky-500/20 text-sky-300"
              : "bg-muted text-muted-foreground",
          )}
        >
          {vimMode ? `VIM:${vimStatusText}` : "STD"}
        </button>

        <span className="font-mono">
          Ln {cursorPosition.line}, Col {cursorPosition.column}
        </span>

        <span className="hidden sm:inline text-border">|</span>

        <span className="hidden sm:inline font-mono">{profileLabel}</span>

        {showSqlPicker && (
          <select
            aria-label="SQL dialect"
            value={sqlDialect}
            onChange={(e) => setSqlDialect(e.target.value as SqlDialectId)}
            className="h-4.5 px-1 rounded border bg-background text-[10px] text-foreground outline-none cursor-pointer"
          >
            <option value="postgres">PostgreSQL 16</option>
            <option value="mysql">MySQL / MariaDB</option>
            <option value="sqlite">SQLite 3</option>
          </select>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex items-center gap-1 px-1.5 h-4 rounded hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
          title="Open Command Palette (Ctrl+Shift+P / F1)"
        >
          <CommandIcon className="size-3" />
          <span className="hidden md:inline">Palette</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalOpen(!terminalOpen)}
          className={cn(
            "flex items-center gap-1 px-1.5 h-4 rounded hover:bg-accent hover:text-foreground cursor-pointer transition-colors",
            terminalOpen && "text-foreground bg-accent/60",
          )}
          title="Toggle Run Terminal (Ctrl+`)"
        >
          <TerminalSquareIcon className="size-3" />
          <span className="hidden md:inline">Console</span>
        </button>
      </div>
    </footer>
  );
};
