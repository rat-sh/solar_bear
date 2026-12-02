import { describe, expect, it } from "bun:test";

import {
  generateApiRoutesCode,
  generateCodeFromCanvas,
  generateSqlMigration,
} from "../code-generators";
import {
  parseApiFilesToCanvas,
  parseReactComponentsToCanvas,
  parseSqlToCanvas,
} from "../code-parsers";
import { exportToMermaid, importFromMermaid } from "../mermaid-codec";
import { CanvasEdge, CanvasNode } from "../types";

describe("Visual Canvas two-way sync engine", () => {
  it("generates SQL migration from ERD tables + edges and parses back", () => {
    const nodes: CanvasNode[] = [
      {
        id: "t-users",
        type: "erdTable",
        position: { x: 0, y: 0 },
        data: {
          label: "users",
          variant: "erd-table",
          columns: [
            { name: "id", type: "UUID", primaryKey: true, nullable: false },
            { name: "email", type: "TEXT", nullable: false },
          ],
        },
      },
      {
        id: "t-orders",
        type: "erdTable",
        position: { x: 300, y: 0 },
        data: {
          label: "orders",
          variant: "erd-table",
          columns: [
            { name: "id", type: "UUID", primaryKey: true, nullable: false },
            { name: "total_cents", type: "INTEGER", nullable: false },
          ],
        },
      },
    ];
    const edges: CanvasEdge[] = [
      { id: "e1", source: "t-orders", target: "t-users", label: "placed_by" },
    ];

    const sql = generateSqlMigration(nodes, edges);
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS users");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS orders");
    expect(sql).toContain("users_id UUID NOT NULL REFERENCES users(id)");

    const parsed = parseSqlToCanvas(sql);
    expect(parsed.nodes).toHaveLength(2);
    expect(parsed.nodes.map((n) => n.data.label)).toEqual(["users", "orders"]);
    expect(parsed.edges).toHaveLength(1);
    expect(parsed.edges[0].source).toBe("erd-orders");
    expect(parsed.edges[0].target).toBe("erd-users");
  });

  it("extracts API routes and React component trees from workspace files", () => {
    const files = [
      {
        name: "route.ts",
        content: `export async function GET() { return Response.json({}); }\nexport async function POST() { return Response.json({}); }`,
      },
      {
        name: "dashboard.tsx",
        content: `export function DashboardPage() { return <ProjectCard />; }`,
      },
      {
        name: "project-card.tsx",
        content: `export function ProjectCard() { return <div />; }`,
      },
    ];

    const apiCanvas = parseApiFilesToCanvas(files);
    expect(apiCanvas.nodes).toHaveLength(2);
    expect(apiCanvas.nodes[0].data.method).toBe("GET");
    expect(apiCanvas.nodes[1].data.method).toBe("POST");

    const generatedApi = generateApiRoutesCode(apiCanvas.nodes, apiCanvas.edges);
    expect(generatedApi).toContain("export async function GET");
    expect(generatedApi).toContain("export async function POST");

    const compCanvas = parseReactComponentsToCanvas(files);
    expect(compCanvas.nodes.map((n) => n.data.label)).toEqual([
      "DashboardPage",
      "ProjectCard",
    ]);
    expect(compCanvas.edges).toHaveLength(1);
    expect(compCanvas.edges[0].label).toBe("renders");
  });

  it("round-trips flowchart and ERD diagrams with Mermaid", () => {
    const nodes: CanvasNode[] = [
      {
        id: "gw",
        type: "diagramShape",
        position: { x: 0, y: 0 },
        data: { label: "API Gateway", variant: "load-balancer" },
      },
      {
        id: "auth",
        type: "diagramShape",
        position: { x: 200, y: 0 },
        data: { label: "Auth Service", variant: "service" },
      },
    ];
    const edges: CanvasEdge[] = [
      { id: "e-gw-auth", source: "gw", target: "auth", label: "JWT" },
    ];

    const mermaid = exportToMermaid("architecture", nodes, edges);
    expect(mermaid).toContain("flowchart TD");
    expect(mermaid).toContain('gw["API Gateway"]');
    expect(mermaid).toContain("gw -->|JWT| auth");

    const imported = importFromMermaid(mermaid);
    expect(imported.kind).toBe("architecture");
    expect(imported.nodes).toHaveLength(2);
    expect(imported.edges[0].label).toBe("JWT");

    const generated = generateCodeFromCanvas("erd", [], []);
    expect(generated.fileName).toBe("schema.sql");
  });
});
