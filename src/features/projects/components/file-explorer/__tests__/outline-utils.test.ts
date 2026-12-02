import { describe, expect, it } from "bun:test";

import { extractFileOutline } from "../outline-utils";

describe("file outline symbol extractor", () => {
  it("extracts Python classes/functions, Java/C++ declarations, and SQL tables", () => {
    expect(
      extractFileOutline(
        "sol.py",
        "class Solution:\n    def twoSum(self, nums):\n        return []\ndef helper():\n    pass\n",
      ),
    ).toEqual([
      { name: "Solution", kind: "class", line: 1 },
      { name: "twoSum", kind: "method", line: 2 },
      { name: "helper", kind: "function", line: 4 },
    ]);

    expect(
      extractFileOutline(
        "Solution.java",
        "public class Solution {\n  public static void main(String[] args) {\n  }\n}\n",
      ),
    ).toEqual([
      { name: "Solution", kind: "class", line: 1 },
      { name: "main", kind: "function", line: 2 },
    ]);

    expect(
      extractFileOutline(
        "schema.sql",
        "CREATE TABLE IF NOT EXISTS users (id INT);\nCREATE VIEW active_users AS SELECT * FROM users;\n",
      ),
    ).toEqual([
      { name: "users", kind: "table", line: 1 },
      { name: "active_users", kind: "table", line: 2 },
    ]);
  });
});
