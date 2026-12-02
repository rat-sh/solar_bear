import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import {
  analyzeLocalBlastRadius,
  type CallerItem,
  type ImpactItem,
  type IntelligenceReport,
  type SearchItem,
  type SymbolCallersGroup,
} from "@/features/intelligence/lib/fallback-graph";

const requestSchema = z.object({
  projectId: z.string().min(1),
  activePath: z.string().min(1),
  files: z
    .array(
      z.object({
        path: z.string().min(1),
        content: z.string(),
      }),
    )
    .max(500),
  query: z.string().optional().default(""),
  hops: z.number().int().min(1).max(12).optional().default(6),
});

async function fetchEngineJson<T>(
  baseUrl: string,
  token: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) {
    throw new Error(`Engine returned HTTP ${response.status} for ${path}`);
  }
  return (await response.json()) as T;
}

async function queryRemoteEngine(params: {
  baseUrl: string;
  token: string;
  projectId: string;
  activePath: string;
  files: { path: string; content: string }[];
  query: string;
  hops: number;
}): Promise<IntelligenceReport> {
  const baseUrl = params.baseUrl.replace(/\/+$/, "");
  const projectParam = encodeURIComponent(params.projectId);
  const pathParam = encodeURIComponent(params.activePath);

  await fetchEngineJson(baseUrl, params.token, "/v1/index/snapshot", {
    method: "POST",
    body: JSON.stringify({
      project_id: params.projectId,
      files: params.files,
    }),
  });

  const [impactPayload, definesPayload, searchPayload] = await Promise.all([
    fetchEngineJson<{ results?: ImpactItem[] }>(
      baseUrl,
      params.token,
      `/v1/impact?project_id=${projectParam}&path=${pathParam}&hops=${params.hops}&limit=200`,
    ).catch(() => ({ results: [] as ImpactItem[] })),
    fetchEngineJson<{
      results?: { id: string; kind: string; name: string; line?: number | null }[];
    }>(
      baseUrl,
      params.token,
      `/v1/defines?project_id=${projectParam}&path=${pathParam}&limit=20`,
    ).catch(() => ({ results: [] })),
    params.query.trim()
      ? fetchEngineJson<{ results?: SearchItem[] }>(
          baseUrl,
          params.token,
          `/v1/search?project_id=${projectParam}&q=${encodeURIComponent(params.query.trim())}&limit=30`,
        ).catch(() => ({ results: [] as SearchItem[] }))
      : Promise.resolve({ results: [] as SearchItem[] }),
  ]);

  const definedList = definesPayload.results ?? [];
  const symbols: SymbolCallersGroup[] = await Promise.all(
    definedList.slice(0, 8).map(async (sym) => {
      const callersResp = await fetchEngineJson<{ results?: CallerItem[] }>(
        baseUrl,
        params.token,
        `/v1/callers?project_id=${projectParam}&ref=${encodeURIComponent(sym.id)}&limit=25`,
      ).catch(() => ({ results: [] as CallerItem[] }));
      return {
        id: sym.id,
        kind: sym.kind,
        name: sym.name,
        line: sym.line ?? null,
        callers: callersResp.results ?? [],
      };
    }),
  );

  const impact = impactPayload.results ?? [];
  const maxHop = impact.reduce((acc, item) => Math.max(acc, item.distance), 0);
  const totalCallers = symbols.reduce((acc, group) => acc + group.callers.length, 0);

  return {
    engine: "python-fastapi",
    activePath: params.activePath,
    impact,
    symbols,
    searchResults: searchPayload.results ?? [],
    stats: {
      indexedFiles: params.files.length,
      impactCount: impact.length,
      maxHop,
      totalCallers,
    },
  };
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await request.json();
    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid intelligence request payload" },
        { status: 400 },
      );
    }

    const { projectId, activePath, files, query, hops } = parsed.data;
    const engineUrl = process.env.SOLAR_BEAR_ENGINE_URL?.trim();
    const engineToken =
      process.env.SOLAR_BEAR_ENGINE_TOKEN?.trim() || "dev-solar-bear-token";

    if (engineUrl) {
      try {
        const remote = await queryRemoteEngine({
          baseUrl: engineUrl,
          token: engineToken,
          projectId,
          activePath,
          files,
          query,
          hops,
        });
        return NextResponse.json(remote);
      } catch (err) {
        const fallback = analyzeLocalBlastRadius({ files, activePath, query, hops });
        return NextResponse.json({
          ...fallback,
          engineNote:
            err instanceof Error
              ? `Remote engine unreachable (${err.message}); using built-in graph.`
              : "Remote engine unreachable; using built-in graph.",
        } satisfies IntelligenceReport);
      }
    }

    const localReport = analyzeLocalBlastRadius({ files, activePath, query, hops });
    return NextResponse.json(localReport);
  } catch (error) {
    console.error("Intelligence route error:", error);
    return NextResponse.json(
      { error: "Failed to compute code intelligence report" },
      { status: 500 },
    );
  }
}
