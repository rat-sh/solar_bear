import { NextResponse } from "next/server";
import { z } from "zod";

import { inngest } from "@/inngest/client";

import { authorizeProjectOwner, requireGithubAuth } from "../_lib";

const requestSchema = z.object({
  projectId: z.string().min(1),
  repoName: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9._-]+$/, "Invalid repository name"),
  visibility: z.enum(["public", "private"]).default("private"),
  description: z.string().max(350).optional(),
});

export async function POST(request: Request) {
  try {
    const authCtx = await requireGithubAuth({ requireOAuthToken: true });
    if (!authCtx.ok) return authCtx.response;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid export payload" },
        { status: 400 },
      );
    }

    const { projectId, repoName, visibility, description } = parsed.data;
    const ownerError = await authorizeProjectOwner(
      projectId,
      authCtx.userId,
      authCtx.internalKey,
    );
    if (ownerError) return ownerError;

    const event = await inngest.send({
      name: "github/export.repo",
      data: {
        projectId,
        repoName,
        visibility,
        description,
        githubToken: authCtx.githubToken,
      },
    });

    return NextResponse.json({
      success: true,
      projectId,
      eventId: event.ids[0],
    });
  } catch (error) {
    console.error("GitHub export error:", error);
    return NextResponse.json(
      { error: "Failed to start GitHub export" },
      { status: 500 },
    );
  }
}
