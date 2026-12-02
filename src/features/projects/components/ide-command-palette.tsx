"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ClockIcon,
  Code2Icon,
  DatabaseIcon,
  FileCode2Icon,
  FilePlusIcon,
  KeyboardIcon,
  LayersIcon,
  PlayIcon,
  RadarIcon,
  TerminalSquareIcon,
  TextSearchIcon,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useEditor } from "@/features/editor/hooks/use-editor";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import { buildWorkspacePathIndex } from "@/features/intelligence/lib/fallback-graph";
import { useFiles } from "@/features/projects/hooks/use-files";
import { useCodeRunner } from "@/features/runner/hooks/use-code-runner";

import { Id } from "../../../../convex/_generated/dataModel";

export const IdeCommandPalette = ({
  projectId,
  onSelectWorkspaceTab,
  onSelectRightTab,
}: {
  projectId: Id<"projects">;
  onSelectWorkspaceTab: (tab: "editor" | "canvas" | "preview") => void;
  onSelectRightTab: (tab: "chat" | "impact") => void;
}) => {
  const files = useFiles(projectId);
  const { openFile, openTabs } = useEditor(projectId);
  const { runActiveFile, activeProfile } = useCodeRunner(projectId);

  const open = useEditorPreferences((s) => s.commandPaletteOpen);
  const mode = useEditorPreferences((s) => s.commandPaletteMode);
  const vimMode = useEditorPreferences((s) => s.vimMode);
  const terminalOpen = useEditorPreferences((s) => s.terminalOpen);
  const setOpen = useEditorPreferences((s) => s.setCommandPaletteOpen);
  const openPaletteWithMode = useEditorPreferences(
    (s) => s.openPaletteWithMode,
  );
  const toggleVimMode = useEditorPreferences((s) => s.toggleVimMode);
  const setSqlDialect = useEditorPreferences((s) => s.setSqlDialect);
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const [queryText, setQueryText] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.key === "F1" || (mod && e.shiftKey && key === "p")) {
        e.preventDefault();
        openPaletteWithMode("commands");
        return;
      }

      if (mod && !e.shiftKey && key === "p") {
        e.preventDefault();
        openPaletteWithMode("files");
        return;
      }

      if (mod && !e.shiftKey && key === "e") {
        e.preventDefault();
        openPaletteWithMode("recent");
        return;
      }

      if (mod && e.shiftKey && key === "f") {
        e.preventDefault();
        openPaletteWithMode("search");
        return;
      }

      if (mod && !e.shiftKey && key === "n") {
        e.preventDefault();
        onSelectWorkspaceTab("editor");
        window.dispatchEvent(new CustomEvent("solar-bear:new-file"));
        return;
      }

      if (mod && e.key === "`") {
        e.preventDefault();
        setTerminalOpen(!useEditorPreferences.getState().terminalOpen);
        return;
      }

      if (e.key === "F5") {
        e.preventDefault();
        void runActiveFile();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSelectWorkspaceTab, openPaletteWithMode, runActiveFile, setTerminalOpen]);

  const workspace = useMemo(() => {
    if (!files) {
      return {
        snapshots: [],
        idByPath: new Map<string, string>(),
        pathById: new Map<string, string>(),
      };
    }
    return buildWorkspacePathIndex(files);
  }, [files]);

  const fileList = useMemo(
    () =>
      workspace.snapshots.map((s) => ({
        path: s.path,
        id: workspace.idByPath.get(s.path),
      })),
    [workspace],
  );

  const recentBuffers = useMemo(
    () =>
      openTabs.map((id) => ({
        id,
        path: workspace.pathById.get(id) ?? id,
      })),
    [openTabs, workspace.pathById],
  );

  const wordMatches = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (mode !== "search" || !q) return [];
    const results: { id: string; path: string; line: number; preview: string }[] = [];
    for (const snap of workspace.snapshots) {
      const id = workspace.idByPath.get(snap.path);
      if (!id) continue;
      const lines = snap.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) {
          results.push({
            id,
            path: snap.path,
            line: i + 1,
            preview: lines[i].trim().slice(0, 80),
          });
          if (results.length >= 40) return results;
        }
      }
    }
    return results;
  }, [mode, queryText, workspace]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setQueryText("");
    setOpen(nextOpen);
  };

  const runAction = (fn: () => void) => {
    setQueryText("");
    setOpen(false);
    fn();
  };

  const placeholder =
    mode === "files"
      ? "Find file by path (Ctrl+P)..."
      : mode === "recent"
        ? "Switch open buffer (Ctrl+E)..."
        : mode === "search"
          ? "Find word across workspace files (Ctrl+Shift+F)..."
          : "Run an IDE command (Ctrl+Shift+P)...";

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Solar Bear Command Palette"
      description="VS Code keyboard navigation, file search, and runtime controls."
    >
      <CommandInput
        value={queryText}
        onValueChange={setQueryText}
        placeholder={placeholder}
      />
      <CommandList>
        <CommandEmpty>
          {mode === "search" && !queryText.trim()
            ? "Type any word or symbol to search all workspace files."
            : "No matching files or commands."}
        </CommandEmpty>

        {mode === "search" && wordMatches.length > 0 && (
          <CommandGroup heading={`Find Word Matches (${wordMatches.length})`}>
            {wordMatches.map((m, idx) => (
              <CommandItem
                key={`${m.path}:${m.line}:${idx}`}
                value={`${m.path} ${m.preview}`}
                onSelect={() =>
                  runAction(() => {
                    onSelectWorkspaceTab("editor");
                    openFile(m.id as Id<"files">, { pinned: true });
                  })
                }
              >
                <TextSearchIcon className="size-4 text-[#50b4c8] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-xs truncate">
                    {m.path}:{m.line}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground truncate">
                    {m.preview}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {(mode === "recent" || mode === "commands") && recentBuffers.length > 0 && (
          <CommandGroup heading="Open Buffers">
            {recentBuffers.map((buf) => (
              <CommandItem
                key={`buf-${buf.id}`}
                value={`buffer ${buf.path}`}
                onSelect={() =>
                  runAction(() => {
                    onSelectWorkspaceTab("editor");
                    openFile(buf.id, { pinned: true });
                  })
                }
              >
                <ClockIcon className="size-4 text-[#e0af68]" />
                <span className="truncate font-mono text-xs">{buf.path}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {(mode === "commands" || mode === "files") && (
          <CommandGroup heading="IDE Commands (VS Code Keys)">
            <CommandItem
              onSelect={() =>
                runAction(() => {
                  onSelectWorkspaceTab("editor");
                  window.dispatchEvent(new CustomEvent("solar-bear:new-file"));
                })
              }
            >
              <FilePlusIcon className="size-4 text-[#50b4c8]" />
              <span>New File</span>
              <CommandShortcut>Ctrl+N</CommandShortcut>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                runAction(() => {
                  void runActiveFile();
                })
              }
            >
              <PlayIcon className="size-4 text-emerald-400" />
              <span>
                Run Active File
                {activeProfile ? ` (${activeProfile.label})` : ""}
              </span>
              <CommandShortcut>F5</CommandShortcut>
            </CommandItem>

            <CommandItem
              onSelect={() => runAction(() => setTerminalOpen(!terminalOpen))}
            >
              <TerminalSquareIcon className="size-4" />
              <span>
                {terminalOpen ? "Hide Run Terminal" : "Show Run Terminal"}
              </span>
              <CommandShortcut>Ctrl+`</CommandShortcut>
            </CommandItem>

            <CommandItem
              onSelect={() => runAction(() => openPaletteWithMode("search"))}
            >
              <TextSearchIcon className="size-4 text-[#7aa2f7]" />
              <span>Find Word in Workspace</span>
              <CommandShortcut>Ctrl+Shift+F</CommandShortcut>
            </CommandItem>

            <CommandItem onSelect={() => runAction(toggleVimMode)}>
              <KeyboardIcon className="size-4 text-muted-foreground" />
              <span>
                {vimMode
                  ? "Switch back to VS Code Standard Keys"
                  : "Enable Optional Vim Keybindings"}
              </span>
            </CommandItem>

            <CommandItem
              onSelect={() => runAction(() => setSqlDialect("postgres"))}
            >
              <DatabaseIcon className="size-4 text-blue-400" />
              <span>SQL Engine: PostgreSQL 16</span>
            </CommandItem>

            <CommandItem
              onSelect={() => runAction(() => setSqlDialect("mysql"))}
            >
              <DatabaseIcon className="size-4 text-amber-400" />
              <span>SQL Engine: MySQL 8 / MariaDB 11</span>
            </CommandItem>

            <CommandItem
              onSelect={() => runAction(() => setSqlDialect("sqlite"))}
            >
              <DatabaseIcon className="size-4 text-emerald-400" />
              <span>SQL Engine: SQLite 3 (Local Python)</span>
            </CommandItem>
          </CommandGroup>
        )}

        {mode === "commands" && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Workspace Views">
              <CommandItem
                onSelect={() => runAction(() => onSelectWorkspaceTab("editor"))}
              >
                <Code2Icon className="size-4" />
                <span>Code Workspace</span>
              </CommandItem>
              <CommandItem
                onSelect={() => runAction(() => onSelectWorkspaceTab("canvas"))}
              >
                <LayersIcon className="size-4" />
                <span>Visual Canvas</span>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runAction(() => onSelectWorkspaceTab("preview"))
                }
              >
                <PlayIcon className="size-4" />
                <span>WebContainer Preview</span>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  runAction(() => {
                    onSelectWorkspaceTab("editor");
                    onSelectRightTab("impact");
                  })
                }
              >
                <RadarIcon className="size-4 text-amber-400" />
                <span>Blast Radius Panel</span>
              </CommandItem>
            </CommandGroup>
          </>
        )}

        {(mode === "files" || mode === "commands") && fileList.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Workspace Files">
              {fileList.map((file) => (
                <CommandItem
                  key={file.path}
                  value={file.path}
                  onSelect={() => {
                    if (file.id) {
                      runAction(() => {
                        onSelectWorkspaceTab("editor");
                        openFile(file.id as Id<"files">, { pinned: true });
                      });
                    }
                  }}
                >
                  <FileCode2Icon className="size-4 text-muted-foreground" />
                  <span className="truncate font-mono text-xs">{file.path}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
};
