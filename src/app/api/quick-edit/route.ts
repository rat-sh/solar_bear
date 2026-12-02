import { auth } from "@clerk/nextjs/server";
import { generateText, Output } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveAiSdkModel } from "@/lib/ai-models";

const requestSchema = z.object({
  fileName: z.string().optional().default(""),
  selectedCode: z.string().min(1, "Selected code is required"),
  fullCode: z.string().optional().default(""),
  instruction: z.string().min(1, "Instruction is required"),
  modelId: z.string().optional(),
});

const quickEditSchema = z.object({
  editedCode: z
    .string()
    .describe("The updated replacement for the selected code block."),
});

const QUICK_EDIT_PROMPT = `You are a precision code editing assistant inside Solar Bear IDE.

<context>
<file_name>{fileName}</file_name>
<selected_code>
{selectedCode}
</selected_code>
<full_code>
{fullCode}
</full_code>
</context>

<instruction>
{instruction}
</instruction>

<rules>
- Return ONLY the replacement code for selected_code.
- Preserve indentation and surrounding code style.
- Do not wrap output in markdown fences.
- If the instruction cannot be safely applied, return selected_code unchanged.
</rules>`;

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
        { status: 400 },
      );
    }

    const { fileName, selectedCode, fullCode, instruction, modelId } =
      parsed.data;

    const resolved = resolveAiSdkModel(modelId);
    if (!resolved) {
      return NextResponse.json(
        {
          error:
            "Configure GOOGLE_GENERATIVE_AI_API_KEY or ANTHROPIC_API_KEY in .env.local to use Quick Edit.",
        },
        { status: 503 },
      );
    }

    const prompt = QUICK_EDIT_PROMPT.replace("{fileName}", fileName)
      .replace("{selectedCode}", selectedCode)
      .replace("{fullCode}", fullCode)
      .replace("{instruction}", instruction);

    const { output } = await generateText({
      model: resolved.model,
      output: Output.object({ schema: quickEditSchema }),
      prompt,
    });

    return NextResponse.json({ editedCode: output.editedCode });
  } catch (error) {
    console.error("Quick edit error:", error);
    return NextResponse.json(
      { error: "Failed to generate quick edit" },
      { status: 500 },
    );
  }
}
