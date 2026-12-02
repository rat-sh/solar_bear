"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WebContainer } from "@webcontainer/api";

import {
  buildWebContainerFileTree,
  resolvePreviewFilePath,
} from "@/features/preview/utils/file-tree";
import { useFiles } from "@/features/projects/hooks/use-files";

import { Id } from "../../../../convex/_generated/dataModel";

let webcontainerInstance: WebContainer | null = null;
let bootPromise: Promise<WebContainer> | null = null;

async function getWebContainer(): Promise<WebContainer> {
  if (webcontainerInstance) {
    return webcontainerInstance;
  }
  if (!bootPromise) {
    bootPromise = WebContainer.boot({ coep: "credentialless" });
  }
  webcontainerInstance = await bootPromise;
  return webcontainerInstance;
}

function teardownWebContainer() {
  if (webcontainerInstance) {
    webcontainerInstance.teardown();
    webcontainerInstance = null;
  }
  bootPromise = null;
}

function splitCommand(raw: string): [string, string[]] {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return ["npm", ["install"]];
  return [parts[0], parts.slice(1)];
}

interface UseWebContainerProps {
  projectId: Id<"projects">;
  enabled: boolean;
  settings?: {
    installCommand?: string;
    devCommand?: string;
  };
}

export const useWebContainer = ({
  projectId,
  enabled,
  settings,
}: UseWebContainerProps) => {
  const [status, setStatus] = useState<
    "idle" | "booting" | "installing" | "running" | "error"
  >("idle");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restartKey, setRestartKey] = useState(0);
  const [terminalOutput, setTerminalOutput] = useState("");

  const containerRef = useRef<WebContainer | null>(null);
  const hasStartedRef = useRef(false);

  const files = useFiles(projectId);

  useEffect(() => {
    if (!enabled || !files || files.length === 0 || hasStartedRef.current) {
      return;
    }

    hasStartedRef.current = true;
    let cancelled = false;

    const start = async () => {
      await Promise.resolve();
      if (cancelled) return;

      try {
        setStatus("booting");
        setError(null);
        setTerminalOutput("");

        if (typeof window !== "undefined" && !window.crossOriginIsolated) {
          throw new Error(
            "WebContainer requires Cross-Origin Isolation (COOP/COEP headers). Open over localhost or HTTPS.",
          );
        }

        const appendOutput = (chunk: string) => {
          if (!cancelled) {
            setTerminalOutput((prev) => prev + chunk);
          }
        };

        const container = await getWebContainer();
        if (cancelled) return;
        containerRef.current = container;

        const tree = buildWebContainerFileTree(files);
        await container.mount(tree);

        container.on("server-ready", (_port, url) => {
          if (!cancelled) {
            setPreviewUrl(url);
            setStatus("running");
          }
        });

        setStatus("installing");

        const installCmd = settings?.installCommand || "npm install";
        const [installBin, installArgs] = splitCommand(installCmd);
        appendOutput(`$ ${installCmd}\n`);
        const installProcess = await container.spawn(installBin, installArgs);
        installProcess.output.pipeTo(
          new WritableStream({
            write(data) {
              appendOutput(data);
            },
          }),
        );
        const installExitCode = await installProcess.exit;
        if (installExitCode !== 0) {
          throw new Error(`${installCmd} exited with code ${installExitCode}`);
        }

        const devCmd = settings?.devCommand || "npm run dev";
        const [devBin, devArgs] = splitCommand(devCmd);
        appendOutput(`\n$ ${devCmd}\n`);
        const devProcess = await container.spawn(devBin, devArgs);
        devProcess.output.pipeTo(
          new WritableStream({
            write(data) {
              appendOutput(data);
            },
          }),
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Preview failed to start");
          setStatus("error");
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    files,
    restartKey,
    settings?.devCommand,
    settings?.installCommand,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !files || status !== "running") return;

    const filesMap = new Map(files.map((f) => [f._id, f]));
    for (const file of files) {
      if (file.type !== "file" || file.storageId || file.content === undefined) {
        continue;
      }
      const filePath = resolvePreviewFilePath(file, filesMap);
      void container.fs.writeFile(filePath, file.content);
    }
  }, [files, status]);

  const restart = useCallback(() => {
    teardownWebContainer();
    containerRef.current = null;
    hasStartedRef.current = false;
    setStatus("idle");
    setPreviewUrl(null);
    setError(null);
    setRestartKey((k) => k + 1);
  }, []);

  return {
    status,
    previewUrl,
    error,
    restart,
    terminalOutput,
  };
};
