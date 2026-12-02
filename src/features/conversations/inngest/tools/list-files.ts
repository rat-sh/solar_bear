import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

import { convex } from "@/lib/convex-client";

import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";

export const createListFilesTool = ({
  projectId,
  internalKey,
}: {
  projectId: Id<"projects">;
  internalKey: string;
}) => {
  return createTool({
    name: "listFiles",
    description:
      "List all files and folders in the project with their IDs, names, types, and parentId (null at root).",
    parameters: z.object({}),
    handler: async (_, { step: toolStep }) => {
      try {
        return await toolStep?.run("list-files", async () => {
          const files = await convex.query(api.system.getProjectFiles, {
            internalKey,
            projectId,
          });

          const sorted = [...files].sort((a, b) => {
            if (a.type !== b.type) {
              return a.type === "folder" ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
          });

          return JSON.stringify(
            sorted.map((f) => ({
              id: f._id,
              name: f.name,
              type: f.type,
              parentId: f.parentId ?? null,
            })),
          );
        });
      } catch (error) {
        return `Error listing files: ${error instanceof Error ? error.message : "Unknown error"}`;
      }
    },
  });
};
