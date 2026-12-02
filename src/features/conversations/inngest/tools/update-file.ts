import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { requireExistingItem } from "./tool-helpers";

const paramsSchema = z.object({
  fileId: z.string().min(1, "File ID is required"),
  content: z.string(),
});

export const createUpdateFileTool = ({
  internalKey,
}: {
  internalKey: string;
}) => {
  return createTool({
    name: "updateFile",
    description: "Update the text content of an existing file.",
    parameters: z.object({
      fileId: z.string().describe("ID of the file to update"),
      content: z.string().describe("Full replacement file content"),
    }),
    handler: async (params, { step: toolStep }) => {
      const parsed = paramsSchema.safeParse(params);
      if (!parsed.success) {
        return `Error: ${parsed.error.issues[0].message}`;
      }

      const { fileId, content } = parsed.data;
      const check = await requireExistingItem(internalKey, fileId);
      if (!check.ok) {
        return check.error;
      }

      if (check.item.type === "folder") {
        return `Error: "${fileId}" is a folder, not a file.`;
      }

      try {
        return await toolStep?.run("update-file", async () => {
          await convex.mutation(api.system.updateFile, {
            internalKey,
            fileId: check.item._id,
            content,
          });
          return `File "${check.item.name}" updated successfully`;
        });
      } catch (error) {
        return `Error updating file: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
