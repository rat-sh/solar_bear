"use client";

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge,
  Background,
  BackgroundVariant,
  Connection,
  Controls,
  Edge,
  MiniMap,
  Node,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  CloudCheckIcon,
  Code2Icon,
  DownloadIcon,
  FileCode2Icon,
  Loader2Icon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  useCreateFile,
  useFiles,
  useUpdateFile,
} from "@/features/projects/hooks/use-files";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import {
  useCanvases,
  useGetOrCreateCanvas,
  useSaveCanvas,
} from "../hooks/use-canvases";
import { generateCodeFromCanvas } from "../lib/code-generators";
import { parseProjectFilesToCanvas } from "../lib/code-parsers";
import { exportCanvasAsPng, exportCanvasAsSvg } from "../lib/export-image";
import { exportToMermaid, importFromMermaid } from "../lib/mermaid-codec";
import {
  CANVAS_KINDS,
  getStarterDiagram,
  PaletteShapeItem,
} from "../lib/palette-catalog";
import {
  CanvasEdge,
  CanvasKind,
  CanvasNode,
  CanvasNodeData,
} from "../lib/types";
import { MermaidDialog } from "./mermaid-dialog";
import { DiagramShapeNode } from "./nodes/diagram-shape-node";
import { ErdTableNode } from "./nodes/erd-table-node";
import { ShapePalette } from "./shape-palette";

type FlowNode = Node<CanvasNodeData>;

const nodeTypes = {
  erdTable: ErdTableNode,
  diagramShape: DiagramShapeNode,
};

const SAVE_DEBOUNCE_MS = 900;

const CanvasInner = ({ projectId }: { projectId: Id<"projects"> }) => {
  const [activeKind, setActiveKind] = useState<CanvasKind>("architecture");
  const [mermaidMode, setMermaidMode] = useState<"import" | "export" | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const canvases = useCanvases(projectId);
  const getOrCreateCanvas = useGetOrCreateCanvas();
  const saveCanvas = useSaveCanvas();

  const projectFiles = useFiles(projectId);
  const createFile = useCreateFile();
  const updateFile = useUpdateFile();

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const { screenToFlowPosition, fitView } = useReactFlow();

  const activeCanvasDoc = useMemo(
    () => canvases?.find((c) => c.kind === activeKind) ?? null,
    [canvases, activeKind],
  );

  const hydratedCanvasIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ensure a Convex document exists for the selected diagram kind
  useEffect(() => {
    if (canvases === undefined) return;
    if (activeCanvasDoc) return;

    const starter = getStarterDiagram(activeKind);
    void getOrCreateCanvas({
      projectId,
      kind: activeKind,
      name: CANVAS_KINDS.find((k) => k.id === activeKind)?.label ?? activeKind,
      initialNodesJson: JSON.stringify(starter.nodes),
      initialEdgesJson: JSON.stringify(starter.edges),
    });
  }, [activeCanvasDoc, activeKind, canvases, getOrCreateCanvas, projectId]);

  // Hydrate React Flow state when switching canvas documents
  useEffect(() => {
    if (!activeCanvasDoc) return;
    if (hydratedCanvasIdRef.current === activeCanvasDoc._id) return;

    hydratedCanvasIdRef.current = activeCanvasDoc._id;
    try {
      const parsedNodes = JSON.parse(activeCanvasDoc.nodesJson) as FlowNode[];
      const parsedEdges = JSON.parse(activeCanvasDoc.edgesJson) as Edge[];
      setNodes(parsedNodes);
      setEdges(parsedEdges);
      window.setTimeout(() => void fitView({ padding: 0.2 }), 50);
    } catch {
      setNodes([]);
      setEdges([]);
    }
  }, [activeCanvasDoc, fitView, setEdges, setNodes]);

  const scheduleSave = useCallback(
    (nextNodes: FlowNode[], nextEdges: Edge[]) => {
      if (!activeCanvasDoc) return;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      setIsSaving(true);
      saveTimerRef.current = setTimeout(async () => {
        try {
          await saveCanvas({
            id: activeCanvasDoc._id,
            nodesJson: JSON.stringify(nextNodes),
            edgesJson: JSON.stringify(nextEdges),
          });
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Failed to save canvas",
          );
        } finally {
          setIsSaving(false);
        }
      }, SAVE_DEBOUNCE_MS);
    },
    [activeCanvasDoc, saveCanvas],
  );

  useEffect(() => {
    if (!activeCanvasDoc || hydratedCanvasIdRef.current !== activeCanvasDoc._id) {
      return;
    }
    scheduleSave(nodes, edges);
  }, [nodes, edges, activeCanvasDoc, scheduleSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const createFlowNodeFromPalette = useCallback(
    (item: PaletteShapeItem, position: { x: number; y: number }): FlowNode => {
      const id = `${item.variant}-${Date.now()}`;
      if (item.variant === "erd-table") {
        return {
          id,
          type: "erdTable",
          position,
          data: {
            label: "new_table",
            variant: "erd-table",
            columns: [
              { name: "id", type: "UUID", primaryKey: true, nullable: false },
            ],
          },
        };
      }

      return {
        id,
        type: "diagramShape",
        position,
        data: {
          label: item.label,
          variant: item.variant,
          subtitle: item.defaultSubtitle,
          method: item.method,
          path: item.method ? item.defaultSubtitle : undefined,
        },
      };
    },
    [],
  );

  const handleAddShape = (item: PaletteShapeItem) => {
    const offset = (nodes.length % 5) * 32;
    const newNode = createFlowNodeFromPalette(item, {
      x: 140 + offset,
      y: 120 + offset,
    });
    setNodes((prev) => [...prev, newNode]);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData("application/solar-bear-shape");
    if (!raw) return;

    try {
      const item = JSON.parse(raw) as PaletteShapeItem;
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      setNodes((prev) => [...prev, createFlowNodeFromPalette(item, position)]);
    } catch {
      // Ignore malformed drop payload
    }
  };

  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            animated: activeKind === "api-flow" || activeKind === "erd",
          },
          eds,
        ),
      );
    },
    [activeKind, setEdges],
  );

  const handleSyncToCode = async () => {
    const { fileName, content } = generateCodeFromCanvas(
      activeKind,
      nodes as unknown as CanvasNode[],
      edges as unknown as CanvasEdge[],
    );

    try {
      const existingRootFile = projectFiles?.find(
        (f) => f.type === "file" && f.name === fileName && !f.parentId,
      );

      if (existingRootFile) {
        await updateFile({ id: existingRootFile._id, content });
        toast.success(`Updated ${fileName} from Visual Canvas`);
      } else {
        await createFile({
          projectId,
          name: fileName,
          content,
          parentId: undefined,
        });
        toast.success(`Generated ${fileName} in File Explorer`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to sync diagram to code",
      );
    }
  };

  const handleSyncFromCode = () => {
    if (!projectFiles || projectFiles.length === 0) {
      toast.info("No workspace files found yet to parse.");
      return;
    }

    const parsed = parseProjectFilesToCanvas(
      activeKind,
      projectFiles
        .filter((f) => f.type === "file")
        .map((f) => ({ name: f.name, content: f.content })),
    );

    if (parsed.nodes.length === 0) {
      toast.info(
        `No matching ${activeKind} definitions found in current workspace files.`,
      );
      return;
    }

    setNodes(parsed.nodes as unknown as FlowNode[]);
    setEdges(parsed.edges as unknown as Edge[]);
    window.setTimeout(() => void fitView({ padding: 0.2 }), 50);
    toast.success(`Synced ${parsed.nodes.length} node(s) from code`);
  };

  const handleMermaidImport = (source: string) => {
    const imported = importFromMermaid(source);
    if (imported.nodes.length === 0) {
      toast.error("Could not parse any Mermaid nodes from input");
      return;
    }

    setNodes(imported.nodes as unknown as FlowNode[]);
    setEdges(imported.edges as unknown as Edge[]);
    window.setTimeout(() => void fitView({ padding: 0.2 }), 50);
    toast.success(`Imported ${imported.nodes.length} Mermaid node(s)`);
  };

  const mermaidExportText = useMemo(
    () =>
      exportToMermaid(
        activeKind,
        nodes as unknown as CanvasNode[],
        edges as unknown as CanvasEdge[],
      ),
    [activeKind, edges, nodes],
  );

  if (canvases === undefined) {
    return (
      <div className="h-full flex items-center justify-center bg-background">
        <Spinner className="size-5 text-ring" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-background">
      <div className="h-10 px-3 border-b bg-sidebar flex items-center justify-between gap-2 overflow-x-auto shrink-0">
        <div className="flex items-center gap-1 shrink-0">
          {CANVAS_KINDS.map((kind) => (
            <button
              key={kind.id}
              type="button"
              onClick={() => {
                hydratedCanvasIdRef.current = null;
                setActiveKind(kind.id);
              }}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                activeKind === kind.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/40",
              )}
            >
              {kind.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1 mr-1">
            {isSaving ? (
              <>
                <Loader2Icon className="size-3 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <CloudCheckIcon className="size-3" />
                Saved
              </>
            )}
          </span>

          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleSyncFromCode}
            className="gap-1"
          >
            <ArrowDownToLineIcon className="size-3" />
            Sync From Code
          </Button>
          <Button
            type="button"
            variant="default"
            size="xs"
            onClick={() => void handleSyncToCode()}
            className="gap-1"
          >
            <ArrowUpFromLineIcon className="size-3" />
            Sync To Code
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setMermaidMode("import")}
            className="gap-1"
          >
            <UploadIcon className="size-3" />
            Mermaid In
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setMermaidMode("export")}
            className="gap-1"
          >
            <Code2Icon className="size-3" />
            Mermaid Out
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              exportCanvasAsSvg(
                nodes as unknown as CanvasNode[],
                edges as unknown as CanvasEdge[],
                `${activeKind}.svg`,
              )
            }
            className="gap-1"
          >
            <FileCode2Icon className="size-3" />
            SVG
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              void exportCanvasAsPng(
                nodes as unknown as CanvasNode[],
                edges as unknown as CanvasEdge[],
                `${activeKind}.png`,
              )
            }
            className="gap-1"
          >
            <DownloadIcon className="size-3" />
            PNG
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label="Clear canvas"
            onClick={() => {
              setNodes([]);
              setEdges([]);
            }}
          >
            <Trash2Icon className="size-3 text-muted-foreground" />
          </Button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        <ShapePalette activeKind={activeKind} onAddShape={handleAddShape} />

        <div
          className="flex-1 h-full relative"
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            forceColorMode="dark"
            fitView
            deleteKeyCode={["Backspace", "Delete"]}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1}
              color="#3f3f46"
            />
            <Controls />
            <MiniMap
              pannable
              zoomable
              className="bg-sidebar! border! border-border!"
            />
          </ReactFlow>
        </div>
      </div>

      {mermaidMode && (
        <MermaidDialog
          mode={mermaidMode}
          open={Boolean(mermaidMode)}
          initialCode={mermaidMode === "export" ? mermaidExportText : ""}
          onOpenChange={(open) => {
            if (!open) setMermaidMode(null);
          }}
          onImport={handleMermaidImport}
        />
      )}
    </div>
  );
};

export const VisualCanvas = ({ projectId }: { projectId: Id<"projects"> }) => {
  return (
    <ReactFlowProvider>
      <CanvasInner projectId={projectId} />
    </ReactFlowProvider>
  );
};
