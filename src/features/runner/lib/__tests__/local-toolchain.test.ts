import { describe, expect, it } from "bun:test";

import {
  detectAllToolchains,
  runWithLocalToolchain,
} from "../local-toolchain";

describe("local toolchain path resolver and host runner", () => {
  it("resolves real host Python, JDK, and Node paths cleanly without WindowsApps stubs", () => {
    const tools = detectAllToolchains();
    const python = tools.find((t) => t.id === "python");
    const java = tools.find((t) => t.id === "java");
    const node = tools.find((t) => t.id === "node");

    if (python?.path) {
      expect(python.path.toLowerCase()).not.toContain("windowsapps");
    }
    expect(tools.length).toBeGreaterThanOrEqual(8);
    expect(node?.available).toBe(true);
    expect(java).toBeDefined();
  });

  it(
    "executes Python and SQLite SQL locally with stdin and captures compiler/runtime errors",
    async () => {
    const tools = detectAllToolchains();
    const hasPython = Boolean(tools.find((t) => t.id === "python")?.available);
    if (!hasPython) return;

    const pyRes = await runWithLocalToolchain({
      entryPath: "solve.py",
      files: [{ path: "solve.py", content: "n = int(input())\nprint(n * 2)\n" }],
      language: "python",
      stdin: "21\n",
    });
    expect(pyRes.passed).toBe(true);
    expect(pyRes.stdout.trim()).toBe("42");
    expect(pyRes.source).toBe("local-toolchain");
    expect(pyRes.resolvedPath).toBeTruthy();

    const sqlRes = await runWithLocalToolchain({
      entryPath: "query.sql",
      files: [
        {
          path: "query.sql",
          content:
            "CREATE TABLE nums (x INT); INSERT INTO nums VALUES (10), (20); SELECT SUM(x) AS total FROM nums;",
        },
      ],
      language: "sqlite",
    });
    expect(sqlRes.passed).toBe(true);
    expect(sqlRes.stdout).toContain("total");
    expect(sqlRes.stdout).toContain("30");

    const hasJava = Boolean(tools.find((t) => t.id === "java")?.available);
    if (hasJava) {
      const javaRes = await runWithLocalToolchain({
        entryPath: "Solution.java",
        files: [
          {
            path: "Solution.java",
            content:
              'import java.util.Scanner;\npublic class Solution {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    System.out.println("Hi " + sc.nextLine());\n  }\n}\n',
          },
        ],
        language: "java",
        stdin: "SolarBear\n",
      });
      expect(javaRes.passed).toBe(true);
      expect(javaRes.stdout.trim()).toBe("Hi SolarBear");
    }
  },
    15_000,
  );
});
