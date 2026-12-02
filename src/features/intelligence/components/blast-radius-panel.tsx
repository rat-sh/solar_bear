"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  FileCode2Icon,
  GitBranchIcon,
  RadarIcon,
  RefreshCwIcon,
  SearchIcon,
} from "lucide-react";

import { useEditor } from "@/features/editor/hooks/use-editor";
import { useFiles } from "@/features/projects/hooks/use-files";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import {
  analyzeLocalBlastRadius,
  buildWorkspacePathIndex,
  type IntelligenceReport,
} from "../lib/fallback-graph";

function hopBadgeClass(distance: number): string {
  if (distance === 1) {
    return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  }
  if (distance === 2) {
    return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  }
  return "bg-sky-500/15 text-sky-300 border-sky-500/30";
}

function tierBadgeClass(tier?: string | null): string {
  if (tier === "proven") {
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  }
  return "bg-amber-500/15 text-amber-300 border-amber-500/30";
}

export const BlastRadiusPanel = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const files = useFiles(projectId);
  const { activeTabId, openFile } = useEditor(projectId);
  const [searchQuery, setSearchQuery] = useState("");
  const [hops, setHops] = useState(6);
  const [remoteReport, setRemoteReport] = useState<IntelligenceReport | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const workspace = useMemo(() => {
    if (!files) {
      return {
        snapshots: [],
        pathById: new Map<string, string>(),
        idByPath: new Map<string, string>(),
      };
    }
    return buildWorkspacePathIndex(files);
  }, [files]);

  const activePath = activeTabId ? workspace.pathById.get(activeTabId) ?? null : null;

  const localFallbackReport = useMemo(() => {
    if (!activePath || workspace.snapshots.length === 0) return null;
    return analyzeLocalBlastRadius({
      files: workspace.snapshots,
      activePath,
      query: searchQuery,
      hops,
    });
  }, [activePath, hops, searchQuery, workspace.snapshots]);

  useEffect(() => {
    if (!activePath || workspace.snapshots.length === 0) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setIsSyncing(true);
        const response = await fetch("/api/intelligence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            projectId,
            activePath,
            files: workspace.snapshots,
            query: searchQuery,
            hops,
          }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as IntelligenceReport;
        if (!controller.signal.aborted) {
          setRemoteReport(data);
        }
      } catch {
        // Keep instant local fallback report if offline/aborted
      } finally {
        if (!controller.signal.aborted) {
          setIsSyncing(false);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activePath, hops, projectId, refreshNonce, searchQuery, workspace.snapshots]);

  const report =
    remoteReport && remoteReport.activePath === activePath
      ? remoteReport
      : localFallbackReport;

  const openTargetPath = useCallback(
    (targetPath: string | null) => {
      if (!targetPath) return;
      const fileId = workspace.idByPath.get(targetPath);
      if (fileId) {
        openFile(fileId as Id<"files">, { pinned: true });
      }
    },
    [openFile, workspace.idByPath],
  );

  if (!files) {
    return (
      <div className="h-full flex items-center justify-center p-4 text-xs text-muted-foreground">
        Loading workspace graph...
      </div>
    );
  }

  if (!activePath || !report) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-sidebar/30">
        <RadarIcon className="size-7 text-muted-foreground/60" />
        <p className="text-xs font-medium text-foreground">No active file selected</p>
        <p className="text-[11px] text-muted-foreground max-w-[240px]">
          Open any file in CodeMirror to inspect its transitive blast radius,
          symbol callers, and dependency depth.
        </p>
      </div>
    );
  }

  const isPythonEngine = report.engine === "python-fastapi";

  return (
    <div className="h-full flex flex-col bg-sidebar/30 text-foreground overflow-hidden">
      {/* Toolbar */}
      <div className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <RadarIcon className="size-3.5 text-amber-400 shrink-0" />
          <span className="text-xs font-medium truncate">{activePath}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            title={
              report.engineNote ??
              (isPythonEngine
                ? "Powered by solar_bear_engine (Python AST + Tree-sitter)"
                : "Powered by built-in TypeScript dependency graph")
            }
            className={cn(
              "text-[10px] px-1.5 py-0.5 rounded border font-medium",
              isPythonEngine
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-muted text-muted-foreground border-border",
            )}
          >
            {isPythonEngine ? "Python Engine" : "Local Graph"}
          </span>
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            title="Re-index snapshot and refresh impact"
            className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <RefreshCwIcon className={cn("size-3.5", isSyncing && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Metrics + Hop filter + Search */}
      <div className="p-3 border-b space-y-2.5 shrink-0">
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded border bg-background/60 px-2 py-1.5">
            <div className="text-[10px] text-muted-foreground">Impacted</div>
            <div className="text-sm font-semibold tabular-nums">
              {report.stats.impactCount}
            </div>
          </div>
          <div className="rounded border bg-background/60 px-2 py-1.5">
            <div className="text-[10px] text-muted-foreground">Max Hop</div>
            <div className="text-sm font-semibold tabular-nums">
              {report.stats.maxHop}
            </div>
          </div>
          <div className="rounded border bg-background/60 px-2 py-1.5">
            <div className="text-[10px] text-muted-foreground">Callers</div>
            <div className="text-sm font-semibold tabular-nums">
              {report.stats.totalCallers}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="size-3 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbols or files..."
              className="w-full h-7 pl-7 pr-2 rounded border bg-background text-xs outline-none focus:border-ring"
            />
          </div>
          <select
            aria-label="Maximum traversal hops"
            value={hops}
            onChange={(e) => setHops(Number(e.target.value))}
            className="h-7 px-1.5 rounded border bg-background text-[11px] text-muted-foreground outline-none"
          >
            <option value={2}>2 hops</option>
            <option value={4}>4 hops</option>
            <option value={6}>6 hops</option>
            <option value={10}>10 hops</option>
          </select>
        </div>
      </div>

      {/* Scrollable Results */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {searchQuery.trim() && (
          <section className="space-y-1.5">
            <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              Symbol Search ({report.searchResults.length})
            </div>
            {report.searchResults.length === 0 ? (
              <p className="text-xs text-muted-foreground py-1">
                No symbols or files matched &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <div className="space-y-1">
                {report.searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openTargetPath(item.path)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded border bg-background/50 hover:bg-accent/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.name}</div>
                      {item.path && (
                        <div className="text-[10px] text-muted-foreground truncate">
                          {item.path}
                          {item.line ? `:${item.line}` : ""}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                      {item.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Transitive Impact Section */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              <AlertTriangleIcon className="size-3 text-amber-400" />
              Transitive Blast Radius
            </span>
            <span className="text-[10px] text-muted-foreground">
              {report.stats.indexedFiles} indexed
            </span>
          </div>

          {report.impact.length === 0 ? (
            <div className="rounded border border-dashed p-3 text-xs text-muted-foreground">
              No workspace files currently import <code className="text-foreground">{activePath}</code>.
            </div>
          ) : (
            <div className="space-y-1">
              {report.impact.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openTargetPath(item.path)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded border bg-background/50 hover:bg-accent/40 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileCode2Icon className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="text-xs truncate">{item.path ?? item.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        "text-[10px] px-1.5 py-0.5 rounded border font-medium tabular-nums",
                        hopBadgeClass(item.distance),
                      )}
                    >
                      {item.distance} {item.distance === 1 ? "hop" : "hops"}
                    </span>
                    <ArrowUpRightIcon className="size-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Defined Symbols & Callers */}
        <section className="space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1">
            <GitBranchIcon className="size-3 text-sky-400" />
            Symbols & Callers ({report.symbols.length})
          </div>

          {report.symbols.length === 0 ? (
            <div className="rounded border border-dashed p-3 text-xs text-muted-foreground">
              No top-level functions, classes, or types detected in this file.
            </div>
          ) : (
            <div className="space-y-2">
              {report.symbols.map((sym) => (
                <div key={sym.id} className="rounded border bg-background/40 p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium font-mono truncate">
                      {sym.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                      {sym.kind}
                      {sym.line ? ` L${sym.line}` : ""}
                    </span>
                  </div>

                  {sym.callers.length === 0 ? (
                    <div className="text-[11px] text-muted-foreground">
                      No external callers detected
                    </div>
                  ) : (
                    <div className="space-y-1 pl-2 border-l">
                      {sym.callers.map((caller) => (
                        <button
                          key={`${sym.id}-${caller.id}-${caller.line ?? 0}`}
                          type="button"
                          onClick={() => openTargetPath(caller.path)}
                          className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded hover:bg-accent/40 text-left transition-colors cursor-pointer"
                        >
                          <span className="text-[11px] text-foreground/90 truncate">
                            {caller.path ?? caller.name}
                            {caller.line ? `:${caller.line}` : ""}
                          </span>
                          {caller.tier && (
                            <span
                              className={cn(
                                "text-[10px] px-1 py-0.25 rounded border shrink-0",
                                tierBadgeClass(caller.tier),
                              )}
                            >
                              {caller.tier}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
