"use client";

import { useState } from "react";
import {
  Code2Icon,
  LayersIcon,
  MessageSquareIcon,
  PlayIcon,
  RadarIcon,
} from "lucide-react";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { VisualCanvas } from "@/features/canvas/components/visual-canvas";
import { ConversationSidebar } from "@/features/conversations/components/conversation-sidebar";
import { EditorView } from "@/features/editor/components/editor-view";
import { BlastRadiusPanel } from "@/features/intelligence/components/blast-radius-panel";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { FileExplorer } from "./file-explorer";

type WorkspaceTab = "editor" | "canvas" | "preview";
type RightSidebarTab = "chat" | "impact";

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

export const ProjectIdView = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const [activeView, setActiveView] = useState<WorkspaceTab>("editor");
  const [rightTab, setRightTab] = useState<RightSidebarTab>("chat");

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
        <div
          className={cn(
            "absolute inset-0",
            activeView === "editor" ? "visible" : "invisible",
          )}
        >
          <ResizablePanelGroup orientation="horizontal" className="h-full">
            <ResizablePanel
              defaultSize={260}
              minSize={180}
              maxSize={420}
              collapsible
            >
              <FileExplorer projectId={projectId} />
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel minSize={300}>
              <EditorView projectId={projectId} />
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel
              defaultSize={360}
              minSize={260}
              maxSize={540}
              collapsible
            >
              <div className="h-full flex flex-col">
                <div className="h-8 flex items-center bg-sidebar border-b shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightTab("chat")}
                    className={cn(
                      "flex-1 h-full flex items-center justify-center gap-1.5 text-xs font-medium border-r cursor-pointer transition-colors",
                      rightTab === "chat"
                        ? "bg-background text-foreground"
                        : "text-muted-foreground hover:bg-accent/30",
                    )}
                  >
                    <MessageSquareIcon className="size-3.5" />
                    <span>Agent Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab("impact")}
                    className={cn(
                      "flex-1 h-full flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer transition-colors",
                      rightTab === "impact"
                        ? "bg-background text-foreground"
                        : "text-muted-foreground hover:bg-accent/30",
                    )}
                  >
                    <RadarIcon className="size-3.5" />
                    <span>Blast Radius</span>
                  </button>
                </div>

                <div className="flex-1 min-h-0 relative">
                  <div
                    className={cn(
                      "absolute inset-0",
                      rightTab === "chat" ? "visible" : "invisible",
                    )}
                  >
                    <ConversationSidebar projectId={projectId} />
                  </div>
                  {rightTab === "impact" && (
                    <div className="absolute inset-0">
                      <BlastRadiusPanel projectId={projectId} />
                    </div>
                  )}
                </div>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>

        {activeView === "canvas" && (
          <div className="absolute inset-0">
            <VisualCanvas projectId={projectId} />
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
