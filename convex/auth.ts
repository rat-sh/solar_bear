import { MutationCtx, QueryCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

/**
 * Ensures the caller has an active Clerk/Convex session.
 * Throws if unauthenticated so protected queries/mutations fail closed.
 */
export const verifyAuth = async (ctx: QueryCtx | MutationCtx) => {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    throw new Error("Unauthorized");
  }

  return identity;
};

/**
 * Verifies authentication and confirms the caller owns the target project.
 * Centralizes ownership checks across projects, files, and conversations.
 */
export const authorizeProjectAccess = async (
  ctx: QueryCtx | MutationCtx,
  projectId: Id<"projects">,
) => {
  const identity = await verifyAuth(ctx);
  const project = await ctx.db.get("projects", projectId);

  if (!project) {
    throw new Error("Project not found");
  }

  if (project.ownerId !== identity.subject) {
    throw new Error("Unauthorized access to this project");
  }

  return { identity, project };
};
