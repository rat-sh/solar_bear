"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef } from "react";
import { AlertTriangleIcon } from "lucide-react";
import { toast } from "sonner";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";
import { useFile, useUpdateFile } from "@/features/projects/hooks/use-files";
import { RunnerConsole } from "@/features/runner/components/runner-console";
import { useCodeRunner } from "@/features/runner/hooks/use-code-runner";

import { Id } from "../../../../convex/_generated/dataModel";
import { useEditor } from "../hooks/use-editor";
import { CodeEditor } from "./code-editor";
import { EditorStatusBar } from "./editor-status-bar";
import { FileBreadcrumbs } from "./file-breadcrumbs";
import { TopNavigation } from "./top-navigation";

const DEBOUNCE_MS = 1200;

export const EditorView = ({ projectId }: { projectId: Id<"projects"> }) => {
  const { activeTabId, markDirty } = useEditor(projectId);
  const activeFile = useFile(activeTabId);
  const updateFile = useUpdateFile();
  const terminalOpen = useEditorPreferences((s) => s.terminalOpen);
  const { runActiveFile } = useCodeRunner(projectId);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEditRef = useRef<{
    fileId: Id<"files">;
    content: string;
  } | null>(null);

  const flushPendingSave = useCallback(
    async (fileId: Id<"files">, content: string) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      pendingEditRef.current = null;

      try {
        await updateFile({ id: fileId, content });
        markDirty(fileId, false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save file");
      }
    },
    [markDirty, updateFile],
  );

  // Flush unsaved debounced edits before switching tabs or unmounting.
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      const pending = pendingEditRef.current;
      if (pending) {
        pendingEditRef.current = null;
        void updateFile({ id: pending.fileId, content: pending.content })
          .then(() => markDirty(pending.fileId, false))
          .catch(() => {
            // Leave dirty flag intact if flush failed during navigation
          });
      }
    };
  }, [activeTabId, markDirty, updateFile]);

  const isActiveFileBinary = Boolean(activeFile && activeFile.storageId);
  const isActiveFileText = Boolean(activeFile && !activeFile.storageId);

  const editorPane = (
    <div className="size-full bg-background">
      {!activeFile && (
        <div className="size-full flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Image
            src="/logo.svg"
            alt="Solar Bear"
            width={48}
            height={48}
            className="opacity-25 grayscale"
          />
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-medium text-foreground/80">
              Select a file to start editing
            </p>
            <p className="text-xs text-muted-foreground">
              Press <kbd className="px-1 rounded bg-muted">Ctrl+P</kbd> to jump
              to a file, <kbd className="px-1 rounded bg-muted">Ctrl+Shift+P</kbd>{" "}
              for commands, or <kbd className="px-1 rounded bg-muted">F5</kbd> to
              run C/C++/Java/Python/SQL without AI.
            </p>
          </div>
        </div>
      )}
      {isActiveFileText && activeFile && (
        <CodeEditor
          key={activeFile._id}
          fileName={activeFile.name}
          initialValue={activeFile.content ?? ""}
          onChange={(content) => {
            markDirty(activeFile._id, true);
            pendingEditRef.current = { fileId: activeFile._id, content };

            if (timeoutRef.current) {
              clearTimeout(timeoutRef.current);
            }

            timeoutRef.current = setTimeout(() => {
              void flushPendingSave(activeFile._id, content);
            }, DEBOUNCE_MS);
          }}
          onSave={(content) => {
            void flushPendingSave(activeFile._id, content);
          }}
          onRun={() => {
            void runActiveFile();
          }}
        />
      )}
      {isActiveFileBinary && (
        <div className="size-full flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-2.5 max-w-md text-center">
            <AlertTriangleIcon className="size-9 text-amber-500" />
            <p className="text-sm text-muted-foreground">
              This file cannot be displayed in the text editor because it is
              binary or uses an unsupported encoding.
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-background">
      <TopNavigation projectId={projectId} />
      {activeTabId && <FileBreadcrumbs projectId={projectId} />}
      <div className="flex-1 min-h-0 bg-background">
        {terminalOpen ? (
          <ResizablePanelGroup orientation="vertical" className="h-full">
            <ResizablePanel minSize={150}>{editorPane}</ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={220} minSize={120} maxSize={480}>
              <RunnerConsole projectId={projectId} />
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          editorPane
        )}
      </div>
      <EditorStatusBar fileName={activeFile?.name} />
    </div>
  );
};
