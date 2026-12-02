import { create } from "zustand";

import { DEFAULT_AI_MODEL_ID } from "@/lib/ai-catalog";

export interface AttachedCodeSnippet {
  fileName: string;
  code: string;
  startLine?: number;
  endLine?: number;
}

interface AiSettingsStore {
  modelId: string;
  refinePromptEnabled: boolean;
  attachedSnippet: AttachedCodeSnippet | null;
  setModelId: (modelId: string) => void;
  setRefinePromptEnabled: (enabled: boolean) => void;
  attachSnippet: (snippet: AttachedCodeSnippet | null) => void;
}

export const useAiSettingsStore = create<AiSettingsStore>()((set) => ({
  modelId: DEFAULT_AI_MODEL_ID,
  refinePromptEnabled: true,
  attachedSnippet: null,
  setModelId: (modelId) => set({ modelId }),
  setRefinePromptEnabled: (refinePromptEnabled) => set({ refinePromptEnabled }),
  attachSnippet: (attachedSnippet) => set({ attachedSnippet }),
}));
