import {
  CanvasEdge,
  CanvasKind,
  CanvasNode,
  ErdColumn,
  ProjectFileSummary,
} from "./types";

const gridPosition = (index: number, columns = 3, spacingX = 290, spacingY = 210) => ({
  x: 60 + (index % columns) * spacingX,
  y: 60 + Math.floor(index / columns) * spacingY,
});

export const parseSqlToCanvas = (
  sql: string,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  const tableRegex =
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([\s\S]*?)\)\s*;/gi;

  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const nodeIdByTable = new Map<string, string>();
  const pendingRefs: { sourceId: string; targetTable: string; colName: string }[] = [];

  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tableRegex.exec(sql)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const nodeId = `erd-${tableName.toLowerCase()}`;
    nodeIdByTable.set(tableName.toLowerCase(), nodeId);

    const columns: ErdColumn[] = [];
    const lines = body
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      if (/^(PRIMARY|FOREIGN|UNIQUE|CONSTRAINT|CHECK)\b/i.test(line)) {
        continue;
      }
      const tokens = line.split(/\s+/);
      if (tokens.length < 2) continue;

      const colName = tokens[0].replace(/["`]/g, "");
      const colType = tokens[1];
      const upperLine = line.toUpperCase();
      const refMatch = /REFERENCES\s+([a-zA-Z_][a-zA-Z0-9_]*)/i.exec(line);

      columns.push({
        name: colName,
        type: colType,
        primaryKey: upperLine.includes("PRIMARY KEY"),
        nullable: !upperLine.includes("NOT NULL"),
        references: refMatch ? refMatch[1] : undefined,
      });

      if (refMatch) {
        pendingRefs.push({
          sourceId: nodeId,
          targetTable: refMatch[1].toLowerCase(),
          colName,
        });
      }
    }

    nodes.push({
      id: nodeId,
      type: "erdTable",
      position: gridPosition(idx++),
      data: {
        label: tableName,
        variant: "erd-table",
        columns,
      },
    });
  }

  pendingRefs.forEach((ref, i) => {
    const targetId = nodeIdByTable.get(ref.targetTable);
    if (!targetId) return;
    edges.push({
      id: `edge-${ref.sourceId}-${targetId}-${i}`,
      source: ref.sourceId,
      target: targetId,
      label: ref.colName,
      animated: true,
    });
  });

  return { nodes, edges };
};

export const parseApiFilesToCanvas = (
  files: ProjectFileSummary[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const nextHandlerRegex =
    /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g;

  let index = 0;
  for (const file of files) {
    if (!file.content || !/\.(ts|tsx|js|jsx)$/.test(file.name)) continue;

    let match: RegExpExecArray | null;
    nextHandlerRegex.lastIndex = 0;
    while ((match = nextHandlerRegex.exec(file.content)) !== null) {
      const method = match[1] as "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
      const pathGuess = `/${file.name.replace(/\.(ts|tsx|js|jsx)$/, "")}`;
      nodes.push({
        id: `api-${index}-${method}`,
        type: "diagramShape",
        position: gridPosition(index++),
        data: {
          label: `${method} ${pathGuess}`,
          variant: "api-route",
          method,
          path: pathGuess,
          subtitle: file.name,
        },
      });
    }
  }

  return { nodes, edges };
};

export const parseReactComponentsToCanvas = (
  files: ProjectFileSummary[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  const componentDefs: { name: string; fileName: string; content: string }[] = [];
  const defRegex = /export\s+(?:function|const)\s+([A-Z][a-zA-Z0-9_]*)\b/g;

  for (const file of files) {
    if (!file.content || !/\.(tsx|jsx)$/.test(file.name)) continue;
    defRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = defRegex.exec(file.content)) !== null) {
      componentDefs.push({
        name: match[1],
        fileName: file.name,
        content: file.content,
      });
    }
  }

  const nodes: CanvasNode[] = componentDefs.map((comp, idx) => ({
    id: `comp-${comp.name}`,
    type: "diagramShape",
    position: gridPosition(idx),
    data: {
      label: comp.name,
      variant: "component",
      subtitle: comp.fileName,
    },
  }));

  const edges: CanvasEdge[] = [];
  const names = new Set(componentDefs.map((c) => c.name));

  componentDefs.forEach((comp) => {
    for (const candidate of names) {
      if (candidate === comp.name) continue;
      if (new RegExp(`<${candidate}\\b`).test(comp.content)) {
        edges.push({
          id: `renders-${comp.name}-${candidate}`,
          source: `comp-${comp.name}`,
          target: `comp-${candidate}`,
          label: "renders",
        });
      }
    }
  });

  return { nodes, edges };
};

export const parseProjectFilesToCanvas = (
  kind: CanvasKind,
  files: ProjectFileSummary[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  if (kind === "erd") {
    const sqlContent = files
      .filter((f) => f.name.endsWith(".sql") && f.content)
      .map((f) => f.content!)
      .join("\n\n");
    return parseSqlToCanvas(sqlContent);
  }

  if (kind === "api-flow") {
    return parseApiFilesToCanvas(files);
  }

  if (kind === "component-tree" || kind === "user-flow") {
    return parseReactComponentsToCanvas(files);
  }

  // Architecture fallback combines API routes and component groups
  const apis = parseApiFilesToCanvas(files);
  return apis;
};
