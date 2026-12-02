import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { getInternalConvexKey } from "@/lib/ai-models";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";

export type AuthorizedContext =
  | {
      ok: true;
      userId: string;
      internalKey: string;
      githubToken?: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireGithubAuth(options?: {
  requireOAuthToken?: boolean;
}): Promise<AuthorizedContext> {
  const { userId } = await auth();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const internalKey = getInternalConvexKey();
  if (!internalKey) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "SOLAR_BEAR_INTERNAL_KEY is not configured" },
        { status: 503 },
      ),
    };
  }

  if (!options?.requireOAuthToken) {
    return { ok: true, userId, internalKey };
  }

  const client = await clerkClient();
  const tokens = await client.users.getUserOauthAccessToken(userId, "github");
  const githubToken = tokens.data[0]?.token;

  if (!githubToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "GitHub not connected. Please connect your GitHub account." },
        { status: 400 },
      ),
    };
  }

  return { ok: true, userId, internalKey, githubToken };
}

export async function authorizeProjectOwner(
  projectId: string,
  userId: string,
  internalKey: string,
): Promise<NextResponse | null> {
  const project = await convex.query(api.system.getProjectById, {
    internalKey,
    projectId: projectId as Id<"projects">,
  });

  if (!project || project.ownerId !== userId) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return null;
}
