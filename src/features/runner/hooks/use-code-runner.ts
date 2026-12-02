"use client";

import { useCallback } from "react";
import { toast } from "sonner";

import { useEditor } from "@/features/editor/hooks/use-editor";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import { buildWorkspacePathIndex } from "@/features/intelligence/lib/fallback-graph";
import { useFile, useFiles } from "@/features/projects/hooks/use-files";

import { Id } from "../../../../convex/_generated/dataModel";
import {
  type CodeRunResult,
  detectRunnerLanguage,
  RUNNER_PROFILES,
} from "../lib/runtime-profiles";
import { useRunnerStore } from "../store/use-runner-store";

export const useCodeRunner = (projectId: Id<"projects">) => {
  const files = useFiles(projectId);
  const { activeTabId } = useEditor(projectId);
  const activeFile = useFile(activeTabId);

  const sqlDialect = useEditorPreferences((s) => s.sqlDialect);
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const stdin = useRunnerStore((s) => s.stdin);
  const isRunning = useRunnerStore((s) => s.isRunning);
  const setIsRunning = useRunnerStore((s) => s.setIsRunning);
  const recordResult = useRunnerStore((s) => s.recordResult);

  const detectedLanguage = activeFile?.name
    ? detectRunnerLanguage(activeFile.name, sqlDialect)
    : null;

  const activeProfile = detectedLanguage
    ? RUNNER_PROFILES[detectedLanguage]
    : null;

  const runActiveFile = useCallback(async () => {
    if (!activeFile || !activeTabId || !files) {
      toast.info("Open a source file first to run it.");
      return;
    }

    const lang = detectRunnerLanguage(activeFile.name, sqlDialect);
    if (!lang) {
      toast.error(
        `No predefined runner for "${activeFile.name}". Supported: C, C++, Java, Python, JS/TS, SQL.`,
      );
      return;
    }

    const index = buildWorkspacePathIndex(files);
    const entryPath = index.pathById.get(activeTabId) ?? activeFile.name;

    setTerminalOpen(true);
    setIsRunning(true);

    try {
      const response = await fetch("/api/runner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          entryPath,
          files: index.snapshots,
          language: lang,
          stdin,
        }),
      });

      const data = (await response.json()) as CodeRunResult & { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? `Runner failed with HTTP ${response.status}`);
      }

      recordResult(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Execution error";
      toast.error(msg);
      recordResult({
        passed: false,
        exitCode: 1,
        stdout: "",
        stderr: msg,
        durationMs: 0,
        timedOut: false,
        image: RUNNER_PROFILES[lang].image,
        language: lang,
        receiptId: null,
        workspaceHash: null,
        source: "unavailable",
        entryPath,
        ranAt: new Date().toISOString(),
      });
    } finally {
      setIsRunning(false);
    }
  }, [
    activeFile,
    activeTabId,
    files,
    projectId,
    recordResult,
    setIsRunning,
    setTerminalOpen,
    sqlDialect,
    stdin,
  ]);

  return {
    activeFile,
    detectedLanguage,
    activeProfile,
    isRunning,
    runActiveFile,
  };
};
