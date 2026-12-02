import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { requireExistingItem } from "./tool-helpers";

const paramsSchema = z.object({
  fileId: z.string().min(1, "File ID is required"),
  newName: z.string().min(1, "New name is required"),
});

export const createRenameFileTool = ({
  internalKey,
}: {
  internalKey: string;
}) => {
  return createTool({
    name: "renameFile",
    description: "Rename a file or folder.",
    parameters: z.object({
      fileId: z.string().describe("ID of the file or folder to rename"),
      newName: z.string().describe("New name"),
    }),
    handler: async (params, { step: toolStep }) => {
      const parsed = paramsSchema.safeParse(params);
      if (!parsed.success) {
        return `Error: ${parsed.error.issues[0].message}`;
      }

      const { fileId, newName } = parsed.data;
      const check = await requireExistingItem(internalKey, fileId);
      if (!check.ok) {
        return check.error;
      }

      try {
        return await toolStep?.run("rename-file", async () => {
          await convex.mutation(api.system.renameFile, {
            internalKey,
            fileId: check.item._id,
            newName,
          });
          return `Renamed "${check.item.name}" to "${newName}" successfully`;
        });
      } catch (error) {
        return `Error renaming item: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
