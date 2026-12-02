"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2Icon,
  CommandIcon,
  CpuIcon,
  TerminalSquareIcon,
  XCircleIcon,
} from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { SqlDialectId } from "@/features/editor/extensions/language-extension";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import {
  detectRunnerLanguage,
  type DetectedToolchainEntry,
  isSqlFileName,
  RUNNER_PROFILES,
} from "@/features/runner/lib/runtime-profiles";
import { cn } from "@/lib/utils";

interface ToolchainStatusPayload {
  dockerEngineConfigured: boolean;
  dockerEngineUrl: string | null;
  toolchains: DetectedToolchainEntry[];
}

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
  const openPaletteWithMode = useEditorPreferences(
    (s) => s.openPaletteWithMode,
  );
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const [toolchainInfo, setToolchainInfo] =
    useState<ToolchainStatusPayload | null>(null);
  const [pathsOpen, setPathsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadToolchains = async () => {
      try {
        const res = await fetch("/api/runner");
        if (!res.ok) return;
        const data = (await res.json()) as ToolchainStatusPayload;
        if (!cancelled) {
          setToolchainInfo(data);
        }
      } catch {
        // Silent when unauthenticated
      }
    };
    void loadToolchains();
    return () => {
      cancelled = true;
    };
  }, []);

  const langId = fileName ? detectRunnerLanguage(fileName, sqlDialect) : null;
  const profileLabel = langId
    ? RUNNER_PROFILES[langId].shortLabel
    : fileName?.split(".").pop()?.toUpperCase() || "TEXT";
  const showSqlPicker = Boolean(fileName && isSqlFileName(fileName));

  const readyCount =
    toolchainInfo?.toolchains.filter((t) => t.available).length ?? 0;

  return (
    <footer className="h-6 bg-[#111317] border-t flex items-center justify-between text-[11px] text-muted-foreground shrink-0 select-none">
      {/* AstroNvim Heirline-style Left Segment */}
      <div className="flex items-center h-full">
        <button
          type="button"
          onClick={toggleVimMode}
          title="Default: VS Code keys (click to toggle optional Vim bindings)"
          className={cn(
            "h-full px-2.5 font-mono font-semibold text-[10px] tracking-wider cursor-pointer transition-colors flex items-center gap-1.5",
            vimMode
              ? "bg-[#bb9af7] text-[#111317]"
              : "bg-[#50b4c8] text-[#111317]",
          )}
        >
          <span>SOLAR BEAR</span>
          <span className="opacity-75">·</span>
          <span>{vimMode ? `VIM:${vimStatusText}` : "VSCODE"}</span>
        </button>

        <div className="flex items-center gap-2.5 px-2.5">
          <span className="font-mono text-foreground/80">
            Ln {cursorPosition.line}, Col {cursorPosition.column}
          </span>

          <span className="hidden sm:inline text-border">|</span>

          <span className="hidden sm:inline font-mono text-[#7aa2f7]">
            {profileLabel}
          </span>

          {showSqlPicker && (
            <select
              aria-label="SQL dialect"
              value={sqlDialect}
              onChange={(e) => setSqlDialect(e.target.value as SqlDialectId)}
              className="h-4.5 px-1 rounded border bg-background text-[10px] text-foreground outline-none cursor-pointer"
            >
              <option value="postgres">PostgreSQL 16</option>
              <option value="mysql">MySQL / MariaDB</option>
              <option value="sqlite">SQLite 3 (Local)</option>
            </select>
          )}
        </div>
      </div>

      {/* AstroNvim Heirline-style Right Segment */}
      <div className="flex items-center gap-1.5 pr-2">
        <Popover open={pathsOpen} onOpenChange={setPathsOpen}>
          <PopoverTrigger
            render={
              <button
                type="button"
                title="View detected JDK, Python, GCC, Node & SQL paths"
                className="flex items-center gap-1 px-1.5 h-4 rounded hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
              />
            }
          >
            <CpuIcon className="size-3 text-[#9ece6a]" />
            <span className="hidden md:inline font-mono">
              Toolchains{toolchainInfo ? ` (${readyCount})` : ""}
            </span>
          </PopoverTrigger>

          <PopoverContent className="w-96 p-3" align="end">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold">
                  Resolved Runtime Paths
                </h4>
                <span className="text-[10px] font-mono text-muted-foreground">
                  {toolchainInfo?.dockerEngineConfigured
                    ? "Docker + Host"
                    : "Host Toolchain Mode"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Detected local binaries used automatically when pressing Run (F5).
              </p>
              <div className="space-y-1 max-h-64 overflow-auto">
                {toolchainInfo?.toolchains.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-start justify-between gap-2 rounded border bg-background/60 px-2 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium flex items-center gap-1.5">
                        {tool.available ? (
                          <CheckCircle2Icon className="size-3 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircleIcon className="size-3 text-muted-foreground shrink-0" />
                        )}
                        <span>{tool.label}</span>
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground break-all pl-4.5">
                        {tool.path ?? "Not found on PATH"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <button
          type="button"
          onClick={() => openPaletteWithMode("commands")}
          className="flex items-center gap-1 px-1.5 h-4 rounded hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
          title="Command Palette (Ctrl+Shift+P)"
        >
          <CommandIcon className="size-3 text-[#50b4c8]" />
          <span className="hidden md:inline">Ctrl+Shift+P</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalOpen(!terminalOpen)}
          className={cn(
            "flex items-center gap-1 px-1.5 h-4 rounded hover:bg-accent hover:text-foreground cursor-pointer transition-colors",
            terminalOpen && "text-foreground bg-accent/70",
          )}
          title="Toggle Run Terminal (Ctrl+`)"
        >
          <TerminalSquareIcon className="size-3 text-[#e0af68]" />
          <span className="hidden md:inline">Console</span>
        </button>
      </div>
    </footer>
  );
};
