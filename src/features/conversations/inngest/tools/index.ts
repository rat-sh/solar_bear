import { Id } from "../../../../../convex/_generated/dataModel";
import { createCreateFilesTool } from "./create-files";
import { createCreateFolderTool } from "./create-folder";
import { createDeleteFilesTool } from "./delete-files";
import { createListFilesTool } from "./list-files";
import { createReadFilesTool } from "./read-files";
import { createRenameFileTool } from "./rename-file";
import { createUpdateFileTool } from "./update-file";

export const createProjectFileTools = (options: {
  projectId: Id<"projects">;
  internalKey: string;
}) => [
  createListFilesTool(options),
  createReadFilesTool({ internalKey: options.internalKey }),
  createUpdateFileTool({ internalKey: options.internalKey }),
  createCreateFilesTool(options),
  createCreateFolderTool(options),
  createRenameFileTool({ internalKey: options.internalKey }),
  createDeleteFilesTool({ internalKey: options.internalKey }),
];
