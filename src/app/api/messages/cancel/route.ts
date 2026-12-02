import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { inngest } from "@/inngest/client";
import { getInternalConvexKey } from "@/lib/ai-models";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";

const requestSchema = z.object({
  projectId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const internalKey = getInternalConvexKey();
    if (!internalKey) {
      return NextResponse.json(
        { error: "SOLAR_BEAR_INTERNAL_KEY is not configured" },
        { status: 503 },
      );
    }

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
        { status: 400 },
      );
    }

    const projectId = parsed.data.projectId as Id<"projects">;
    const project = await convex.query(api.system.getProjectById, {
      internalKey,
      projectId,
    });

    if (!project || project.ownerId !== userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const processingMessages = await convex.query(
      api.system.getProcessingMessages,
      { internalKey, projectId },
    );

    if (processingMessages.length === 0) {
      return NextResponse.json({ success: true, cancelled: false });
    }

    const cancelledIds = await Promise.all(
      processingMessages.map(async (msg) => {
        await inngest.send({
          name: "message/cancel",
          data: { messageId: msg._id },
        });

        await convex.mutation(api.system.updateMessageStatus, {
          internalKey,
          messageId: msg._id,
          status: "cancelled",
        });

        return msg._id;
      }),
    );

    return NextResponse.json({
      success: true,
      cancelled: true,
      messageIds: cancelledIds,
    });
  } catch (error) {
    console.error("Message cancel error:", error);
    return NextResponse.json(
      { error: "Failed to cancel processing messages" },
      { status: 500 },
    );
  }
}
