import { NextResponse } from "next/server";
import { z } from "zod";

import { parseGithubUrl } from "@/features/projects/lib/github-utils";
import { inngest } from "@/inngest/client";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { requireGithubAuth } from "../_lib";

const requestSchema = z.object({
  url: z.url(),
});

export async function POST(request: Request) {
  try {
    const authCtx = await requireGithubAuth({ requireOAuthToken: true });
    if (!authCtx.ok) return authCtx.response;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid GitHub repository URL" },
        { status: 400 },
      );
    }

    let owner: string;
    let repo: string;
    try {
      ({ owner, repo } = parseGithubUrl(parsed.data.url));
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Invalid GitHub URL",
        },
        { status: 400 },
      );
    }

    const projectId = await convex.mutation(api.system.createProject, {
      internalKey: authCtx.internalKey,
      name: repo,
      ownerId: authCtx.userId,
    });

    const event = await inngest.send({
      name: "github/import.repo",
      data: {
        owner,
        repo,
        projectId,
        githubToken: authCtx.githubToken,
      },
    });

    return NextResponse.json({
      success: true,
      projectId,
      eventId: event.ids[0],
    });
  } catch (error) {
    console.error("GitHub import error:", error);
    return NextResponse.json(
      { error: "Failed to start GitHub repository import" },
      { status: 500 },
    );
  }
}
