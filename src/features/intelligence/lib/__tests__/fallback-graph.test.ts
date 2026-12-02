import { describe, expect, it } from "bun:test";

import {
  analyzeLocalBlastRadius,
  buildWorkspacePathIndex,
  searchLocalSymbols,
} from "../fallback-graph";

describe("intelligence fallback graph", () => {
  it("reconstructs POSIX workspace paths from Convex parentId trees", () => {
    const { snapshots, idByPath } = buildWorkspacePathIndex([
      { _id: "f1", name: "src", type: "folder" },
      { _id: "f2", parentId: "f1", name: "lib", type: "folder" },
      {
        _id: "f3",
        parentId: "f2",
        name: "math.ts",
        type: "file",
        content: "export function add(a: number, b: number) { return a + b; }",
      },
      {
        _id: "f4",
        parentId: "f1",
        name: "app.ts",
        type: "file",
        content: 'import { add } from "@/lib/math";\nadd(1, 2);',
      },
    ]);

    expect(snapshots.map((s) => s.path)).toEqual(["src/app.ts", "src/lib/math.ts"]);
    expect(idByPath.get("src/lib/math.ts")).toBe("f3");
  });

  it("computes multi-hop blast radius and proven symbol callers across TS and Python", () => {
    const report = analyzeLocalBlastRadius({
      activePath: "src/lib/tax.ts",
      files: [
        {
          path: "src/lib/tax.ts",
          content:
            "export function computeTax(amount: number) { return amount * 0.1; }\nexport interface Invoice { total: number; }",
        },
        {
          path: "src/services/billing.ts",
          content:
            'import { computeTax } from "@/lib/tax";\nexport function bill(x: number) { return computeTax(x); }',
        },
        {
          path: "src/routes/checkout.ts",
          content:
            'import { bill } from "../services/billing";\nexport function runCheckout() { return bill(50); }',
        },
        {
          path: "src/app/page.tsx",
          content: 'import { runCheckout } from "../routes/checkout";\nrunCheckout();',
        },
      ],
    });

    expect(report.impact).toEqual([
      {
        id: "file:src/services/billing.ts",
        kind: "file",
        name: "src/services/billing.ts",
        path: "src/services/billing.ts",
        distance: 1,
      },
      {
        id: "file:src/routes/checkout.ts",
        kind: "file",
        name: "src/routes/checkout.ts",
        path: "src/routes/checkout.ts",
        distance: 2,
      },
      {
        id: "file:src/app/page.tsx",
        kind: "file",
        name: "src/app/page.tsx",
        path: "src/app/page.tsx",
        distance: 3,
      },
    ]);
    expect(report.stats.maxHop).toBe(3);

    const taxSymbol = report.symbols.find((s) => s.name === "computeTax");
    expect(taxSymbol?.callers).toHaveLength(1);
    expect(taxSymbol?.callers[0]).toMatchObject({
      path: "src/services/billing.ts",
      tier: "proven",
    });
  });

  it("resolves Python relative imports and supports symbol search", () => {
    const files = [
      {
        path: "pkg/core.py",
        content: "def normalize_name(value: str) -> str:\n    return value.strip()",
      },
      {
        path: "pkg/handlers/user.py",
        content: "from ..core import normalize_name\n\ndef handle(v: str):\n    return normalize_name(v)",
      },
    ];

    const report = analyzeLocalBlastRadius({
      files,
      activePath: "pkg/core.py",
      query: "normalize",
    });

    expect(report.impact).toHaveLength(1);
    expect(report.impact[0]?.path).toBe("pkg/handlers/user.py");
    expect(report.impact[0]?.distance).toBe(1);

    const search = searchLocalSymbols(files, "normalize");
    expect(search.some((item) => item.name === "normalize_name" && item.path === "pkg/core.py")).toBe(
      true,
    );
  });
});
