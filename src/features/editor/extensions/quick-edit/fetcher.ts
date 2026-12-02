import ky, { HTTPError } from "ky";
import { toast } from "sonner";
import { z } from "zod";

const editRequestSchema = z.object({
  fileName: z.string().optional(),
  selectedCode: z.string(),
  fullCode: z.string(),
  instruction: z.string(),
  modelId: z.string().optional(),
});

const editResponseSchema = z.object({
  editedCode: z.string(),
});

export type QuickEditRequest = z.infer<typeof editRequestSchema>;

export const fetchQuickEdit = async (
  payload: QuickEditRequest,
  signal: AbortSignal,
): Promise<string | null> => {
  try {
    const validatedPayload = editRequestSchema.parse(payload);

    const response = await ky
      .post("/api/quick-edit", {
        json: validatedPayload,
        signal,
        timeout: 30_000,
        retry: 0,
      })
      .json();

    const validatedResponse = editResponseSchema.parse(response);
    return validatedResponse.editedCode || null;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return null;
    }

    if (error instanceof HTTPError) {
      try {
        const body = (await error.response.json()) as { error?: string };
        toast.error(body.error ?? "Quick edit failed");
        return null;
      } catch {
        // Fall through to generic toast
      }
    }

    toast.error("Failed to generate AI quick edit");
    return null;
  }
};
