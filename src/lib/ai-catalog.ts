export type AiProvider = "google" | "anthropic";

export interface AiModelOption {
  id: string;
  label: string;
  provider: AiProvider;
  tier: "fast" | "balanced" | "flagship";
}

export const AI_MODELS: AiModelOption[] = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    provider: "google",
    tier: "fast",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    provider: "google",
    tier: "flagship",
  },
  {
    id: "claude-sonnet-4-20250514",
    label: "Claude Sonnet 4",
    provider: "anthropic",
    tier: "flagship",
  },
  {
    id: "claude-3-5-haiku-20241022",
    label: "Claude 3.5 Haiku",
    provider: "anthropic",
    tier: "fast",
  },
];

export const DEFAULT_AI_MODEL_ID = "gemini-2.5-flash";

export const getModelOption = (modelId?: string): AiModelOption => {
  return (
    AI_MODELS.find((m) => m.id === modelId) ??
    AI_MODELS.find((m) => m.id === DEFAULT_AI_MODEL_ID)!
  );
};
