import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import {
  type CodeRunResult,
  RUNNER_PROFILES,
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

function buildUnavailableResult(params: {
  entryPath: string;
  language: RunnerLanguageId;
  reason: string;
}): CodeRunResult {
  const profile = RUNNER_PROFILES[params.language];
  return {
    passed: false,
    exitCode: -1,
    stdout: "",
    stderr:
      `${params.reason}\n` +
      `Start solar_bear_engine (port 8000/8080) and Docker Desktop so ${profile.label} (${profile.image}) runs in an isolated --network=none container.`,
    durationMs: 0,
    timedOut: false,
    image: profile.image,
    language: params.language,
    receiptId: null,
    workspaceHash: null,
    source: "unavailable",
    entryPath: params.entryPath,
    ranAt: new Date().toISOString(),
  };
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

    if (!engineUrl) {
      return NextResponse.json(
        buildUnavailableResult({
          entryPath,
          language,
          reason: "SOLAR_BEAR_ENGINE_URL is not configured.",
        }),
      );
    }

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

      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))) as {
          detail?: string;
        };
        return NextResponse.json(
          buildUnavailableResult({
            entryPath,
            language,
            reason: `Sandbox engine returned HTTP ${response.status}${detail.detail ? `: ${detail.detail}` : ""}.`,
          }),
        );
      }

      const payload = (await response.json()) as EngineRunResponse;
      const passed = payload.status === "passed" && payload.exit_code === 0;
      return NextResponse.json({
        passed,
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
        entryPath,
        ranAt: new Date().toISOString(),
      } satisfies CodeRunResult);
    } catch (err) {
      return NextResponse.json(
        buildUnavailableResult({
          entryPath,
          language,
          reason:
            err instanceof Error
              ? `Sandbox engine unreachable: ${err.message}.`
              : "Sandbox engine unreachable.",
        }),
      );
    }
  } catch (error) {
    console.error("Code runner route error:", error);
    return NextResponse.json(
      { error: "Failed to run code in sandbox" },
      { status: 500 },
    );
  }
}
