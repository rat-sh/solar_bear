import { CanvasEdge, CanvasKind, CanvasNode, ErdColumn } from "./types";

const sanitizeId = (raw: string) =>
  raw.replace(/[^a-zA-Z0-9_]/g, "_").replace(/^_+|_+$/g, "") || "node";

export const exportToMermaid = (
  kind: CanvasKind,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): string => {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  if (kind === "erd") {
    const lines: string[] = ["erDiagram"];
    for (const node of nodes) {
      const tableName = sanitizeId(node.data.label).toUpperCase();
      lines.push(`  ${tableName} {`);
      const cols = node.data.columns ?? [];
      for (const col of cols) {
        const keyMarker = col.primaryKey ? " PK" : col.references ? " FK" : "";
        lines.push(`    ${col.type} ${sanitizeId(col.name)}${keyMarker}`);
      }
      lines.push("  }");
    }

    for (const edge of edges) {
      const from = nodeById.get(edge.source);
      const to = nodeById.get(edge.target);
      if (!from || !to) continue;
      const fromName = sanitizeId(from.data.label).toUpperCase();
      const toName = sanitizeId(to.data.label).toUpperCase();
      const label = edge.label || "references";
      lines.push(`  ${fromName} }o--|| ${toName} : "${label}"`);
    }

    return lines.join("\n") + "\n";
  }

  const lines: string[] = ["flowchart TD"];
  for (const node of nodes) {
    const safeId = sanitizeId(node.id);
    const label = node.data.label.replace(/"/g, "'");
    lines.push(`  ${safeId}["${label}"]`);
  }

  for (const edge of edges) {
    const fromId = sanitizeId(edge.source);
    const toId = sanitizeId(edge.target);
    if (edge.label) {
      lines.push(`  ${fromId} -->|${edge.label}| ${toId}`);
    } else {
      lines.push(`  ${fromId} --> ${toId}`);
    }
  }

  return lines.join("\n") + "\n";
};

export const importFromMermaid = (
  source: string,
): { kind: CanvasKind; nodes: CanvasNode[]; edges: CanvasEdge[] } => {
  const trimmed = source.trim();
  const isErd = /^erDiagram\b/i.test(trimmed);

  if (isErd) {
    const nodes: CanvasNode[] = [];
    const edges: CanvasEdge[] = [];
    const tableMap = new Map<string, CanvasNode>();

    const blockRegex = /([a-zA-Z0-9_]+)\s*\{([\s\S]*?)\}/g;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = blockRegex.exec(trimmed)) !== null) {
      const name = match[1];
      const body = match[2];
      const columns: ErdColumn[] = body
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(/\s+/);
          return {
            type: parts[0] ?? "TEXT",
            name: parts[1] ?? "col",
            primaryKey: parts.includes("PK"),
          };
        });

      const node: CanvasNode = {
        id: `erd-${name}`,
        type: "erdTable",
        position: {
          x: 60 + (idx % 3) * 300,
          y: 60 + Math.floor(idx / 3) * 230,
        },
        data: {
          label: name.toLowerCase(),
          variant: "erd-table",
          columns,
        },
      };
      idx++;
      nodes.push(node);
      tableMap.set(name, node);
    }

    const relRegex =
      /([a-zA-Z0-9_]+)\s+[}|o|]{2}--[|{o|]{2}\s+([a-zA-Z0-9_]+)\s*(?::\s*"?([^"\n]+)"?)?/g;
    let relIdx = 0;
    while ((match = relRegex.exec(trimmed)) !== null) {
      const from = match[1];
      const to = match[2];
      const label = match[3]?.trim();

      for (const tbl of [from, to]) {
        if (!tableMap.has(tbl)) {
          const node: CanvasNode = {
            id: `erd-${tbl}`,
            type: "erdTable",
            position: {
              x: 60 + (idx % 3) * 300,
              y: 60 + Math.floor(idx / 3) * 230,
            },
            data: {
              label: tbl.toLowerCase(),
              variant: "erd-table",
              columns: [{ name: "id", type: "UUID", primaryKey: true }],
            },
          };
          idx++;
          nodes.push(node);
          tableMap.set(tbl, node);
        }
      }

      edges.push({
        id: `m-edge-${relIdx++}`,
        source: `erd-${from}`,
        target: `erd-${to}`,
        label,
      });
    }

    return { kind: "erd", nodes, edges };
  }

  // Flowchart / sequence fallback
  const nodeMap = new Map<string, CanvasNode>();
  const edges: CanvasEdge[] = [];
  let idx = 0;

  const ensureNode = (id: string, label?: string) => {
    const existing = nodeMap.get(id);
    if (existing) {
      if (label) existing.data.label = label;
      return existing;
    }
    const created: CanvasNode = {
      id,
      type: "diagramShape",
      position: {
        x: 80 + (idx % 3) * 260,
        y: 80 + Math.floor(idx / 3) * 160,
      },
      data: {
        label: label ?? id,
        variant: "service",
      },
    };
    idx++;
    nodeMap.set(id, created);
    return created;
  };

  const lines = trimmed.split("\n").map((l) => l.trim());
  let edgeIdx = 0;

  for (const line of lines) {
    if (
      !line ||
      line.startsWith("%%") ||
      /^(flowchart|graph|sequenceDiagram)\b/i.test(line)
    ) {
      continue;
    }

    const edgeMatch =
      /^([a-zA-Z0-9_]+)(?:\["?([^"\]]+)"?\]|\(([^)]+)\))?\s*--[->]+\s*(?:\|([^|]+)\|\s*)?([a-zA-Z0-9_]+)(?:\["?([^"\]]+)"?\]|\(([^)]+)\))?/.exec(
        line,
      );

    if (edgeMatch) {
      const fromId = edgeMatch[1];
      const fromLabel = edgeMatch[2] ?? edgeMatch[3];
      const edgeLabel = edgeMatch[4]?.trim();
      const toId = edgeMatch[5];
      const toLabel = edgeMatch[6] ?? edgeMatch[7];

      ensureNode(fromId, fromLabel);
      ensureNode(toId, toLabel);
      edges.push({
        id: `m-flow-${edgeIdx++}`,
        source: fromId,
        target: toId,
        label: edgeLabel,
      });
      continue;
    }

    const nodeMatch =
      /^([a-zA-Z0-9_]+)(?:\["?([^"\]]+)"?\]|\(([^)]+)\))/.exec(line);
    if (nodeMatch) {
      ensureNode(nodeMatch[1], nodeMatch[2] ?? nodeMatch[3]);
    }
  }

  return {
    kind: "architecture",
    nodes: Array.from(nodeMap.values()),
    edges,
  };
};
