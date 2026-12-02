"use client";

import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  EraserIcon,
  Loader2Icon,
  PlayIcon,
  TerminalSquareIcon,
  XIcon,
} from "lucide-react";

import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { useCodeRunner } from "../hooks/use-code-runner";
import { RUNNER_PROFILES } from "../lib/runtime-profiles";
import { useRunnerStore } from "../store/use-runner-store";

export const RunnerConsole = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const { activeProfile, isRunning, runActiveFile } = useCodeRunner(projectId);
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const stdin = useRunnerStore((s) => s.stdin);
  const activeTab = useRunnerStore((s) => s.activeTab);
  const lastResult = useRunnerStore((s) => s.lastResult);
  const history = useRunnerStore((s) => s.history);
  const setStdin = useRunnerStore((s) => s.setStdin);
  const setActiveTab = useRunnerStore((s) => s.setActiveTab);
  const clearOutput = useRunnerStore((s) => s.clearOutput);

  return (
    <div className="h-full flex flex-col bg-sidebar/60 border-t text-foreground">
      {/* Console Tab Header */}
      <div className="h-8 px-2 border-b flex items-center justify-between gap-2 shrink-0 bg-sidebar">
        <div className="flex items-center gap-1">
          <TerminalSquareIcon className="size-3.5 text-muted-foreground mr-1" />
          {(["output", "stdin", "history"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-2.5 h-6 rounded text-[11px] font-medium cursor-pointer transition-colors",
                activeTab === tab
                  ? "bg-background text-foreground border border-border/60"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
              )}
            >
              {tab === "output"
                ? "Output"
                : tab === "stdin"
                  ? `Input (stdin)${stdin.trim() ? " *" : ""}`
                  : `History (${history.length})`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {activeProfile && (
            <span className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">
              {activeProfile.label}
            </span>
          )}
          <button
            type="button"
            onClick={() => void runActiveFile()}
            disabled={isRunning || !activeProfile}
            className="flex items-center gap-1 h-6 px-2 rounded bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-medium cursor-pointer transition-colors"
            title="Run active file (F5)"
          >
            {isRunning ? (
              <Loader2Icon className="size-3 animate-spin" />
            ) : (
              <PlayIcon className="size-3" />
            )}
            <span>Run</span>
          </button>
          <button
            type="button"
            onClick={clearOutput}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            title="Clear output"
          >
            <EraserIcon className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTerminalOpen(false)}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            title="Hide terminal (Ctrl+`)"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3 font-mono text-xs">
        {activeTab === "stdin" && (
          <div className="h-full flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-sans">
              <span>
                Standard input passed automatically to C, C++, Java, Python, and
                Node runs.
              </span>
              {stdin && (
                <button
                  type="button"
                  onClick={() => setStdin("")}
                  className="text-[11px] hover:text-foreground underline cursor-pointer"
                >
                  Clear input
                </button>
              )}
            </div>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder={"Example DSA input:\n4 9\n2 7 11 15"}
              className="flex-1 w-full resize-none rounded border bg-background p-2 font-mono text-xs outline-none focus:border-ring"
            />
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-1.5 font-sans">
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No execution runs recorded in this session yet.
              </p>
            ) : (
              history.map((item, idx) => (
                <button
                  key={`${item.ranAt}-${idx}`}
                  type="button"
                  onClick={() => {
                    useRunnerStore.setState({
                      lastResult: item,
                      activeTab: "output",
                    });
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border bg-background/60 hover:bg-accent/40 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {item.passed ? (
                      <CheckCircle2Icon className="size-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircleIcon className="size-3.5 text-rose-400 shrink-0" />
                    )}
                    <span className="text-xs font-mono truncate">
                      {item.entryPath}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                      {RUNNER_PROFILES[item.language].shortLabel}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    exit={item.exitCode ?? "-"} · {item.durationMs ?? 0}ms
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === "output" && (
          <div className="space-y-2.5">
            {isRunning && (
              <div className="flex items-center gap-2 text-sky-300 font-sans">
                <Loader2Icon className="size-3.5 animate-spin" />
                <span>
                  Executing {activeProfile?.label ?? "code"} inside isolated
                  sandbox...
                </span>
              </div>
            )}

            {!isRunning && !lastResult && (
              <div className="text-muted-foreground font-sans space-y-1">
                <p>
                  Press <kbd className="px-1 py-0.5 rounded bg-muted">F5</kbd>{" "}
                  or click <strong>Run</strong> to compile/execute the active
                  DSA or SQL file using predefined container profiles.
                </p>
                <p className="text-[11px]">
                  Any compiler errors, runtime tracebacks, or SQL errors will
                  appear here automatically.
                </p>
              </div>
            )}

            {lastResult && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 pb-1.5 border-b border-border/50 font-sans text-[11px]">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-medium",
                      lastResult.passed
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-rose-500/15 text-rose-300 border-rose-500/30",
                    )}
                  >
                    {lastResult.passed ? (
                      <CheckCircle2Icon className="size-3" />
                    ) : (
                      <AlertCircleIcon className="size-3" />
                    )}
                    {lastResult.passed
                      ? "Passed"
                      : lastResult.timedOut
                        ? "Timed Out"
                        : "Error"}
                  </span>
                  <span className="text-muted-foreground font-mono">
                    {lastResult.entryPath}
                  </span>
                  <span className="text-muted-foreground">
                    · {RUNNER_PROFILES[lastResult.language].label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <ClockIcon className="size-3" />
                    {lastResult.durationMs ?? 0}ms
                  </span>
                  <span className="text-muted-foreground">
                    · exit {lastResult.exitCode ?? "-"}
                  </span>
                  {lastResult.receiptId && (
                    <span className="text-muted-foreground font-mono ml-auto">
                      receipt:{lastResult.receiptId.slice(0, 10)}
                    </span>
                  )}
                </div>

                {lastResult.resolvedPath && (
                  <div className="text-[11px] font-mono text-muted-foreground bg-background/50 px-2 py-1 rounded border border-border/50 truncate">
                    Runtime path: {lastResult.resolvedPath}
                  </div>
                )}

                {lastResult.stdout && (
                  <pre className="whitespace-pre-wrap text-foreground leading-relaxed">
                    {lastResult.stdout}
                  </pre>
                )}

                {lastResult.stderr && (
                  <pre className="whitespace-pre-wrap rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-300 leading-relaxed">
                    {lastResult.stderr}
                  </pre>
                )}

                {!lastResult.stdout && !lastResult.stderr && (
                  <p className="text-muted-foreground italic">
                    Process finished with no output.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
