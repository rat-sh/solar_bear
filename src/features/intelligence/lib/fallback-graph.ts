export interface SnapshotFile {
  path: string;
  content: string;
}

export interface ConvexWorkspaceNode {
  _id: string;
  parentId?: string;
  name: string;
  type: "file" | "folder";
  content?: string;
}

export interface ImpactItem {
  id: string;
  kind: string;
  name: string;
  path: string | null;
  distance: number;
}

export interface CallerItem {
  id: string;
  kind: string;
  name: string;
  path: string | null;
  line?: number | null;
  tier?: string | null;
  confidence?: number;
}

export interface SymbolCallersGroup {
  id: string;
  kind: string;
  name: string;
  line?: number | null;
  callers: CallerItem[];
}

export interface SearchItem {
  id: string;
  kind: string;
  name: string;
  path: string | null;
  line?: number | null;
}

export interface IntelligenceReport {
  engine: "python-fastapi" | "local-ts-fallback";
  engineNote?: string;
  activePath: string;
  impact: ImpactItem[];
  symbols: SymbolCallersGroup[];
  searchResults: SearchItem[];
  stats: {
    indexedFiles: number;
    impactCount: number;
    maxHop: number;
    totalCallers: number;
  };
}

interface DefinedSymbol {
  id: string;
  kind: string;
  name: string;
  path: string;
  line: number;
}

const JS_TS_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
const PY_EXTS = [".py"];

export function buildWorkspacePathIndex(
  nodes: ConvexWorkspaceNode[],
): {
  snapshots: SnapshotFile[];
  pathById: Map<string, string>;
  idByPath: Map<string, string>;
} {
  const byId = new Map(nodes.map((node) => [node._id, node]));
  const memo = new Map<string, string>();

  const resolvePath = (id: string, visiting = new Set<string>()): string => {
    const cached = memo.get(id);
    if (cached) return cached;
    const node = byId.get(id);
    if (!node) return "";
    if (!node.parentId || visiting.has(id)) {
      memo.set(id, node.name);
      return node.name;
    }
    visiting.add(id);
    const parentPath = resolvePath(node.parentId, visiting);
    visiting.delete(id);
    const full = parentPath ? `${parentPath}/${node.name}` : node.name;
    memo.set(id, full);
    return full;
  };

  const snapshots: SnapshotFile[] = [];
  const pathById = new Map<string, string>();
  const idByPath = new Map<string, string>();

  for (const node of nodes) {
    const fullPath = resolvePath(node._id).replace(/^\/+/, "");
    pathById.set(node._id, fullPath);
    if (node.type === "file") {
      idByPath.set(fullPath, node._id);
      snapshots.push({ path: fullPath, content: node.content ?? "" });
    }
  }

  snapshots.sort((a, b) => a.path.localeCompare(b.path));
  return { snapshots, pathById, idByPath };
}

function normalizePosix(parts: string[]): string {
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join("/");
}

function probeCandidatePaths(base: string, knownPaths: Set<string>, exts: string[]): string | null {
  const clean = normalizePosix(base.split("/"));
  if (knownPaths.has(clean)) return clean;
  for (const ext of exts) {
    if (knownPaths.has(`${clean}${ext}`)) return `${clean}${ext}`;
  }
  for (const ext of exts) {
    if (knownPaths.has(`${clean}/index${ext}`)) return `${clean}/index${ext}`;
  }
  return null;
}

function resolveImportSpecifier(
  fromPath: string,
  specifier: string,
  knownPaths: Set<string>,
): string | null {
  const fromDir = fromPath.includes("/") ? fromPath.slice(0, fromPath.lastIndexOf("/")) : "";

  if (specifier.startsWith(".")) {
    const targetBase = fromDir ? `${fromDir}/${specifier}` : specifier;
    return probeCandidatePaths(targetBase, knownPaths, [...JS_TS_EXTS, ...PY_EXTS]);
  }

  if (specifier.startsWith("@/")) {
    const stripped = specifier.slice(2);
    return (
      probeCandidatePaths(`src/${stripped}`, knownPaths, JS_TS_EXTS) ??
      probeCandidatePaths(stripped, knownPaths, JS_TS_EXTS)
    );
  }

  if (specifier.includes("/") && !specifier.startsWith("http")) {
    return probeCandidatePaths(specifier, knownPaths, JS_TS_EXTS);
  }

  return null;
}

function resolvePythonImport(
  fromPath: string,
  moduleSpec: string,
  knownPaths: Set<string>,
): string | null {
  const fromDir = fromPath.includes("/") ? fromPath.slice(0, fromPath.lastIndexOf("/")) : "";
  const leadingDots = moduleSpec.match(/^\.+/)?.[0].length ?? 0;

  if (leadingDots > 0) {
    const dirs = fromDir ? fromDir.split("/") : [];
    const ascents = Math.max(0, leadingDots - 1);
    const anchor = dirs.slice(0, Math.max(0, dirs.length - ascents)).join("/");
    const modPath = moduleSpec.slice(leadingDots).replaceAll(".", "/");
    const joined = [anchor, modPath].filter(Boolean).join("/");
    return (
      probeCandidatePaths(joined, knownPaths, PY_EXTS) ??
      (knownPaths.has(`${joined}/__init__.py`) ? `${joined}/__init__.py` : null)
    );
  }

  const slashPath = moduleSpec.replaceAll(".", "/");
  return (
    probeCandidatePaths(slashPath, knownPaths, PY_EXTS) ??
    probeCandidatePaths(`src/${slashPath}`, knownPaths, PY_EXTS) ??
    (knownPaths.has(`${slashPath}/__init__.py`) ? `${slashPath}/__init__.py` : null)
  );
}

function extractImportsForFile(file: SnapshotFile, knownPaths: Set<string>): string[] {
  const targets = new Set<string>();
  const isPy = file.path.endsWith(".py");

  if (isPy) {
    const pyFromRe = /^\s*from\s+(\.+[A-Za-z0-9_.]*|[A-Za-z0-9_.]+)\s+import\s+/gm;
    const pyImportRe = /^\s*import\s+([A-Za-z0-9_.,\s]+)/gm;
    for (const match of file.content.matchAll(pyFromRe)) {
      const resolved = resolvePythonImport(file.path, match[1], knownPaths);
      if (resolved && resolved !== file.path) targets.add(resolved);
    }
    for (const match of file.content.matchAll(pyImportRe)) {
      for (const rawMod of match[1].split(",")) {
        const mod = rawMod.trim().split(/\s+as\s+/)[0]?.trim();
        if (!mod) continue;
        const resolved = resolvePythonImport(file.path, mod, knownPaths);
        if (resolved && resolved !== file.path) targets.add(resolved);
      }
    }
    return [...targets];
  }

  const jsImportRe =
    /(?:import|export)\s+(?:[^"'`]+?\s+from\s+)?["']([^"']+)["']|(?:import|require)\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of file.content.matchAll(jsImportRe)) {
    const spec = match[1] ?? match[2];
    if (!spec) continue;
    const resolved = resolveImportSpecifier(file.path, spec, knownPaths);
    if (resolved && resolved !== file.path) targets.add(resolved);
  }

  return [...targets];
}

function extractSymbolsForFile(file: SnapshotFile): DefinedSymbol[] {
  const symbols: DefinedSymbol[] = [];
  const seen = new Set<string>();
  const lines = file.content.split(/\r?\n/);
  const isPy = file.path.endsWith(".py");

  lines.forEach((lineText, idx) => {
    const lineNo = idx + 1;
    let match: RegExpMatchArray | null = null;
    let kind = "function";

    if (isPy) {
      if ((match = lineText.match(/^\s*class\s+([A-Za-z_][A-Za-z0-9_]*)\b/))) {
        kind = "class";
      } else if ((match = lineText.match(/^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/))) {
        kind = "function";
      }
    } else if (
      (match = lineText.match(/^\s*(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/))
    ) {
      kind = "class";
    } else if (
      (match = lineText.match(
        /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/,
      ))
    ) {
      kind = "function";
    } else if (
      (match = lineText.match(
        /^\s*(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/,
      ))
    ) {
      kind = "function";
    } else if (
      (match = lineText.match(/^\s*(?:export\s+)?(?:interface|type)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/))
    ) {
      kind = "type";
    }

    const name = match?.[1];
    if (!name || seen.has(`${kind}:${name}:${lineNo}`)) return;
    seen.add(`${kind}:${name}:${lineNo}`);
    symbols.push({
      id: `symbol:${file.path}#${name}`,
      kind,
      name,
      path: file.path,
      line: lineNo,
    });
  });

  return symbols;
}

export function searchLocalSymbols(
  files: SnapshotFile[],
  query: string,
  limit = 40,
): SearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const matches: SearchItem[] = [];
  for (const file of files) {
    if (file.path.toLowerCase().includes(q)) {
      matches.push({
        id: `file:${file.path}`,
        kind: "file",
        name: file.path,
        path: file.path,
        line: null,
      });
    }
    for (const sym of extractSymbolsForFile(file)) {
      if (sym.name.toLowerCase().includes(q)) {
        matches.push({
          id: sym.id,
          kind: sym.kind,
          name: sym.name,
          path: sym.path,
          line: sym.line,
        });
      }
    }
    if (matches.length >= limit) break;
  }

  return matches.slice(0, limit);
}

export function analyzeLocalBlastRadius(params: {
  files: SnapshotFile[];
  activePath: string;
  query?: string;
  hops?: number;
  limit?: number;
}): IntelligenceReport {
  const { files, activePath, query = "", hops = 6, limit = 200 } = params;
  const knownPaths = new Set(files.map((f) => f.path));

  // Reverse dependency map: targetFile -> files importing targetFile
  const reverseDeps = new Map<string, Set<string>>();
  for (const file of files) {
    const importedTargets = extractImportsForFile(file, knownPaths);
    for (const target of importedTargets) {
      const dependents = reverseDeps.get(target) ?? new Set<string>();
      dependents.add(file.path);
      reverseDeps.set(target, dependents);
    }
  }

  // BFS transitive impact from activePath
  const distances = new Map<string, number>([[activePath, 0]]);
  let frontier: string[] = knownPaths.has(activePath) ? [activePath] : [];

  for (let hop = 1; hop <= hops; hop++) {
    if (frontier.length === 0) break;
    const nextFrontier: string[] = [];
    for (const curr of frontier) {
      const importers = reverseDeps.get(curr);
      if (!importers) continue;
      for (const dependent of importers) {
        if (distances.has(dependent)) continue;
        distances.set(dependent, hop);
        nextFrontier.push(dependent);
      }
    }
    frontier = nextFrontier;
  }

  distances.delete(activePath);
  const impact: ImpactItem[] = [...distances.entries()]
    .sort((a, b) => (a[1] !== b[1] ? a[1] - b[1] : a[0].localeCompare(b[0])))
    .slice(0, limit)
    .map(([filePath, distance]) => ({
      id: `file:${filePath}`,
      kind: "file",
      name: filePath,
      path: filePath,
      distance,
    }));

  // Defined symbols in activePath + callers across workspace
  const activeFile = files.find((f) => f.path === activePath);
  const definedSymbols = activeFile ? extractSymbolsForFile(activeFile) : [];
  const symbolsByName = new Map<string, number>();
  for (const file of files) {
    for (const sym of extractSymbolsForFile(file)) {
      symbolsByName.set(sym.name, (symbolsByName.get(sym.name) ?? 0) + 1);
    }
  }

  const symbols: SymbolCallersGroup[] = definedSymbols.slice(0, 12).map((sym) => {
    const callPattern = new RegExp(`\\b${sym.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\(`);
    const callers: CallerItem[] = [];
    const nameCount = symbolsByName.get(sym.name) ?? 1;

    for (const file of files) {
      if (file.path === activePath) continue;
      const lines = file.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (!callPattern.test(lines[i])) continue;
        const importsTarget = extractImportsForFile(file, knownPaths).includes(activePath);
        const tier = importsTarget && nameCount === 1 ? "proven" : "ambiguous";
        callers.push({
          id: `file:${file.path}:${i + 1}`,
          kind: "file",
          name: file.path,
          path: file.path,
          line: i + 1,
          tier,
          confidence: tier === "proven" ? 1.0 : 0.5,
        });
        break;
      }
    }

    return {
      id: sym.id,
      kind: sym.kind,
      name: sym.name,
      line: sym.line,
      callers,
    };
  });

  const maxHop = impact.reduce((acc, item) => Math.max(acc, item.distance), 0);
  const totalCallers = symbols.reduce((acc, group) => acc + group.callers.length, 0);

  return {
    engine: "local-ts-fallback",
    activePath,
    impact,
    symbols,
    searchResults: query ? searchLocalSymbols(files, query) : [],
    stats: {
      indexedFiles: files.length,
      impactCount: impact.length,
      maxHop,
      totalCallers,
    },
  };
}
