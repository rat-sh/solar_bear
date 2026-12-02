import { auth } from "@clerk/nextjs/server";
import { generateText, Output } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveAiSdkModel } from "@/lib/ai-models";

const requestSchema = z.object({
  fileName: z.string(),
  code: z.string().min(1),
  currentLine: z.string(),
  previousLines: z.string().optional().default(""),
  textBeforeCursor: z.string(),
  textAfterCursor: z.string(),
  nextLines: z.string().optional().default(""),
  lineNumber: z.number(),
  modelId: z.string().optional(),
});

const suggestionSchema = z.object({
  suggestion: z
    .string()
    .describe(
      "Code to insert immediately at the cursor, or empty string if no completion is appropriate.",
    ),
});

const SUGGESTION_PROMPT = `You are an inline code completion assistant inside Solar Bear IDE.

<context>
<file_name>{fileName}</file_name>
<previous_lines>
{previousLines}
</previous_lines>
<current_line number="{lineNumber}">{currentLine}</current_line>
<before_cursor>{textBeforeCursor}</before_cursor>
<after_cursor>{textAfterCursor}</after_cursor>
<next_lines>
{nextLines}
</next_lines>
<full_code>
{code}
</full_code>
</context>

<instructions>
Follow these rules strictly:
1. If next_lines already continues from the cursor or completes the block, return "".
2. If before_cursor already ends a complete statement (;, }, )), return "".
3. Otherwise suggest only the suffix to insert right after the cursor — never repeat text before or after the cursor.
</instructions>`;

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

    const {
      fileName,
      code,
      currentLine,
      previousLines,
      textBeforeCursor,
      textAfterCursor,
      nextLines,
      lineNumber,
      modelId,
    } = parsed.data;

    const resolved = resolveAiSdkModel(modelId);
    if (!resolved) {
      return NextResponse.json({ suggestion: "" });
    }

    const prompt = SUGGESTION_PROMPT.replace("{fileName}", fileName)
      .replace("{code}", code)
      .replace("{currentLine}", currentLine)
      .replace("{previousLines}", previousLines)
      .replace("{textBeforeCursor}", textBeforeCursor)
      .replace("{textAfterCursor}", textAfterCursor)
      .replace("{nextLines}", nextLines)
      .replace("{lineNumber}", lineNumber.toString());

    const { output } = await generateText({
      model: resolved.model,
      output: Output.object({ schema: suggestionSchema }),
      prompt,
    });

    return NextResponse.json({ suggestion: output.suggestion });
  } catch (error) {
    console.error("Suggestion error:", error);
    return NextResponse.json(
      { error: "Failed to generate suggestion" },
      { status: 500 },
    );
  }
}
