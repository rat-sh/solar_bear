"use client";

import { useState } from "react";
import { Handle, Node, NodeProps, Position, useReactFlow } from "@xyflow/react";
import {
  BoxesIcon,
  ComponentIcon,
  CpuIcon,
  DatabaseIcon,
  GitBranchIcon,
  GlobeIcon,
  LayersIcon,
  MousePointerClickIcon,
  NetworkIcon,
  ServerIcon,
  ShieldIcon,
  WebhookIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { CanvasNodeData, NodeShapeVariant } from "../../lib/types";

type ShapeNodeType = Node<CanvasNodeData, "diagramShape">;

const VARIANT_META: Record<
  NodeShapeVariant,
  {
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    badge: string;
  }
> = {
  service: {
    icon: ServerIcon,
    accent: "border-sky-500/60 bg-sky-500/10 text-sky-300",
    badge: "Service",
  },
  database: {
    icon: DatabaseIcon,
    accent: "border-emerald-500/60 bg-emerald-500/10 text-emerald-300",
    badge: "Database",
  },
  queue: {
    icon: LayersIcon,
    accent: "border-purple-500/60 bg-purple-500/10 text-purple-300",
    badge: "Queue",
  },
  "load-balancer": {
    icon: NetworkIcon,
    accent: "border-amber-500/60 bg-amber-500/10 text-amber-300",
    badge: "Gateway",
  },
  "erd-table": {
    icon: DatabaseIcon,
    accent: "border-amber-500/60 bg-amber-500/10 text-amber-300",
    badge: "Table",
  },
  "api-route": {
    icon: GlobeIcon,
    accent: "border-cyan-500/60 bg-cyan-500/10 text-cyan-300",
    badge: "API",
  },
  middleware: {
    icon: ShieldIcon,
    accent: "border-orange-500/60 bg-orange-500/10 text-orange-300",
    badge: "Middleware",
  },
  handler: {
    icon: CpuIcon,
    accent: "border-indigo-500/60 bg-indigo-500/10 text-indigo-300",
    badge: "Handler",
  },
  response: {
    icon: WebhookIcon,
    accent: "border-teal-500/60 bg-teal-500/10 text-teal-300",
    badge: "Response",
  },
  screen: {
    icon: BoxesIcon,
    accent: "border-blue-500/60 bg-blue-500/10 text-blue-300",
    badge: "Screen",
  },
  action: {
    icon: MousePointerClickIcon,
    accent: "border-pink-500/60 bg-pink-500/10 text-pink-300",
    badge: "Action",
  },
  decision: {
    icon: GitBranchIcon,
    accent: "border-yellow-500/60 bg-yellow-500/10 text-yellow-300",
    badge: "Decision",
  },
  component: {
    icon: ComponentIcon,
    accent: "border-violet-500/60 bg-violet-500/10 text-violet-300",
    badge: "Component",
  },
  hook: {
    icon: CpuIcon,
    accent: "border-rose-500/60 bg-rose-500/10 text-rose-300",
    badge: "Hook",
  },
};

export const DiagramShapeNode = ({
  id,
  data,
  selected,
}: NodeProps<ShapeNodeType>) => {
  const { updateNodeData } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.label);

  const meta = VARIANT_META[data.variant] ?? VARIANT_META.service;
  const Icon = meta.icon;

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== data.label) {
      updateNodeData(id, { label: trimmed });
    } else {
      setDraft(data.label);
    }
  };

  return (
    <div
      className={cn(
        "min-w-48 max-w-64 rounded-xl border bg-card text-card-foreground shadow-md px-3 py-2.5 flex flex-col gap-1.5 text-xs",
        selected ? "border-amber-400 ring-2 ring-amber-400/30" : "border-border",
        data.variant === "decision" && "border-dashed",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-2.5! bg-muted-foreground! border-background!"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="size-2.5! bg-amber-400! border-background!"
      />
      <Handle
        type="target"
        id="top"
        position={Position.Top}
        className="size-2! bg-muted-foreground! border-background!"
      />
      <Handle
        type="source"
        id="bottom"
        position={Position.Bottom}
        className="size-2! bg-amber-400! border-background!"
      />

      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium",
            meta.accent,
          )}
        >
          <Icon className="size-3" />
          <span>{data.method ? `${data.method} ${meta.badge}` : meta.badge}</span>
        </span>
      </div>

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setDraft(data.label);
              setEditing(false);
            }
          }}
          className="nodrag bg-background border border-input rounded px-1.5 py-0.5 text-xs font-semibold outline-none"
        />
      ) : (
        <button
          type="button"
          onDoubleClick={() => {
            setDraft(data.label);
            setEditing(true);
          }}
          className="font-semibold text-left truncate hover:text-amber-300"
          title="Double-click to rename node"
        >
          {data.label}
        </button>
      )}

      {data.subtitle && (
        <span className="text-[11px] text-muted-foreground truncate">
          {data.subtitle}
        </span>
      )}
    </div>
  );
};
