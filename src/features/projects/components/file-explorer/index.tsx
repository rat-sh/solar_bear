"use client";

import { useEffect, useMemo, useState } from "react";
import { FileIcon } from "@react-symbols/icons/utils";
import {
  BracesIcon,
  ChevronRightIcon,
  CopyMinusIcon,
  FilePlusCornerIcon,
  FilesIcon,
  FolderPlusIcon,
  Layers2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useEditor } from "@/features/editor/hooks/use-editor";
import { cn } from "@/lib/utils";

import { Id } from "../../../../../convex/_generated/dataModel";
import {
  useCreateFile,
  useCreateFolder,
  useFile,
  useFiles,
  useFolderContents,
} from "../../hooks/use-files";
import { useProject } from "../../hooks/use-projects";
import { CreateInput } from "./create-input";
import { LoadingRow } from "./loading-row";
import { extractFileOutline } from "./outline-utils";
import { Tree } from "./tree";

type ExplorerTab = "files" | "buffers" | "outline";

function BufferRow({
  fileId,
  projectId,
  isActive,
  isDirty,
  onSelect,
  onClose,
}: {
  fileId: Id<"files">;
  projectId: Id<"projects">;
  isActive: boolean;
  isDirty: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const file = useFile(fileId);
  const name = file?.name ?? `buffer-${projectId.slice(0, 4)}`;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSelect();
      }}
      className={cn(
        "flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-accent/50 group",
        isActive && "bg-accent text-foreground font-medium",
      )}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <FileIcon fileName={name} autoAssign className="size-3.5 shrink-0" />
        <span className="truncate">{name}</span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {isDirty && <span className="size-2 rounded-full bg-amber-400" />}
        <button
          type="button"
          aria-label={`Close ${name}`}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-background/70 cursor-pointer"
        >
          <XIcon className="size-3" />
        </button>
      </div>
    </div>
  );
}

export const FileExplorer = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>("files");
  const [isOpen, setIsOpen] = useState(true);
  const [collapseKey, setCollapseKey] = useState(0);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);

  const project = useProject(projectId);
  const allFiles = useFiles(projectId);
  const rootFiles = useFolderContents({
    projectId,
    enabled: isOpen,
  });

  const createFile = useCreateFile();
  const createFolder = useCreateFolder();
  const {
    openTabs,
    activeTabId,
    dirtyTabIds,
    openFile,
    setActiveTab,
    closeTab,
  } = useEditor(projectId);

  const activeFile = useMemo(
    () => allFiles?.find((f) => f._id === activeTabId) ?? null,
    [activeTabId, allFiles],
  );

  const outlineSymbols = useMemo(() => {
    if (!activeFile || activeFile.type !== "file") return [];
    return extractFileOutline(activeFile.name, activeFile.content ?? "");
  }, [activeFile]);

  useEffect(() => {
    const onNewFileEvent = () => {
      setExplorerTab("files");
      setIsOpen(true);
      setCreating("file");
    };
    window.addEventListener("solar-bear:new-file", onNewFileEvent);
    return () =>
      window.removeEventListener("solar-bear:new-file", onNewFileEvent);
  }, []);

  const handleCreate = async (name: string) => {
    const mode = creating;
    setCreating(null);

    try {
      if (mode === "file") {
        const fileId = await createFile({
          projectId,
          name,
          content: "",
          parentId: undefined,
        });
        openFile(fileId, { pinned: true });
      } else {
        await createFolder({
          projectId,
          name,
          parentId: undefined,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create item");
    }
  };

  return (
    <div className="h-full bg-sidebar flex flex-col">
      {/* AstroNvim Neo-tree Header Tabs (Files | Buffers | Outline) */}
      <div className="h-8.5 flex items-center bg-sidebar border-b shrink-0 px-1 gap-0.5">
        <button
          type="button"
          onClick={() => setExplorerTab("files")}
          className={cn(
            "flex-1 h-7 flex items-center justify-center gap-1 rounded text-[11px] font-medium cursor-pointer transition-colors",
            explorerTab === "files"
              ? "bg-accent text-[#50b4c8]"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
          )}
        >
          <FilesIcon className="size-3.5" />
          <span>Files</span>
        </button>
        <button
          type="button"
          onClick={() => setExplorerTab("buffers")}
          className={cn(
            "flex-1 h-7 flex items-center justify-center gap-1 rounded text-[11px] font-medium cursor-pointer transition-colors",
            explorerTab === "buffers"
              ? "bg-accent text-[#50b4c8]"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
          )}
        >
          <Layers2Icon className="size-3.5" />
          <span>Bufs ({openTabs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setExplorerTab("outline")}
          className={cn(
            "flex-1 h-7 flex items-center justify-center gap-1 rounded text-[11px] font-medium cursor-pointer transition-colors",
            explorerTab === "outline"
              ? "bg-accent text-[#50b4c8]"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
          )}
        >
          <BracesIcon className="size-3.5" />
          <span>Outline</span>
        </button>
      </div>

      {explorerTab === "files" && (
        <>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setIsOpen((value) => !value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsOpen((value) => !value);
              }
            }}
            className="group/project cursor-pointer w-full text-left flex items-center gap-0.5 h-7 px-1 bg-accent/40 font-semibold border-b shrink-0"
          >
            <ChevronRightIcon
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform",
                isOpen && "rotate-90",
              )}
            />
            <p className="text-xs uppercase line-clamp-1 tracking-wide">
              {project?.name ?? "Loading..."}
            </p>
            <div className="opacity-0 group-hover/project:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 ml-auto">
              <Button
                type="button"
                aria-label="New file"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(true);
                  setCreating("file");
                }}
                variant="highlight"
                size="icon-xs"
              >
                <FilePlusCornerIcon className="size-3.5" />
              </Button>
              <Button
                type="button"
                aria-label="New folder"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(true);
                  setCreating("folder");
                }}
                variant="highlight"
                size="icon-xs"
              >
                <FolderPlusIcon className="size-3.5" />
              </Button>
              <Button
                type="button"
                aria-label="Collapse all folders"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapseKey((prev) => prev + 1);
                }}
                variant="highlight"
                size="icon-xs"
              >
                <CopyMinusIcon className="size-3.5" />
              </Button>
            </div>
          </div>

          <ScrollArea className="flex-1">
            {isOpen && (
              <div className="py-1">
                {rootFiles === undefined && <LoadingRow level={0} />}
                {creating && (
                  <CreateInput
                    type={creating}
                    level={0}
                    onSubmit={handleCreate}
                    onCancel={() => setCreating(null)}
                  />
                )}
                {rootFiles?.length === 0 && !creating && (
                  <p className="px-3 py-4 text-xs text-muted-foreground">
                    No files yet. Press Ctrl+N or hover the project header to add
                    files.
                  </p>
                )}
                {rootFiles?.map((item) => (
                  <Tree
                    key={`${item._id}-${collapseKey}`}
                    item={item}
                    level={0}
                    projectId={projectId}
                  />
                ))}
              </div>
            )}
          </ScrollArea>
        </>
      )}

      {explorerTab === "buffers" && (
        <ScrollArea className="flex-1">
          <div className="py-1">
            {openTabs.length === 0 ? (
              <p className="px-3 py-4 text-xs text-muted-foreground">
                No open file buffers. Open any file from Files or press Ctrl+P.
              </p>
            ) : (
              openTabs.map((fileId) => (
                <BufferRow
                  key={fileId}
                  fileId={fileId}
                  projectId={projectId}
                  isActive={activeTabId === fileId}
                  isDirty={dirtyTabIds.includes(fileId)}
                  onSelect={() => setActiveTab(fileId)}
                  onClose={() => closeTab(fileId)}
                />
              ))
            )}
          </div>
        </ScrollArea>
      )}

      {explorerTab === "outline" && (
        <ScrollArea className="flex-1">
          <div className="py-2 px-2 space-y-1">
            {!activeFile ? (
              <p className="px-2 py-3 text-xs text-muted-foreground">
                Open a file to inspect classes, functions, and SQL schemas.
              </p>
            ) : outlineSymbols.length === 0 ? (
              <p className="px-2 py-3 text-xs text-muted-foreground">
                No top-level symbols detected in {activeFile.name}.
              </p>
            ) : (
              outlineSymbols.map((sym, idx) => (
                <div
                  key={`${sym.name}-${sym.line}-${idx}`}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-accent/50 text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono px-1 rounded bg-[#50b4c8]/15 text-[#50b4c8] shrink-0">
                      {sym.kind === "function"
                        ? "fn"
                        : sym.kind === "class"
                          ? "cls"
                          : sym.kind === "table"
                            ? "tbl"
                            : sym.kind === "method"
                              ? "m"
                              : "T"}
                    </span>
                    <span className="font-mono truncate">{sym.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                    L{sym.line}
                  </span>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  );
};
