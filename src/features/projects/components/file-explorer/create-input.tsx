"use client";

import { useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { FileIcon, FolderIcon } from "@react-symbols/icons/utils";

import { getItemPadding } from "./constants";

export const CreateInput = ({
  type,
  level,
  onSubmit,
  onCancel,
}: {
  type: "file" | "folder";
  level: number;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) => {
  const [value, setValue] = useState("");

  const handleSubmit = () => {
    const trimmedValue = value.trim();
    if (trimmedValue) {
      onSubmit(trimmedValue);
    } else {
      onCancel();
    }
  };

  return (
    <div
      className="w-full flex items-center gap-1 h-5.5 bg-accent/30 pr-1"
      style={{ paddingLeft: getItemPadding(level, type === "file") }}
    >
      <div className="flex items-center gap-0.5 shrink-0">
        {type === "folder" && (
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
        )}
        {type === "file" ? (
          <FileIcon fileName={value || "file"} autoAssign className="size-4" />
        ) : (
          <FolderIcon className="size-4" folderName={value || "folder"} />
        )}
      </div>
      <input
        autoFocus
        type="text"
        value={value}
        placeholder={type === "file" ? "filename.ts" : "folder-name"}
        onChange={(e) => setValue(e.target.value)}
        className="flex-1 min-w-0 bg-transparent text-sm outline-none focus:ring-1 focus:ring-inset focus:ring-ring px-1"
        onBlur={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            handleSubmit();
          } else if (e.key === "Escape") {
            onCancel();
          }
        }}
      />
    </div>
  );
};
