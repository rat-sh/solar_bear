import { auth } from "@clerk/nextjs/server";
import { generateText, Output } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveAiSdkModel } from "@/lib/ai-models";

const requestSchema = z.object({
  prompt: z.string().min(1, "Prompt is required"),
  projectFiles: z.array(z.string()).optional().default([]),
  attachedSnippet: z
    .object({
      fileName: z.string(),
      code: z.string(),
      startLine: z.number().optional(),
      endLine: z.number().optional(),
    })
    .nullable()
    .optional(),
  modelId: z.string().optional(),
});

const refinedSpecSchema = z.object({
  clarity: z.enum(["clear", "needs_clarification"]),
  interpretedGoal: z
    .string()
    .describe("A crisp 1-sentence engineering summary of what the user wants."),
  scopeTargets: z
    .array(z.string())
    .describe("Relevant files, folders, or subsystems inferred for the task."),
  assumptions: z
    .array(z.string())
    .describe("Key technical assumptions being made."),
  clarifyingQuestions: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()).min(2).max(4),
      }),
    )
    .max(3)
    .describe("Targeted questions when requirements are underspecified."),
  refinedPrompt: z
    .string()
    .describe(
      "A clear, structured engineering prompt ready for the Solar Bear coding agent.",
    ),
});

export type PromptRefinerSpec = z.infer<typeof refinedSpecSchema> & {
  source: "ai" | "heuristic";
};

function buildHeuristicSpec(
  prompt: string,
  projectFiles: string[],
  attachedSnippet?: { fileName: string; code: string; startLine?: number; endLine?: number } | null,
): PromptRefinerSpec {
  const trimmed = prompt.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const lower = trimmed.toLowerCase();

  const scopeTargets: string[] = [];
  if (attachedSnippet) {
    scopeTargets.push(attachedSnippet.fileName);
  }
  for (const file of projectFiles.slice(0, 40)) {
    const base = file.toLowerCase();
    if (words.some((w) => w.length > 3 && base.includes(w.toLowerCase()))) {
      if (!scopeTargets.includes(file)) scopeTargets.push(file);
    }
  }

  const questions: { question: string; options: string[] }[] = [];

  if (lower.includes("auth") || lower.includes("login")) {
    questions.push({
      question: "Which part of the auth flow should change?",
      options: [
        "UI form / Clerk integration",
        "API route / session verification",
        "Convex ownership checks",
      ],
    });
  } else if (lower.includes("api") || lower.includes("backend")) {
    questions.push({
      question: "What behavior should this backend change prioritize?",
      options: [
        "New endpoint + Zod validation",
        "Bug fix / error handling",
        "Schema or query update",
      ],
    });
  } else if (words.length < 8 && !attachedSnippet) {
    questions.push({
      question: "What outcome should Solar Bear deliver?",
      options: [
        "Create new files / feature",
        "Modify existing file(s)",
        "Explain or review code only",
      ],
    });
  }

  if (words.length < 10) {
    questions.push({
      question: "Should tests or validation checks be included?",
      options: [
        "Yes, include validation & tests",
        "Minimal code change only",
      ],
    });
  }

  const needsClarification = questions.length > 0 && words.length < 12;

  const snippetNote = attachedSnippet
    ? `\nContext file: ${attachedSnippet.fileName}${
        attachedSnippet.startLine
          ? ` (lines ${attachedSnippet.startLine}-${attachedSnippet.endLine ?? attachedSnippet.startLine})`
          : ""
      }`
    : "";

  return {
    clarity: needsClarification ? "needs_clarification" : "clear",
    interpretedGoal: `Execute task: "${trimmed}"${
      scopeTargets.length > 0 ? ` targeting ${scopeTargets.slice(0, 3).join(", ")}` : ""
    }.`,
    scopeTargets:
      scopeTargets.length > 0
        ? scopeTargets.slice(0, 5)
        : ["Inspect project tree via listFiles"],
    assumptions: [
      "Follow existing TypeScript, Tailwind, and Convex conventions in the workspace.",
      attachedSnippet
        ? `Focus on attached snippet from ${attachedSnippet.fileName}.`
        : "Determine exact target files from the project file tree.",
    ],
    clarifyingQuestions: questions.slice(0, 3),
    refinedPrompt: `Goal: ${trimmed}${snippetNote}\nRequirements:\n- Inspect relevant workspace files before editing.\n- Keep changes minimal, type-safe, and consistent with existing architecture.\n- Summarize modified files and verification steps upon completion.`,
    source: "heuristic",
  };
}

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

    const { prompt, projectFiles, attachedSnippet, modelId } = parsed.data;
    const resolved = resolveAiSdkModel(modelId);

    if (!resolved) {
      return NextResponse.json(
        buildHeuristicSpec(prompt, projectFiles, attachedSnippet),
      );
    }

    const fileListText =
      projectFiles.length > 0
        ? projectFiles.slice(0, 80).join("\n")
        : "(empty workspace)";

    const snippetText = attachedSnippet
      ? `<attached_snippet file="${attachedSnippet.fileName}">\n${attachedSnippet.code}\n</attached_snippet>`
      : "";

    const refinerPrompt = `You are Solar Bear's Prompt Refiner Agent.
Before code generation begins, convert the user's raw prompt into a crystal-clear engineering spec and surface any critical ambiguities so tokens are never wasted on misunderstandings.

<user_prompt>${prompt}</user_prompt>
<workspace_files>
${fileListText}
</workspace_files>
${snippetText}

Instructions:
- Set clarity="clear" if the prompt already specifies target, desired behavior, and constraints unambiguously. Otherwise set clarity="needs_clarification".
- Write interpretedGoal as one crisp sentence starting with an action verb.
- List only concrete scopeTargets from workspace_files (or concise subsystem names if creating new files).
- Ask at most 3 high-leverage clarifyingQuestions (only when genuinely needed) with 2-4 concise answer options each.
- Write refinedPrompt as a structured, ready-to-execute instruction for the coding agent.`;

    const { output } = await generateText({
      model: resolved.model,
      output: Output.object({ schema: refinedSpecSchema }),
      prompt: refinerPrompt,
    });

    return NextResponse.json({ ...output, source: "ai" as const });
  } catch (error) {
    console.error("Prompt refiner error:", error);
    return NextResponse.json(
      { error: "Failed to refine prompt" },
      { status: 500 },
    );
  }
}
