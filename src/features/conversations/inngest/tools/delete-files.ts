import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Doc } from "../../../../../convex/_generated/dataModel";
import { requireExistingItem } from "./tool-helpers";

const paramsSchema = z.object({
  fileIds: z
    .array(z.string().min(1, "File ID cannot be empty"))
    .min(1, "Provide at least one ID"),
});

export const createDeleteFilesTool = ({
  internalKey,
}: {
  internalKey: string;
}) => {
  return createTool({
    name: "deleteFiles",
    description:
      "Delete files or folders from the project (folders are deleted recursively).",
    parameters: z.object({
      fileIds: z
        .array(z.string())
        .describe("Array of file or folder IDs to delete"),
    }),
    handler: async (params, { step: toolStep }) => {
      const parsed = paramsSchema.safeParse(params);
      if (!parsed.success) {
        return `Error: ${parsed.error.issues[0].message}`;
      }

      const items: Doc<"files">[] = [];
      for (const id of parsed.data.fileIds) {
        const check = await requireExistingItem(internalKey, id);
        if (!check.ok) {
          return check.error;
        }
        items.push(check.item);
      }

      try {
        return await toolStep?.run("delete-files", async () => {
          const results: string[] = [];
          for (const item of items) {
            await convex.mutation(api.system.deleteFile, {
              internalKey,
              fileId: item._id,
            });
            results.push(`Deleted ${item.type} "${item.name}" successfully`);
          }
          return results.join("\n");
        });
      } catch (error) {
        return `Error deleting files: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
