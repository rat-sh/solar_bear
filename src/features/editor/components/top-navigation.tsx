"use client";

import { FileIcon } from "@react-symbols/icons/utils";
import { Loader2Icon, PlayIcon, TerminalSquareIcon, XIcon } from "lucide-react";

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import type { SqlDialectId } from "@/features/editor/extensions/language-extension";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import { useFile } from "@/features/projects/hooks/use-files";
import { useCodeRunner } from "@/features/runner/hooks/use-code-runner";
import { isSqlFileName } from "@/features/runner/lib/runtime-profiles";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { useEditor } from "../hooks/use-editor";

const Tab = ({
  fileId,
  isFirst,
  projectId,
}: {
  fileId: Id<"files">;
  isFirst: boolean;
  projectId: Id<"projects">;
}) => {
  const file = useFile(fileId);
  const {
    activeTabId,
    previewTabId,
    dirtyTabIds,
    setActiveTab,
    openFile,
    closeTab,
  } = useEditor(projectId);

  const isActive = activeTabId === fileId;
  const isPreview = previewTabId === fileId;
  const isDirty = dirtyTabIds.includes(fileId);
  const fileName = file?.name ?? "Loading...";

  return (
    <div
      role="tab"
      aria-selected={isActive}
      tabIndex={0}
      onClick={() => setActiveTab(fileId)}
      onDoubleClick={() => openFile(fileId, { pinned: true })}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          setActiveTab(fileId);
        }
      }}
      className={cn(
        "flex items-center gap-2 h-8.5 pl-2.5 pr-1.5 cursor-pointer text-muted-foreground group border-y border-x border-transparent hover:bg-accent/30 select-none shrink-0",
        isActive &&
          "bg-background text-foreground border-x-border border-b-background -mb-px",
        isFirst && "border-l-transparent!",
      )}
    >
      {file === undefined ? (
        <Spinner className="size-3.5 text-ring" />
      ) : (
        <FileIcon fileName={fileName} autoAssign className="size-4 shrink-0" />
      )}
      <span className={cn("text-xs whitespace-nowrap", isPreview && "italic")}>
        {fileName}
      </span>
      <button
        type="button"
        aria-label={`Close ${fileName}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          closeTab(fileId);
        }}
        className={cn(
          "relative size-4 flex items-center justify-center rounded-sm hover:bg-white/10",
          isActive || isDirty
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100",
        )}
      >
        {isDirty ? (
          <>
            <span className="size-2 rounded-full bg-amber-400 group-hover:hidden" />
            <XIcon className="size-3.5 hidden group-hover:block" />
          </>
        ) : (
          <XIcon className="size-3.5" />
        )}
      </button>
    </div>
  );
};

export const TopNavigation = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const { openTabs } = useEditor(projectId);
  const { activeFile, activeProfile, isRunning, runActiveFile } =
    useCodeRunner(projectId);

  const sqlDialect = useEditorPreferences((s) => s.sqlDialect);
  const terminalOpen = useEditorPreferences((s) => s.terminalOpen);
  const setSqlDialect = useEditorPreferences((s) => s.setSqlDialect);
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const isSql = Boolean(activeFile && isSqlFileName(activeFile.name));

  return (
    <div className="h-8.5 w-full bg-sidebar border-b flex items-center shrink-0">
      <ScrollArea className="flex-1 min-w-0">
        {openTabs.length === 0 ? (
          <div className="h-8.5 flex items-center px-3 text-xs text-muted-foreground">
            No open tabs
          </div>
        ) : (
          <nav
            role="tablist"
            aria-label="Open files"
            className="flex items-center h-8.5"
          >
            {openTabs.map((fileId, index) => (
              <Tab
                key={fileId}
                fileId={fileId}
                isFirst={index === 0}
                projectId={projectId}
              />
            ))}
          </nav>
        )}
        <ScrollBar orientation="horizontal" />
      </ScrollArea>

      <div className="flex items-center gap-1.5 px-2 border-l h-full shrink-0">
        {isSql && (
          <select
            aria-label="Select SQL engine"
            value={sqlDialect}
            onChange={(e) => setSqlDialect(e.target.value as SqlDialectId)}
            className="h-6 px-1.5 rounded border bg-background text-[11px] text-foreground outline-none cursor-pointer"
          >
            <option value="postgres">PostgreSQL</option>
            <option value="mysql">MySQL</option>
            <option value="sqlite">SQLite</option>
          </select>
        )}

        <button
          type="button"
          onClick={() => void runActiveFile()}
          disabled={isRunning || !activeProfile}
          title={
            activeProfile
              ? `Run with ${activeProfile.label} (F5)`
              : "Open a C, C++, Java, Python, JS/TS, or SQL file to run"
          }
          className="flex items-center gap-1 h-6 px-2 rounded bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-35 text-white text-[11px] font-medium cursor-pointer transition-colors"
        >
          {isRunning ? (
            <Loader2Icon className="size-3 animate-spin" />
          ) : (
            <PlayIcon className="size-3" />
          )}
          <span>{activeProfile ? activeProfile.shortLabel : "Run"}</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalOpen(!terminalOpen)}
          title="Toggle Run Output & Stdin Console (Ctrl+`)"
          className={cn(
            "p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer transition-colors",
            terminalOpen && "bg-accent text-foreground",
          )}
        >
          <TerminalSquareIcon className="size-3.5" />
        </button>
      </div>
    </div>
  );
};
