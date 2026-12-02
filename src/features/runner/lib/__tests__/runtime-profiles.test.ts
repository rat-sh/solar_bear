import { describe, expect, it } from "bun:test";

import {
  detectRunnerLanguage,
  isRunnableFile,
  isSqlFileName,
  RUNNER_PROFILES,
} from "../runtime-profiles";

describe("predefined DSA & SQL runtime profiles", () => {
  it("auto-detects C, C++, Java, Python, JS/TS, and SQL dialects cleanly", () => {
    expect(detectRunnerLanguage("two_sum.cpp")).toBe("cpp");
    expect(detectRunnerLanguage("array.c")).toBe("c");
    expect(detectRunnerLanguage("Main.java")).toBe("java");
    expect(detectRunnerLanguage("dfs.py")).toBe("python");
    expect(detectRunnerLanguage("index.ts")).toBe("typescript");
    expect(detectRunnerLanguage("query.sql", "postgres")).toBe("postgres");
    expect(detectRunnerLanguage("query.sql", "mysql")).toBe("mysql");
    expect(detectRunnerLanguage("query.sql", "sqlite")).toBe("sqlite");
    expect(detectRunnerLanguage("notes.md")).toBeNull();
  });

  it("identifies runnable vs non-runnable files and SQL dialects", () => {
    expect(isRunnableFile("Solution.java")).toBe(true);
    expect(isRunnableFile("README.md")).toBe(false);
    expect(isSqlFileName("schema.sql")).toBe(true);
    expect(isSqlFileName("dfs.py")).toBe(false);
    expect(RUNNER_PROFILES.cpp.image).toBe("gcc:14-bookworm");
    expect(RUNNER_PROFILES.mysql.isSql).toBe(true);
  });
});
