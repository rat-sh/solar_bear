import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";
import { validateParentFolder } from "./tool-helpers";

const paramsSchema = z.object({
  name: z.string().min(1, "Folder name is required"),
  parentId: z.string(),
});

export const createCreateFolderTool = ({
  projectId,
  internalKey,
}: {
  projectId: Id<"projects">;
  internalKey: string;
}) => {
  return createTool({
    name: "createFolder",
    description: "Create a new folder in the project.",
    parameters: z.object({
      name: z.string().describe("Folder name"),
      parentId: z
        .string()
        .describe("Parent folder ID from listFiles, or empty string for root"),
    }),
    handler: async (params, { step: toolStep }) => {
      const parsed = paramsSchema.safeParse(params);
      if (!parsed.success) {
        return `Error: ${parsed.error.issues[0].message}`;
      }

      const { name, parentId } = parsed.data;

      try {
        return await toolStep?.run("create-folder", async () => {
          const parentCheck = await validateParentFolder(internalKey, parentId);
          if (!parentCheck.ok) {
            return parentCheck.error;
          }

          const folderId = await convex.mutation(api.system.createFolder, {
            internalKey,
            projectId,
            name,
            parentId: parentCheck.folderId,
          });

          return `Folder "${name}" created with ID: ${folderId}`;
        });
      } catch (error) {
        return `Error creating folder: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
