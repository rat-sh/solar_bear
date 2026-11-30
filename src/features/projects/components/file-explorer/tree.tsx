"use client";

import { useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { FileIcon, FolderIcon } from "@react-symbols/icons/utils";
import { toast } from "sonner";

import {
  useCreateFile,
  useCreateFolder,
  useDeleteFile,
  useFolderContents,
  useRenameFile,
} from "@/features/projects/hooks/use-files";
import { cn } from "@/lib/utils";

import { Doc, Id } from "../../../../../convex/_generated/dataModel";
import { getItemPadding } from "./constants";
import { CreateInput } from "./create-input";
import { LoadingRow } from "./loading-row";
import { RenameInput } from "./rename-input";
import { TreeItemWrapper } from "./tree-item-wrapper";

export const Tree = ({
  item,
  level = 0,
  projectId,
  selectedFileId,
  onSelectFile,
}: {
  item: Doc<"files">;
  level?: number;
  projectId: Id<"projects">;
  selectedFileId: Id<"files"> | null;
  onSelectFile: (fileId: Id<"files"> | null) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);

  const renameFile = useRenameFile({
    projectId,
    parentId: item.parentId,
  });
  const deleteFile = useDeleteFile({
    projectId,
    parentId: item.parentId,
  });
  const createFile = useCreateFile();
  const createFolder = useCreateFolder();

  const folderContents = useFolderContents({
    projectId,
    parentId: item._id,
    enabled: item.type === "folder" && isOpen,
  });

  const handleRename = async (newName: string) => {
    setIsRenaming(false);
    if (newName === item.name) return;

    try {
      await renameFile({ id: item._id, newName });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to rename");
    }
  };

  const handleDelete = async () => {
    if (selectedFileId === item._id) {
      onSelectFile(null);
    }
    try {
      await deleteFile({ id: item._id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const handleCreate = async (name: string) => {
    const mode = creating;
    setCreating(null);

    try {
      if (mode === "file") {
        const fileId = await createFile({
          projectId,
          name,
          content: "",
          parentId: item._id,
        });
        onSelectFile(fileId);
      } else {
        await createFolder({
          projectId,
          name,
          parentId: item._id,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create item");
    }
  };

  const startCreating = (type: "file" | "folder") => {
    setIsOpen(true);
    setCreating(type);
  };

  if (item.type === "file") {
    const isActive = selectedFileId === item._id;

    if (isRenaming) {
      return (
        <RenameInput
          type="file"
          defaultValue={item.name}
          level={level}
          onSubmit={handleRename}
          onCancel={() => setIsRenaming(false)}
        />
      );
    }

    return (
      <TreeItemWrapper
        item={item}
        level={level}
        isActive={isActive}
        onClick={() => onSelectFile(item._id)}
        onDoubleClick={() => onSelectFile(item._id)}
        onRename={() => setIsRenaming(true)}
        onDelete={handleDelete}
      >
        <FileIcon
          fileName={item.name}
          autoAssign
          className="size-4 shrink-0"
        />
        <span className="truncate text-sm">{item.name}</span>
      </TreeItemWrapper>
    );
  }

  const folderRender = (
    <>
      <div className="flex items-center gap-0.5 shrink-0">
        <ChevronRightIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            isOpen && "rotate-90",
          )}
        />
        <FolderIcon folderName={item.name} className="size-4 shrink-0" />
      </div>
      <span className="truncate text-sm">{item.name}</span>
    </>
  );

  if (creating) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsOpen((value) => !value)}
          className="group flex items-center gap-1 h-5.5 hover:bg-accent/30 w-full text-left"
          style={{ paddingLeft: getItemPadding(level, false) }}
        >
          {folderRender}
        </button>
        {isOpen && (
          <>
            {folderContents === undefined && <LoadingRow level={level + 1} />}
            <CreateInput
              type={creating}
              level={level + 1}
              onSubmit={handleCreate}
              onCancel={() => setCreating(null)}
            />
            {folderContents?.map((subItem) => (
              <Tree
                key={subItem._id}
                item={subItem}
                level={level + 1}
                projectId={projectId}
                selectedFileId={selectedFileId}
                onSelectFile={onSelectFile}
              />
            ))}
          </>
        )}
      </>
    );
  }

  if (isRenaming) {
    return (
      <>
        <RenameInput
          type="folder"
          defaultValue={item.name}
          isOpen={isOpen}
          level={level}
          onSubmit={handleRename}
          onCancel={() => setIsRenaming(false)}
        />
        {isOpen && (
          <>
            {folderContents === undefined && <LoadingRow level={level + 1} />}
            {folderContents?.map((subItem) => (
              <Tree
                key={subItem._id}
                item={subItem}
                level={level + 1}
                projectId={projectId}
                selectedFileId={selectedFileId}
                onSelectFile={onSelectFile}
              />
            ))}
          </>
        )}
      </>
    );
  }

  return (
    <>
      <TreeItemWrapper
        item={item}
        level={level}
        onClick={() => setIsOpen((value) => !value)}
        onRename={() => setIsRenaming(true)}
        onDelete={handleDelete}
        onCreateFile={() => startCreating("file")}
        onCreateFolder={() => startCreating("folder")}
      >
        {folderRender}
      </TreeItemWrapper>
      {isOpen && (
        <>
          {folderContents === undefined && <LoadingRow level={level + 1} />}
          {folderContents?.map((subItem) => (
            <Tree
              key={subItem._id}
              item={subItem}
              level={level + 1}
              projectId={projectId}
              selectedFileId={selectedFileId}
              onSelectFile={onSelectFile}
            />
          ))}
        </>
      )}
    </>
  );
};
