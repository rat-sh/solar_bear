"use client";

import { useState } from "react";
import {
  ChevronRightIcon,
  CopyMinusIcon,
  FilePlusCornerIcon,
  FolderPlusIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

import { Id } from "../../../../../convex/_generated/dataModel";
import {
  useCreateFile,
  useCreateFolder,
  useFolderContents,
} from "../../hooks/use-files";
import { useProject } from "../../hooks/use-projects";
import { CreateInput } from "./create-input";
import { LoadingRow } from "./loading-row";
import { Tree } from "./tree";

export const FileExplorer = ({
  projectId,
  selectedFileId,
  onSelectFile,
}: {
  projectId: Id<"projects">;
  selectedFileId: Id<"files"> | null;
  onSelectFile: (fileId: Id<"files"> | null) => void;
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [collapseKey, setCollapseKey] = useState(0);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);

  const project = useProject(projectId);
  const rootFiles = useFolderContents({
    projectId,
    enabled: isOpen,
  });

  const createFile = useCreateFile();
  const createFolder = useCreateFolder();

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
        onSelectFile(fileId);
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
        className="group/project cursor-pointer w-full text-left flex items-center gap-0.5 h-7 px-1 bg-accent/60 font-semibold border-b shrink-0"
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
                No files yet. Hover the project header to add files or folders.
              </p>
            )}
            {rootFiles?.map((item) => (
              <Tree
                key={`${item._id}-${collapseKey}`}
                item={item}
                level={0}
                projectId={projectId}
                selectedFileId={selectedFileId}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
};
