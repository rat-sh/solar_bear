import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { authorizeProjectAccess } from "./auth";
import { Doc, Id } from "./_generated/dataModel";

const sortFolderItems = (items: Doc<"files">[]) =>
  items.sort((a, b) => {
    if (a.type === "folder" && b.type === "file") return -1;
    if (a.type === "file" && b.type === "folder") return 1;
    return a.name.localeCompare(b.name);
  });

export const getFiles = query({
  args: { projectId: v.id("projects") },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    return await ctx.db
      .query("files")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .collect();
  },
});

export const getFile = query({
  args: { id: v.id("files") },
  handler: async (ctx, args) => {
    const file = await ctx.db.get("files", args.id);
    if (!file) {
      throw new Error("File not found");
    }

    await authorizeProjectAccess(ctx, file.projectId);
    return file;
  },
});

/**
 * Builds the full ancestor path to a file from root to leaf for breadcrumb navigation.
 */
export const getFilePath = query({
  args: { id: v.id("files") },
  handler: async (ctx, args) => {
    const file = await ctx.db.get("files", args.id);
    if (!file) {
      throw new Error("File not found");
    }

    await authorizeProjectAccess(ctx, file.projectId);

    const path: { _id: string; name: string }[] = [];
    let currentId: Id<"files"> | undefined = args.id;

    while (currentId) {
      const current = (await ctx.db.get("files", currentId)) as
        | Doc<"files">
        | undefined;
      if (!current) break;

      path.unshift({ _id: current._id, name: current.name });
      currentId = current.parentId;
    }

    return path;
  },
});

export const getFolderContents = query({
  args: {
    projectId: v.id("projects"),
    parentId: v.optional(v.id("files")),
  },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    const files = await ctx.db
      .query("files")
      .withIndex("by_project_parent", (q) =>
        q.eq("projectId", args.projectId).eq("parentId", args.parentId),
      )
      .collect();

    return sortFolderItems(files);
  },
});

export const createFile = mutation({
  args: {
    projectId: v.id("projects"),
    parentId: v.optional(v.id("files")),
    name: v.string(),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    const siblings = await ctx.db
      .query("files")
      .withIndex("by_project_parent", (q) =>
        q.eq("projectId", args.projectId).eq("parentId", args.parentId),
      )
      .collect();

    const existing = siblings.find(
      (file) => file.name === args.name && file.type === "file",
    );
    if (existing) {
      throw new Error("File already exists");
    }

    const now = Date.now();
    const fileId = await ctx.db.insert("files", {
      projectId: args.projectId,
      name: args.name,
      content: args.content,
      type: "file",
      parentId: args.parentId,
      updatedAt: now,
    });

    await ctx.db.patch("projects", args.projectId, {
      updatedAt: now,
    });

    return fileId;
  },
});

export const createFolder = mutation({
  args: {
    projectId: v.id("projects"),
    parentId: v.optional(v.id("files")),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    const siblings = await ctx.db
      .query("files")
      .withIndex("by_project_parent", (q) =>
        q.eq("projectId", args.projectId).eq("parentId", args.parentId),
      )
      .collect();

    const existing = siblings.find(
      (file) => file.name === args.name && file.type === "folder",
    );
    if (existing) {
      throw new Error("Folder already exists");
    }

    const now = Date.now();
    const folderId = await ctx.db.insert("files", {
      projectId: args.projectId,
      name: args.name,
      type: "folder",
      parentId: args.parentId,
      updatedAt: now,
    });

    await ctx.db.patch("projects", args.projectId, {
      updatedAt: now,
    });

    return folderId;
  },
});

export const renameFile = mutation({
  args: {
    id: v.id("files"),
    newName: v.string(),
  },
  handler: async (ctx, args) => {
    const file = await ctx.db.get("files", args.id);
    if (!file) {
      throw new Error("File not found");
    }

    await authorizeProjectAccess(ctx, file.projectId);

    const siblings = await ctx.db
      .query("files")
      .withIndex("by_project_parent", (q) =>
        q.eq("projectId", file.projectId).eq("parentId", file.parentId),
      )
      .collect();

    const existing = siblings.find(
      (sibling) =>
        sibling.name === args.newName &&
        sibling.type === file.type &&
        sibling._id !== args.id,
    );

    if (existing) {
      throw new Error(
        `A ${file.type} with this name already exists in this location`,
      );
    }

    const now = Date.now();
    await ctx.db.patch("files", args.id, {
      name: args.newName,
      updatedAt: now,
    });

    await ctx.db.patch("projects", file.projectId, {
      updatedAt: now,
    });
  },
});

export const deleteFile = mutation({
  args: {
    id: v.id("files"),
  },
  handler: async (ctx, args) => {
    const file = await ctx.db.get("files", args.id);
    if (!file) {
      throw new Error("File not found");
    }

    await authorizeProjectAccess(ctx, file.projectId);

    const deleteRecursive = async (fileId: Id<"files">) => {
      const item = await ctx.db.get("files", fileId);
      if (!item) return;

      if (item.type === "folder") {
        const children = await ctx.db
          .query("files")
          .withIndex("by_project_parent", (q) =>
            q.eq("projectId", item.projectId).eq("parentId", fileId),
          )
          .collect();

        for (const child of children) {
          await deleteRecursive(child._id);
        }
      }

      if (item.storageId) {
        await ctx.storage.delete(item.storageId);
      }

      await ctx.db.delete("files", fileId);
    };

    await deleteRecursive(args.id);

    await ctx.db.patch("projects", file.projectId, {
      updatedAt: Date.now(),
    });
  },
});

export const updateFile = mutation({
  args: {
    id: v.id("files"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const file = await ctx.db.get("files", args.id);
    if (!file) {
      throw new Error("File not found");
    }

    await authorizeProjectAccess(ctx, file.projectId);

    const now = Date.now();
    await ctx.db.patch("files", args.id, {
      content: args.content,
      updatedAt: now,
    });

    await ctx.db.patch("projects", file.projectId, {
      updatedAt: now,
    });
  },
});
