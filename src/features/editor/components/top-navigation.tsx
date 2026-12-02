"use client";

import { FileIcon } from "@react-symbols/icons/utils";
import { XIcon } from "lucide-react";

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { useFile } from "@/features/projects/hooks/use-files";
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

  if (openTabs.length === 0) {
    return (
      <div className="h-8.5 w-full bg-sidebar border-b flex items-center px-3 text-xs text-muted-foreground">
        No open tabs
      </div>
    );
  }

  return (
    <ScrollArea className="w-full">
      <nav
        role="tablist"
        aria-label="Open files"
        className="bg-sidebar flex items-center h-8.5 border-b"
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
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
};
