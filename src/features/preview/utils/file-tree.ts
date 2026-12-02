import type { FileSystemTree } from "@webcontainer/api";

export interface PreviewFileNode {
  _id: string;
  parentId?: string;
  name: string;
  type: "file" | "folder";
  content?: string;
  storageId?: string;
}

export function resolvePreviewFilePath(
  file: PreviewFileNode,
  filesMap: Map<string, PreviewFileNode>,
): string {
  const parts: string[] = [file.name];
  const visited = new Set<string>([file._id]);
  let parentId = file.parentId;

  while (parentId && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = filesMap.get(parentId);
    if (!parent) break;
    parts.unshift(parent.name);
    parentId = parent.parentId;
  }

  return parts.join("/");
}

/**
 * Convert flat Convex workspace files into a nested WebContainer FileSystemTree.
 */
export function buildWebContainerFileTree(
  files: PreviewFileNode[],
): FileSystemTree {
  const tree: FileSystemTree = {};
  const filesMap = new Map(files.map((f) => [f._id, f]));

  for (const file of files) {
    const parts = resolvePreviewFilePath(file, filesMap).split("/").filter(Boolean);
    let current = tree;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;

      if (isLast) {
        if (file.type === "folder") {
          if (!current[part]) {
            current[part] = { directory: {} };
          }
        } else if (!file.storageId) {
          current[part] = { file: { contents: file.content ?? "" } };
        }
      } else {
        if (!current[part]) {
          current[part] = { directory: {} };
        }
        const entry = current[part];
        if ("directory" in entry) {
          current = entry.directory;
        }
      }
    }
  }

  return tree;
}
