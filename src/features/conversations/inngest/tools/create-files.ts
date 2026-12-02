import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";
import { validateParentFolder } from "./tool-helpers";

const paramsSchema = z.object({
  parentId: z.string(),
  files: z
    .array(
      z.object({
        name: z.string().min(1, "File name cannot be empty"),
        content: z.string(),
      }),
    )
    .min(1, "Provide at least one file to create"),
});

export const createCreateFilesTool = ({
  projectId,
  internalKey,
}: {
  projectId: Id<"projects">;
  internalKey: string;
}) => {
  return createTool({
    name: "createFiles",
    description:
      "Batch-create one or more files in the same folder (pass empty string for root).",
    parameters: z.object({
      parentId: z
        .string()
        .describe("Parent folder ID from listFiles, or empty string for root"),
      files: z
        .array(
          z.object({
            name: z.string().describe("File name including extension"),
            content: z.string().describe("Initial file content"),
          }),
        )
        .describe("Files to create"),
    }),
    handler: async (params, { step: toolStep }) => {
      const parsed = paramsSchema.safeParse(params);
      if (!parsed.success) {
        return `Error: ${parsed.error.issues[0].message}`;
      }

      const { parentId, files } = parsed.data;

      try {
        return await toolStep?.run("create-files", async () => {
          const parentCheck = await validateParentFolder(internalKey, parentId);
          if (!parentCheck.ok) {
            return parentCheck.error;
          }

          const results = await convex.mutation(api.system.createFiles, {
            internalKey,
            projectId,
            parentId: parentCheck.folderId,
            files,
          });

          const created = results.filter((r) => !r.error);
          const failed = results.filter((r) => r.error);

          let response = `Created ${created.length} file(s)`;
          if (created.length > 0) {
            response += `: ${created.map((r) => r.name).join(", ")}`;
          }
          if (failed.length > 0) {
            response += `. Failed: ${failed.map((r) => `${r.name} (${r.error})`).join(", ")}`;
          }
          return response;
        });
      } catch (error) {
        return `Error creating files: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
