"use client";

import { useEffect, useMemo } from "react";
import {
  Code2Icon,
  DatabaseIcon,
  FileCode2Icon,
  KeyboardIcon,
  LayersIcon,
  PlayIcon,
  RadarIcon,
  TerminalSquareIcon,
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
  const { openFile } = useEditor(projectId);
  const { runActiveFile, activeProfile } = useCodeRunner(projectId);

  const open = useEditorPreferences((s) => s.commandPaletteOpen);
  const vimMode = useEditorPreferences((s) => s.vimMode);
  const terminalOpen = useEditorPreferences((s) => s.terminalOpen);
  const setOpen = useEditorPreferences((s) => s.setCommandPaletteOpen);
  const toggleVimMode = useEditorPreferences((s) => s.toggleVimMode);
  const setSqlDialect = useEditorPreferences((s) => s.setSqlDialect);
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.key === "F1" || (mod && e.shiftKey && key === "p") || (mod && !e.shiftKey && key === "p")) {
        e.preventDefault();
        setOpen(!useEditorPreferences.getState().commandPaletteOpen);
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
  }, [runActiveFile, setOpen, setTerminalOpen]);

  const fileList = useMemo(() => {
    if (!files) return [];
    const { snapshots, idByPath } = buildWorkspacePathIndex(files);
    return snapshots.map((s) => ({
      path: s.path,
      id: idByPath.get(s.path),
    }));
  }, [files]);

  const runAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Solar Bear Command Palette"
      description="Jump to workspace files or execute IDE commands without AI."
    >
      <CommandInput placeholder="Type a file path or command..." />
      <CommandList>
        <CommandEmpty>No matching files or commands.</CommandEmpty>

        <CommandGroup heading="IDE Actions">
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

          <CommandItem onSelect={() => runAction(toggleVimMode)}>
            <KeyboardIcon className="size-4 text-sky-400" />
            <span>
              {vimMode
                ? "Disable AstroNvim Vim Mode"
                : "Enable AstroNvim Vim Mode"}
            </span>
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
            onSelect={() => runAction(() => setSqlDialect("postgres"))}
          >
            <DatabaseIcon className="size-4 text-blue-400" />
            <span>SQL Dialect: PostgreSQL 16</span>
          </CommandItem>

          <CommandItem onSelect={() => runAction(() => setSqlDialect("mysql"))}>
            <DatabaseIcon className="size-4 text-amber-400" />
            <span>SQL Dialect: MySQL 8 / MariaDB 11</span>
          </CommandItem>

          <CommandItem
            onSelect={() => runAction(() => setSqlDialect("sqlite"))}
          >
            <DatabaseIcon className="size-4 text-emerald-400" />
            <span>SQL Dialect: SQLite 3</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Workspace Views">
          <CommandItem
            onSelect={() => runAction(() => onSelectWorkspaceTab("editor"))}
          >
            <Code2Icon className="size-4" />
            <span>Switch to Code View</span>
          </CommandItem>
          <CommandItem
            onSelect={() => runAction(() => onSelectWorkspaceTab("canvas"))}
          >
            <LayersIcon className="size-4" />
            <span>Switch to Visual Canvas</span>
          </CommandItem>
          <CommandItem
            onSelect={() => runAction(() => onSelectWorkspaceTab("preview"))}
          >
            <PlayIcon className="size-4" />
            <span>Switch to WebContainer Preview</span>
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
            <span>Inspect Blast Radius</span>
          </CommandItem>
        </CommandGroup>

        {fileList.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Go to File">
              {fileList.map((file) => (
                <CommandItem
                  key={file.path}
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
