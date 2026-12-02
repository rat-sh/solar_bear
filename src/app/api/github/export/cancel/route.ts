import { NextResponse } from "next/server";
import { z } from "zod";

import { inngest } from "@/inngest/client";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../../../convex/_generated/api";
import { Id } from "../../../../../../convex/_generated/dataModel";
import { authorizeProjectOwner, requireGithubAuth } from "../../_lib";

const requestSchema = z.object({
  projectId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const authCtx = await requireGithubAuth();
    if (!authCtx.ok) return authCtx.response;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
    }

    const { projectId } = parsed.data;
    const ownerError = await authorizeProjectOwner(
      projectId,
      authCtx.userId,
      authCtx.internalKey,
    );
    if (ownerError) return ownerError;

    const event = await inngest.send({
      name: "github/export.cancel",
      data: { projectId },
    });

    await convex.mutation(api.system.updateExportStatus, {
      internalKey: authCtx.internalKey,
      projectId: projectId as Id<"projects">,
      status: "cancelled",
    });

    return NextResponse.json({
      success: true,
      projectId,
      eventId: event.ids[0],
    });
  } catch (error) {
    console.error("GitHub export cancel error:", error);
    return NextResponse.json(
      { error: "Failed to cancel GitHub export" },
      { status: 500 },
    );
  }
}
