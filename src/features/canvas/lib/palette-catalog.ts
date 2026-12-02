import { CanvasEdge, CanvasKind, CanvasNode, NodeShapeVariant } from "../lib/types";

export interface PaletteShapeItem {
  variant: NodeShapeVariant;
  label: string;
  defaultSubtitle: string;
  category: CanvasKind;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
}

export const CANVAS_KINDS: { id: CanvasKind; label: string }[] = [
  { id: "architecture", label: "Architecture" },
  { id: "erd", label: "Database ERD" },
  { id: "api-flow", label: "API Flow" },
  { id: "user-flow", label: "User Flow" },
  { id: "component-tree", label: "Components" },
];

export const PALETTE_ITEMS: PaletteShapeItem[] = [
  // Architecture
  {
    variant: "load-balancer",
    label: "Load Balancer",
    defaultSubtitle: "Nginx / Edge Proxy",
    category: "architecture",
  },
  {
    variant: "service",
    label: "Service",
    defaultSubtitle: "Microservice / Worker",
    category: "architecture",
  },
  {
    variant: "database",
    label: "Database",
    defaultSubtitle: "PostgreSQL / Convex",
    category: "architecture",
  },
  {
    variant: "queue",
    label: "Queue",
    defaultSubtitle: "Valkey / Inngest",
    category: "architecture",
  },

  // ERD
  {
    variant: "erd-table",
    label: "SQL Table",
    defaultSubtitle: "Database entity",
    category: "erd",
  },

  // API Flow
  {
    variant: "api-route",
    label: "API Route",
    defaultSubtitle: "/api/resource",
    category: "api-flow",
    method: "POST",
  },
  {
    variant: "middleware",
    label: "Middleware",
    defaultSubtitle: "Auth / Rate limit",
    category: "api-flow",
  },
  {
    variant: "handler",
    label: "Handler",
    defaultSubtitle: "Business logic",
    category: "api-flow",
  },
  {
    variant: "response",
    label: "JSON Response",
    defaultSubtitle: "200 OK / Error",
    category: "api-flow",
  },

  // User Flow
  {
    variant: "screen",
    label: "Screen",
    defaultSubtitle: "UI Page / View",
    category: "user-flow",
  },
  {
    variant: "action",
    label: "User Action",
    defaultSubtitle: "Click / Submit",
    category: "user-flow",
  },
  {
    variant: "decision",
    label: "Decision",
    defaultSubtitle: "Authenticated?",
    category: "user-flow",
  },

  // Component Tree
  {
    variant: "component",
    label: "Component",
    defaultSubtitle: "React TSX",
    category: "component-tree",
  },
  {
    variant: "hook",
    label: "Custom Hook",
    defaultSubtitle: "useState / Query",
    category: "component-tree",
  },
];

export const getStarterDiagram = (
  kind: CanvasKind,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  switch (kind) {
    case "erd":
      return {
        nodes: [
          {
            id: "erd-users",
            type: "erdTable",
            position: { x: 80, y: 90 },
            data: {
              label: "users",
              variant: "erd-table",
              columns: [
                { name: "id", type: "UUID", primaryKey: true, nullable: false },
                { name: "email", type: "TEXT", nullable: false },
                { name: "created_at", type: "TIMESTAMP", nullable: false },
              ],
            },
          },
          {
            id: "erd-projects",
            type: "erdTable",
            position: { x: 420, y: 90 },
            data: {
              label: "projects",
              variant: "erd-table",
              columns: [
                { name: "id", type: "UUID", primaryKey: true, nullable: false },
                { name: "name", type: "TEXT", nullable: false },
              ],
            },
          },
        ],
        edges: [
          {
            id: "erd-rel-1",
            source: "erd-projects",
            target: "erd-users",
            label: "owner",
            animated: true,
          },
        ],
      };

    case "api-flow":
      return {
        nodes: [
          {
            id: "api-1",
            type: "diagramShape",
            position: { x: 60, y: 120 },
            data: {
              label: "POST /api/projects",
              variant: "api-route",
              method: "POST",
              path: "/api/projects",
              subtitle: "Create workspace",
            },
          },
          {
            id: "mw-1",
            type: "diagramShape",
            position: { x: 330, y: 120 },
            data: {
              label: "Clerk Auth Guard",
              variant: "middleware",
              subtitle: "Verify JWT session",
            },
          },
          {
            id: "handler-1",
            type: "diagramShape",
            position: { x: 600, y: 120 },
            data: {
              label: "CreateProjectHandler",
              variant: "handler",
              subtitle: "Insert + audit log",
            },
          },
        ],
        edges: [
          { id: "af-1", source: "api-1", target: "mw-1", animated: true },
          { id: "af-2", source: "mw-1", target: "handler-1", animated: true },
        ],
      };

    case "user-flow":
      return {
        nodes: [
          {
            id: "uf-1",
            type: "diagramShape",
            position: { x: 80, y: 120 },
            data: {
              label: "Dashboard",
              variant: "screen",
              subtitle: "/projects",
            },
          },
          {
            id: "uf-2",
            type: "diagramShape",
            position: { x: 340, y: 120 },
            data: {
              label: "Click New Project",
              variant: "action",
              subtitle: "⌘J modal",
            },
          },
          {
            id: "uf-3",
            type: "diagramShape",
            position: { x: 600, y: 120 },
            data: {
              label: "IDE Workspace",
              variant: "screen",
              subtitle: "/projects/[id]",
            },
          },
        ],
        edges: [
          { id: "uf-e1", source: "uf-1", target: "uf-2" },
          { id: "uf-e2", source: "uf-2", target: "uf-3", label: "navigate" },
        ],
      };

    case "component-tree":
      return {
        nodes: [
          {
            id: "ct-1",
            type: "diagramShape",
            position: { x: 240, y: 60 },
            data: {
              label: "ProjectIdView",
              variant: "component",
              subtitle: "3-panel workspace",
            },
          },
          {
            id: "ct-2",
            type: "diagramShape",
            position: { x: 70, y: 220 },
            data: {
              label: "FileExplorer",
              variant: "component",
              subtitle: "File tree",
            },
          },
          {
            id: "ct-3",
            type: "diagramShape",
            position: { x: 380, y: 220 },
            data: {
              label: "EditorView",
              variant: "component",
              subtitle: "CodeMirror 6",
            },
          },
        ],
        edges: [
          { id: "ct-e1", source: "ct-1", target: "ct-2", label: "renders" },
          { id: "ct-e2", source: "ct-1", target: "ct-3", label: "renders" },
        ],
      };

    case "architecture":
    default:
      return {
        nodes: [
          {
            id: "arch-edge",
            type: "diagramShape",
            position: { x: 70, y: 120 },
            data: {
              label: "Next.js IDE Client",
              variant: "load-balancer",
              subtitle: "Browser + CodeMirror",
            },
          },
          {
            id: "arch-api",
            type: "diagramShape",
            position: { x: 350, y: 120 },
            data: {
              label: "Convex + Inngest",
              variant: "service",
              subtitle: "Realtime sync + Agent Swarm",
            },
          },
          {
            id: "arch-db",
            type: "diagramShape",
            position: { x: 630, y: 120 },
            data: {
              label: "Code Intelligence DB",
              variant: "database",
              subtitle: "PostgreSQL + Graph Index",
            },
          },
        ],
        edges: [
          {
            id: "arch-e1",
            source: "arch-edge",
            target: "arch-api",
            label: "RPC",
            animated: true,
          },
          {
            id: "arch-e2",
            source: "arch-api",
            target: "arch-db",
            label: "SQL",
          },
        ],
      };
  }
};
