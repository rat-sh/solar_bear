export interface OutlineSymbol {
  name: string;
  kind: "class" | "function" | "method" | "table" | "type";
  line: number;
}

export function extractFileOutline(
  fileName: string,
  content: string,
): OutlineSymbol[] {
  const symbols: OutlineSymbol[] = [];
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const lines = content.split(/\r?\n/);

  lines.forEach((lineText, idx) => {
    const line = idx + 1;
    let match: RegExpMatchArray | null = null;

    if (ext === "sql" || ext === "pgsql" || ext === "mysql" || ext === "sqlite") {
      if (
        (match = lineText.match(
          /^\s*CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|FUNCTION|PROCEDURE)\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z0-9_."`]+)/i,
        ))
      ) {
        symbols.push({
          name: match[1].replace(/["`]/g, ""),
          kind: "table",
          line,
        });
      }
      return;
    }

    if (ext === "py") {
      if ((match = lineText.match(/^\s*class\s+([A-Za-z_][A-Za-z0-9_]*)\b/))) {
        symbols.push({ name: match[1], kind: "class", line });
      } else if (
        (match = lineText.match(/^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/))
      ) {
        const indented = /^\s{2,}/.test(lineText);
        symbols.push({
          name: match[1],
          kind: indented ? "method" : "function",
          line,
        });
      }
      return;
    }

    if (ext === "java" || ext === "cpp" || ext === "cc" || ext === "cxx" || ext === "c" || ext === "h" || ext === "hpp") {
      if ((match = lineText.match(/^\s*(?:public\s+|private\s+|protected\s+)?(?:static\s+|final\s+)?(?:class|struct|interface|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/))) {
        symbols.push({ name: match[1], kind: "class", line });
      } else if (
        (match = lineText.match(
          /^\s*(?:(?:public|private|protected|static|virtual|inline|constexpr|final)\s+)*[A-Za-z0-9_:<>*&\s]+\s+([A-Za-z_~][A-Za-z0-9_]*)\s*\([^;]*\)\s*(?:const\s*)?(?:\{|throws|$)/,
        ))
      ) {
        const name = match[1];
        if (!["if", "for", "while", "switch", "catch"].includes(name)) {
          symbols.push({ name, kind: "function", line });
        }
      }
      return;
    }

    // JS / TS fallback
    if (
      (match = lineText.match(
        /^\s*(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
      ))
    ) {
      symbols.push({ name: match[1], kind: "class", line });
    } else if (
      (match = lineText.match(
        /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/,
      ))
    ) {
      symbols.push({ name: match[1], kind: "function", line });
    } else if (
      (match = lineText.match(
        /^\s*(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/,
      ))
    ) {
      symbols.push({ name: match[1], kind: "function", line });
    } else if (
      (match = lineText.match(
        /^\s*(?:export\s+)?(?:interface|type)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
      ))
    ) {
      symbols.push({ name: match[1], kind: "type", line });
    }
  });

  return symbols;
}
