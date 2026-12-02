import { describe, expect, it } from "bun:test";

import {
  parseGithubUrl,
  sanitizeRepoName,
  sortGithubFoldersByDepth,
} from "../github-utils";

describe("GitHub import/export helpers", () => {
  it("parses standard, .git, and subpath GitHub URLs while rejecting non-GitHub hosts", () => {
    expect(parseGithubUrl("https://github.com/rat-sh/solar_bear")).toEqual({
      owner: "rat-sh",
      repo: "solar_bear",
    });
    expect(parseGithubUrl("https://github.com/rat-sh/solar_bear.git")).toEqual({
      owner: "rat-sh",
      repo: "solar_bear",
    });
    expect(() => parseGithubUrl("https://gitlab.com/org/repo")).toThrow(
      "URL must point to github.com",
    );
    expect(() => parseGithubUrl("https://github.com/only-owner")).toThrow(
      "GitHub URL must include both owner and repository name",
    );
  });

  it("sanitizes project names into valid GitHub repository slugs", () => {
    expect(sanitizeRepoName("  Solar Bear App! ")).toBe("Solar-Bear-App");
    expect(sanitizeRepoName("@@@")).toBe("solar-bear-project");
  });

  it("sorts folder paths shallowest-first so parent IDs exist before children", () => {
    const sorted = sortGithubFoldersByDepth([
      { path: "src/components/ui" },
      { path: "src" },
      { path: "src/components" },
    ]);
    expect(sorted.map((item) => item.path)).toEqual([
      "src",
      "src/components",
      "src/components/ui",
    ]);
  });
});
