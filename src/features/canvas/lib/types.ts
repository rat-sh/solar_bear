export type CanvasKind =
  | "architecture"
  | "erd"
  | "api-flow"
  | "user-flow"
  | "component-tree";

export type NodeShapeVariant =
  | "service"
  | "database"
  | "queue"
  | "load-balancer"
  | "erd-table"
  | "api-route"
  | "middleware"
  | "handler"
  | "response"
  | "screen"
  | "action"
  | "decision"
  | "component"
  | "hook";

export interface ErdColumn {
  name: string;
  type: string;
  primaryKey?: boolean;
  nullable?: boolean;
  references?: string;
}

export interface CanvasNodeData extends Record<string, unknown> {
  label: string;
  variant: NodeShapeVariant;
  subtitle?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path?: string;
  columns?: ErdColumn[];
  propsList?: string[];
}

export interface CanvasNode {
  id: string;
  type: "erdTable" | "diagramShape";
  position: { x: number; y: number };
  data: CanvasNodeData;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: string;
  animated?: boolean;
}

export interface ProjectFileSummary {
  name: string;
  content?: string;
}
