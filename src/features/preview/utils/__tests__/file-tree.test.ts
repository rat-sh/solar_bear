import { describe, expect, it } from "bun:test";

import {
  buildWebContainerFileTree,
  resolvePreviewFilePath,
} from "../file-tree";

describe("WebContainer preview file tree builder", () => {
  it("converts flat Convex parentId hierarchy into nested FileSystemTree", () => {
    const files = [
      { _id: "1", name: "src", type: "folder" as const },
      {
        _id: "2",
        parentId: "1",
        name: "index.ts",
        type: "file" as const,
        content: "console.log('solar bear');",
      },
      {
        _id: "3",
        name: "package.json",
        type: "file" as const,
        content: '{"name":"app"}',
      },
      {
        _id: "4",
        parentId: "1",
        name: "logo.png",
        type: "file" as const,
        storageId: "storage-123",
      },
    ];

    const tree = buildWebContainerFileTree(files);

    expect(tree["package.json"]).toEqual({
      file: { contents: '{"name":"app"}' },
    });
    expect(tree.src).toEqual({
      directory: {
        "index.ts": {
          file: { contents: "console.log('solar bear');" },
        },
      },
    });

    const map = new Map(files.map((f) => [f._id, f]));
    expect(resolvePreviewFilePath(files[1], map)).toBe("src/index.ts");
  });
});
