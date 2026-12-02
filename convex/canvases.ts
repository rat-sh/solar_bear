import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { authorizeProjectAccess } from "./auth";

const canvasKindValidator = v.union(
  v.literal("architecture"),
  v.literal("erd"),
  v.literal("api-flow"),
  v.literal("user-flow"),
  v.literal("component-tree"),
);

export const getByProject = query({
  args: { projectId: v.id("projects") },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    return await ctx.db
      .query("canvases")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .order("desc")
      .collect();
  },
});

export const getOrCreate = mutation({
  args: {
    projectId: v.id("projects"),
    kind: canvasKindValidator,
    name: v.optional(v.string()),
    initialNodesJson: v.optional(v.string()),
    initialEdgesJson: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await authorizeProjectAccess(ctx, args.projectId);

    const existing = await ctx.db
      .query("canvases")
      .withIndex("by_project_kind", (q) =>
        q.eq("projectId", args.projectId).eq("kind", args.kind),
      )
      .first();

    if (existing) {
      return existing._id;
    }

    return await ctx.db.insert("canvases", {
      projectId: args.projectId,
      name: args.name ?? args.kind,
      kind: args.kind,
      nodesJson: args.initialNodesJson ?? "[]",
      edgesJson: args.initialEdgesJson ?? "[]",
      updatedAt: Date.now(),
    });
  },
});

export const save = mutation({
  args: {
    id: v.id("canvases"),
    nodesJson: v.string(),
    edgesJson: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get("canvases", args.id);
    if (!canvas) {
      throw new Error("Canvas not found");
    }

    await authorizeProjectAccess(ctx, canvas.projectId);

    const now = Date.now();
    await ctx.db.patch("canvases", args.id, {
      nodesJson: args.nodesJson,
      edgesJson: args.edgesJson,
      ...(args.name ? { name: args.name } : {}),
      updatedAt: now,
    });

    await ctx.db.patch("projects", canvas.projectId, {
      updatedAt: now,
    });
  },
});
