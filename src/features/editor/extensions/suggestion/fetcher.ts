import ky from "ky";
import { z } from "zod";

const suggestionRequestSchema = z.object({
  fileName: z.string(),
  code: z.string(),
  currentLine: z.string(),
  previousLines: z.string(),
  textBeforeCursor: z.string(),
  textAfterCursor: z.string(),
  nextLines: z.string(),
  lineNumber: z.number(),
  modelId: z.string().optional(),
});

const suggestionResponseSchema = z.object({
  suggestion: z.string(),
});

export type SuggestionRequest = z.infer<typeof suggestionRequestSchema>;

export const fetchSuggestion = async (
  payload: SuggestionRequest,
  signal: AbortSignal,
): Promise<string | null> => {
  try {
    const validatedPayload = suggestionRequestSchema.parse(payload);

    const response = await ky
      .post("/api/suggestion", {
        json: validatedPayload,
        signal,
        timeout: 10_000,
        retry: 0,
      })
      .json();

    const validatedResponse = suggestionResponseSchema.parse(response);
    return validatedResponse.suggestion || null;
  } catch {
    return null;
  }
};
