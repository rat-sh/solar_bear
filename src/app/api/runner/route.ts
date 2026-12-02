import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import {
  detectAllToolchains,
  runWithLocalToolchain,
  unavailableResult,
} from "@/features/runner/lib/local-toolchain";
import {
  type CodeRunResult,
  type RunnerLanguageId,
} from "@/features/runner/lib/runtime-profiles";

const languageEnum = z.enum([
  "python",
  "cpp",
  "c",
  "java",
  "javascript",
  "typescript",
  "postgres",
  "mysql",
  "sqlite",
]);

const runRequestSchema = z.object({
  projectId: z.string().min(1).max(128),
  entryPath: z.string().min(1).max(512),
  files: z
    .array(
      z.object({
        path: z.string().min(1),
        content: z.string(),
      }),
    )
    .max(500),
  language: languageEnum,
  stdin: z.string().max(65_536).optional().default(""),
  timeoutSeconds: z.number().int().min(1).max(120).optional(),
});

interface EngineRunResponse {
  receipt_id: string;
  status: string;
  language: RunnerLanguageId;
  image: string;
  workspace_hash: string;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  duration_ms: number | null;
  timed_out: boolean;
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const engineUrl =
    process.env.SOLAR_BEAR_ENGINE_URL?.trim().replace(/\/+$/, "") || null;
  return NextResponse.json({
    dockerEngineConfigured: Boolean(engineUrl),
    dockerEngineUrl: engineUrl,
    toolchains: detectAllToolchains(),
  });
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = runRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid runner payload" },
        { status: 400 },
      );
    }

    const { projectId, entryPath, files, language, stdin, timeoutSeconds } =
      parsed.data;
    const engineUrl = process.env.SOLAR_BEAR_ENGINE_URL?.trim().replace(
      /\/+$/,
      "",
    );
    const engineToken =
      process.env.SOLAR_BEAR_ENGINE_TOKEN?.trim() || "dev-solar-bear-token";

    if (engineUrl) {
      try {
        const response = await fetch(`${engineUrl}/v1/sandbox/run`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${engineToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            project_id: projectId,
            entry_path: entryPath,
            files,
            language,
            stdin,
            timeout_seconds: timeoutSeconds,
          }),
          signal: AbortSignal.timeout(45_000),
        });

        if (response.ok) {
          const payload = (await response.json()) as EngineRunResponse;
          // If Docker daemon inside engine is stopped (exit_code === -1), fall through to host toolchain
          if (payload.exit_code !== -1) {
            return NextResponse.json({
              passed: payload.status === "passed" && payload.exit_code === 0,
              exitCode: payload.exit_code,
              stdout: payload.stdout,
              stderr: payload.stderr,
              durationMs: payload.duration_ms,
              timedOut: payload.timed_out,
              image: payload.image,
              language: payload.language ?? language,
              receiptId: payload.receipt_id,
              workspaceHash: payload.workspace_hash,
              source: "docker-sandbox",
              resolvedPath: `${engineUrl}/v1/sandbox/run`,
              entryPath,
              ranAt: new Date().toISOString(),
            } satisfies CodeRunResult);
          }
        }
      } catch {
        // Fall through cleanly to local JDK/Python/GCC/Node toolchain runner in dev
      }
    }

    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        unavailableResult(
          entryPath,
          language,
          "Host toolchain execution is disabled in production; configure SOLAR_BEAR_ENGINE_URL with Docker Sandbox.",
        ),
      );
    }

    const localResult = await runWithLocalToolchain({
      entryPath,
      files,
      language,
      stdin,
    });
    return NextResponse.json(localResult);
  } catch (error) {
    console.error("Code runner route error:", error);
    return NextResponse.json(
      { error: "Failed to run code" },
      { status: 500 },
    );
  }
}
