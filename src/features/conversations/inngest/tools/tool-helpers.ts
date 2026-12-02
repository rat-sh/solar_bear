import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Doc, Id } from "../../../../../convex/_generated/dataModel";

/**
 * Resolves an optional parent folder ID and validates that it exists and is a folder.
 */
export const validateParentFolder = async (
  internalKey: string,
  parentId: string,
): Promise<{ ok: true; folderId?: Id<"files"> } | { ok: false; error: string }> => {
  if (!parentId) {
    return { ok: true, folderId: undefined };
  }

  try {
    const folderId = parentId as Id<"files">;
    const parent = await convex.query(api.system.getFileById, {
      internalKey,
      fileId: folderId,
    });

    if (!parent) {
      return {
        ok: false,
        error: `Error: Parent folder "${parentId}" not found. Call listFiles to inspect valid folder IDs.`,
      };
    }

    if (parent.type !== "folder") {
      return {
        ok: false,
        error: `Error: "${parentId}" is a file, not a folder. Pass a folder ID as parentId.`,
      };
    }

    return { ok: true, folderId };
  } catch {
    return {
      ok: false,
      error: `Error: Invalid parentId "${parentId}". Use a valid folder ID from listFiles or "" for root.`,
    };
  }
};

export const requireExistingItem = async (
  internalKey: string,
  fileId: string,
): Promise<{ ok: true; item: Doc<"files"> } | { ok: false; error: string }> => {
  try {
    const item = await convex.query(api.system.getFileById, {
      internalKey,
      fileId: fileId as Id<"files">,
    });

    if (!item) {
      return {
        ok: false,
        error: `Error: Item "${fileId}" not found. Call listFiles to inspect valid IDs.`,
      };
    }

    return { ok: true, item };
  } catch {
    return {
      ok: false,
      error: `Error: Invalid ID "${fileId}". Call listFiles to inspect valid IDs.`,
    };
  }
};
