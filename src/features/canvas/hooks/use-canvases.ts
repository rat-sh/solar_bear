import { useMutation, useQuery } from "convex/react";

import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";

export const useCanvases = (projectId: Id<"projects">) => {
  return useQuery(api.canvases.getByProject, { projectId });
};

export const useGetOrCreateCanvas = () => {
  return useMutation(api.canvases.getOrCreate);
};

export const useSaveCanvas = () => {
  return useMutation(api.canvases.save);
};
