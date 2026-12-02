import { CanvasEdge, CanvasNode } from "./types";

const escapeXml = (str: string) =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const buildCanvasSvgString = (
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): string => {
  if (nodes.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240" viewBox="0 0 600 240"><rect width="600" height="240" fill="#18181b"/><text x="300" y="120" fill="#a1a1aa" font-family="sans-serif" font-size="14" text-anchor="middle">Empty Solar Bear Canvas</text></svg>`;
  }

  const padding = 60;
  const nodeWidth = 210;
  const getHeight = (n: CanvasNode) =>
    n.type === "erdTable"
      ? 52 + Math.max(1, n.data.columns?.length ?? 1) * 20
      : 68;

  const minX = Math.min(...nodes.map((n) => n.position.x)) - padding;
  const minY = Math.min(...nodes.map((n) => n.position.y)) - padding;
  const maxX = Math.max(...nodes.map((n) => n.position.x + nodeWidth)) + padding;
  const maxY =
    Math.max(...nodes.map((n) => n.position.y + getHeight(n))) + padding;

  const width = Math.max(480, Math.ceil(maxX - minX));
  const height = Math.max(320, Math.ceil(maxY - minY));

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const edgeSvg = edges
    .map((edge) => {
      const from = nodeMap.get(edge.source);
      const to = nodeMap.get(edge.target);
      if (!from || !to) return "";

      const x1 = from.position.x + nodeWidth - minX;
      const y1 = from.position.y + getHeight(from) / 2 - minY;
      const x2 = to.position.x - minX;
      const y2 = to.position.y + getHeight(to) / 2 - minY;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;

      const labelSvg = edge.label
        ? `<text x="${mx}" y="${my - 6}" fill="#fbbf24" font-family="sans-serif" font-size="11" text-anchor="middle">${escapeXml(edge.label)}</text>`
        : "";

      return `<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" stroke="#71717a" stroke-width="1.8" fill="none" marker-end="url(#arrow)" />${labelSvg}`;
    })
    .join("");

  const nodeSvg = nodes
    .map((node) => {
      const x = node.position.x - minX;
      const y = node.position.y - minY;
      const h = getHeight(node);
      const title = escapeXml(node.data.label);

      if (node.type === "erdTable") {
        const cols = (node.data.columns ?? [])
          .map((c, idx) => {
            const colY = y + 46 + idx * 20;
            const badge = c.primaryKey ? "PK " : "";
            return `<text x="${x + 12}" y="${colY}" fill="#e4e4e7" font-family="monospace" font-size="11">${escapeXml(badge + c.name)}</text><text x="${x + nodeWidth - 12}" y="${colY}" fill="#a1a1aa" font-family="monospace" font-size="10" text-anchor="end">${escapeXml(c.type)}</text>`;
          })
          .join("");

        return `<g><rect x="${x}" y="${y}" width="${nodeWidth}" height="${h}" rx="8" fill="#18181b" stroke="#f59e0b" stroke-width="1.4"/><rect x="${x}" y="${y}" width="${nodeWidth}" height="28" rx="8" fill="#27272a"/><text x="${x + 12}" y="${y + 18}" fill="#fafafa" font-family="sans-serif" font-size="12" font-weight="600">${title}</text>${cols}</g>`;
      }

      const sub = escapeXml(node.data.subtitle ?? node.data.variant);
      return `<g><rect x="${x}" y="${y}" width="${nodeWidth}" height="${h}" rx="10" fill="#18181b" stroke="#3f3f46" stroke-width="1.5"/><text x="${x + 14}" y="${y + 26}" fill="#fafafa" font-family="sans-serif" font-size="13" font-weight="600">${title}</text><text x="${x + 14}" y="${y + 46}" fill="#a1a1aa" font-family="sans-serif" font-size="11">${sub}</text></g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
      <path d="M0,0 L0,6 L9,3 z" fill="#71717a" />
    </marker>
  </defs>
  <rect width="${width}" height="${height}" fill="#141418" />
  ${edgeSvg}
  ${nodeSvg}
</svg>`;
};

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const exportCanvasAsSvg = (
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  filename = "solar-bear-diagram.svg",
) => {
  const svg = buildCanvasSvgString(nodes, edges);
  downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename);
};

export const exportCanvasAsPng = async (
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  filename = "solar-bear-diagram.png",
) => {
  const svg = buildCanvasSvgString(nodes, edges);
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to rasterize diagram"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.width * 2;
    canvas.height = img.height * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!pngBlob) throw new Error("PNG encoding failed");
    downloadBlob(pngBlob, filename);
  } finally {
    URL.revokeObjectURL(url);
  }
};
