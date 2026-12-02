"use client";

import React from "react";
import { FileIcon } from "@react-symbols/icons/utils";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useFilePath } from "@/features/projects/hooks/use-files";

import { Id } from "../../../../convex/_generated/dataModel";
import { useEditor } from "../hooks/use-editor";

export const FileBreadcrumbs = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const { activeTabId, dirtyTabIds } = useEditor(projectId);
  const filePath = useFilePath(activeTabId);

  if (filePath === undefined || !activeTabId) {
    return (
      <div className="h-7 px-3 bg-background border-b flex items-center">
        <span className="text-xs text-muted-foreground">&nbsp;</span>
      </div>
    );
  }

  const isDirty = dirtyTabIds.includes(activeTabId);

  return (
    <div className="h-7 px-3 bg-background border-b flex items-center justify-between gap-2 overflow-x-auto">
      <Breadcrumb>
        <BreadcrumbList className="sm:gap-1 gap-1 flex-nowrap">
          {filePath.map((item, index) => {
            const isLast = index === filePath.length - 1;

            return (
              <React.Fragment key={item._id}>
                <BreadcrumbItem className="text-xs whitespace-nowrap">
                  {isLast ? (
                    <BreadcrumbPage className="flex items-center gap-1.5 text-xs font-medium">
                      <FileIcon
                        fileName={item.name}
                        autoAssign
                        className="size-3.5 shrink-0"
                      />
                      <span>{item.name}</span>
                    </BreadcrumbPage>
                  ) : (
                    <span className="text-muted-foreground">{item.name}</span>
                  )}
                </BreadcrumbItem>
                {!isLast && <BreadcrumbSeparator />}
              </React.Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <span className="text-[11px] text-muted-foreground shrink-0">
        {isDirty ? "Unsaved changes..." : "Synced"}
      </span>
    </div>
  );
};
