"use client";

import { useState } from "react";
import {
  BotIcon,
  ChevronRightIcon,
  Code2Icon,
  FileCodeIcon,
  LayersIcon,
  PlayIcon,
  SparklesIcon,
} from "lucide-react";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { useFile, useFilePath } from "../hooks/use-files";
import { FileExplorer } from "./file-explorer";

type WorkspaceTab = "editor" | "canvas" | "preview";

const ViewTab = ({
  label,
  icon: Icon,
  isActive,
  badge,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  badge?: string;
  onClick: () => void;
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 h-full px-3 cursor-pointer text-muted-foreground border-r hover:bg-accent/30 transition-colors",
        isActive && "bg-background text-foreground",
      )}
    >
      <Icon className="size-3.5" />
      <span className="text-xs font-medium">{label}</span>
      {badge && (
        <span className="text-[10px] px-1 py-0.25 rounded bg-muted text-muted-foreground">
          {badge}
        </span>
      )}
    </button>
  );
};

const EditorStagePlaceholder = ({
  selectedFileId,
}: {
  selectedFileId: Id<"files"> | null;
}) => {
  const file = useFile(selectedFileId);
  const filePath = useFilePath(selectedFileId);

  if (!selectedFileId) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-background">
        <FileCodeIcon className="size-9 text-muted-foreground/60" />
        <div className="space-y-1 max-w-sm">
          <p className="text-sm font-medium text-foreground">
            Select or create a file
          </p>
          <p className="text-xs text-muted-foreground">
            Use the File Explorer on the left to add files or folders. Full
            CodeMirror 6 editing, tabs, and auto-save land in Milestone 2.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-background">
      <div className="h-8 px-3 border-b bg-sidebar/50 flex items-center gap-1 text-xs text-muted-foreground shrink-0 overflow-x-auto">
        {filePath?.map((segment, index) => (
          <span key={segment._id} className="flex items-center gap-1 shrink-0">
            {index > 0 && <ChevronRightIcon className="size-3" />}
            <span
              className={cn(
                index === filePath.length - 1 && "text-foreground font-medium",
              )}
            >
              {segment.name}
            </span>
          </span>
        ))}
      </div>
      <div className="flex-1 p-4 overflow-auto font-mono text-xs text-foreground/90 whitespace-pre-wrap select-text">
        {file === undefined ? (
          <span className="text-muted-foreground">Loading file...</span>
        ) : file.content ? (
          file.content
        ) : (
          <span className="text-muted-foreground italic">
            Empty file — CodeMirror 6 editor mounts here in Milestone 2.
          </span>
        )}
      </div>
    </div>
  );
};

const ChatSwarmPlaceholder = () => {
  return (
    <div className="h-full flex flex-col bg-sidebar">
      <div className="h-7 px-3 border-b bg-accent/60 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5">
          <BotIcon className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Agent Chat
          </span>
        </div>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-background text-muted-foreground border">
          M3 / M7
        </span>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
        <SparklesIcon className="size-7 text-muted-foreground/70" />
        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-medium text-foreground">
            Prompt Refiner & Swarm Panel
          </p>
          <p className="text-xs text-muted-foreground">
            Streaming AI chat, Prompt Refiner clarification specs (M3), and the
            Lead + specialized agent swarm dashboard (M7) dock in this panel.
          </p>
        </div>
      </div>
    </div>
  );
};

export const ProjectIdView = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const [activeView, setActiveView] = useState<WorkspaceTab>("editor");
  const [selectedFileId, setSelectedFileId] = useState<Id<"files"> | null>(
    null,
  );

  return (
    <div className="w-full h-full flex flex-col">
      <nav className="h-8.5 flex items-center bg-sidebar border-b shrink-0">
        <ViewTab
          label="Code"
          icon={Code2Icon}
          isActive={activeView === "editor"}
          onClick={() => setActiveView("editor")}
        />
        <ViewTab
          label="Canvas"
          icon={LayersIcon}
          badge="M4"
          isActive={activeView === "canvas"}
          onClick={() => setActiveView("canvas")}
        />
        <ViewTab
          label="Preview"
          icon={PlayIcon}
          badge="M6"
          isActive={activeView === "preview"}
          onClick={() => setActiveView("preview")}
        />
      </nav>

      <div className="flex-1 relative overflow-hidden">
        {activeView === "editor" && (
          <ResizablePanelGroup orientation="horizontal" className="h-full">
            <ResizablePanel
              defaultSize={260}
              minSize={180}
              maxSize={420}
              collapsible
            >
              <FileExplorer
                projectId={projectId}
                selectedFileId={selectedFileId}
                onSelectFile={setSelectedFileId}
              />
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel minSize={300}>
              <EditorStagePlaceholder selectedFileId={selectedFileId} />
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel
              defaultSize={340}
              minSize={240}
              maxSize={520}
              collapsible
            >
              <ChatSwarmPlaceholder />
            </ResizablePanel>
          </ResizablePanelGroup>
        )}

        {activeView === "canvas" && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-background">
            <LayersIcon className="size-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">Visual Canvas</p>
            <p className="text-xs text-muted-foreground max-w-md">
              Two-way draw.io-style architecture, ERD, and flow diagramming lands
              in Milestone 4.
            </p>
          </div>
        )}

        {activeView === "preview" && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-background">
            <PlayIcon className="size-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">Sandbox & Live Preview</p>
            <p className="text-xs text-muted-foreground max-w-md">
              WebContainer runtime and Docker sandbox verification receipts land
              in Milestone 6.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
