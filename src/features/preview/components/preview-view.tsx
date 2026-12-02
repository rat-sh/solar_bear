"use client";

import { useState } from "react";
import {
  AlertTriangleIcon,
  Loader2Icon,
  RefreshCwIcon,
  TerminalSquareIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { useWebContainer } from "@/features/preview/hooks/use-webcontainer";
import { useProject } from "@/features/projects/hooks/use-projects";

import { Id } from "../../../../convex/_generated/dataModel";
import { PreviewSettingsPopover } from "./preview-settings-popover";
import { PreviewTerminal } from "./preview-terminal";

export const PreviewView = ({
  projectId,
  enabled = true,
}: {
  projectId: Id<"projects">;
  enabled?: boolean;
}) => {
  const project = useProject(projectId);
  const [showTerminal, setShowTerminal] = useState(true);

  const { status, previewUrl, error, restart, terminalOutput } =
    useWebContainer({
      projectId,
      enabled,
      settings: project?.settings,
    });

  const isLoading = status === "booting" || status === "installing";

  return (
    <div className="h-full flex flex-col bg-background">
      <div className="h-8.5 flex items-center border-b bg-sidebar shrink-0">
        <Button
          size="sm"
          variant="ghost"
          className="h-full rounded-none"
          disabled={isLoading}
          onClick={restart}
          title="Restart WebContainer preview"
        >
          <RefreshCwIcon className="size-3.5" />
        </Button>

        <div className="flex-1 h-full flex items-center px-3 bg-background border-x text-xs text-muted-foreground truncate font-mono">
          {isLoading && (
            <div className="flex items-center gap-1.5">
              <Loader2Icon className="size-3 animate-spin" />
              <span>
                {status === "booting"
                  ? "Booting WebContainer..."
                  : "Installing dependencies..."}
              </span>
            </div>
          )}
          {previewUrl && <span className="truncate">{previewUrl}</span>}
          {!isLoading && !previewUrl && !error && (
            <span>Ready to preview</span>
          )}
        </div>

        <Button
          size="sm"
          variant="ghost"
          className="h-full rounded-none"
          title="Toggle terminal output"
          onClick={() => setShowTerminal((value) => !value)}
        >
          <TerminalSquareIcon className="size-3.5" />
        </Button>

        <PreviewSettingsPopover
          projectId={projectId}
          initialValues={project?.settings}
          onSave={restart}
        />
      </div>

      <div className="flex-1 min-h-0">
        <ResizablePanelGroup orientation="vertical" className="h-full">
          <ResizablePanel minSize={140}>
            {error && (
              <div className="size-full flex items-center justify-center p-6 text-muted-foreground">
                <div className="flex flex-col items-center gap-2 max-w-md mx-auto text-center">
                  <AlertTriangleIcon className="size-6 text-amber-400" />
                  <p className="text-sm font-medium text-foreground">{error}</p>
                  <Button size="sm" variant="outline" onClick={restart}>
                    <RefreshCwIcon className="size-3.5 mr-1.5" />
                    Restart Preview
                  </Button>
                </div>
              </div>
            )}

            {isLoading && !error && (
              <div className="size-full flex items-center justify-center text-muted-foreground">
                <div className="flex flex-col items-center gap-2 text-center">
                  <Loader2Icon className="size-6 animate-spin" />
                  <p className="text-xs font-medium">
                    {status === "booting"
                      ? "Booting browser sandbox..."
                      : "Running install & dev server..."}
                  </p>
                </div>
              </div>
            )}

            {!isLoading && !error && !previewUrl && (
              <div className="size-full flex items-center justify-center text-xs text-muted-foreground p-6 text-center">
                Add a runnable `package.json` project to preview live in the
                browser.
              </div>
            )}

            {previewUrl && (
              <iframe
                src={previewUrl}
                className="size-full border-0 bg-white"
                title="Solar Bear Live Preview"
                allow="cross-origin-isolated"
              />
            )}
          </ResizablePanel>

          {showTerminal && (
            <>
              <ResizableHandle withHandle />
              <ResizablePanel defaultSize={220} minSize={110} maxSize={460}>
                <div className="h-full flex flex-col bg-background">
                  <div className="h-7 flex items-center px-3 text-xs gap-1.5 text-muted-foreground border-b border-border/50 shrink-0">
                    <TerminalSquareIcon className="size-3" />
                    <span>Preview Terminal</span>
                  </div>
                  <PreviewTerminal output={terminalOutput} />
                </div>
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </div>
    </div>
  );
};
