import type { SqlDialectId } from "@/features/editor/extensions/language-extension";

export type RunnerLanguageId =
  | "python"
  | "cpp"
  | "c"
  | "java"
  | "javascript"
  | "typescript"
  | "postgres"
  | "mysql"
  | "sqlite";

export interface RunnerProfileMeta {
  id: RunnerLanguageId;
  label: string;
  shortLabel: string;
  image: string;
  commandPreview: string;
  isSql?: boolean;
}

export interface CodeRunResult {
  passed: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number | null;
  timedOut: boolean;
  image: string;
  language: RunnerLanguageId;
  receiptId: string | null;
  workspaceHash: string | null;
  source: "docker-sandbox" | "local-toolchain" | "unavailable";
  resolvedPath?: string | null;
  entryPath: string;
  ranAt: string;
}

export interface DetectedToolchainEntry {
  id: string;
  label: string;
  path: string | null;
  available: boolean;
}

export const RUNNER_PROFILES: Record<RunnerLanguageId, RunnerProfileMeta> = {
  python: {
    id: "python",
    label: "Python 3.12",
    shortLabel: "Py 3.12",
    image: "python:3.12-alpine",
    commandPreview: "python <file> < stdin",
  },
  cpp: {
    id: "cpp",
    label: "C++20 (g++)",
    shortLabel: "C++20",
    image: "gcc:14-bookworm",
    commandPreview: "g++ -std=c++20 -O2 <file> && ./sol < stdin",
  },
  c: {
    id: "c",
    label: "C17 (gcc)",
    shortLabel: "C17",
    image: "gcc:14-bookworm",
    commandPreview: "gcc -std=c17 -O2 <file> && ./sol < stdin",
  },
  java: {
    id: "java",
    label: "Java 21 (JDK)",
    shortLabel: "Java 21",
    image: "eclipse-temurin:21-jdk-alpine",
    commandPreview: "javac <file> && java <MainClass> < stdin",
  },
  javascript: {
    id: "javascript",
    label: "Node.js 22 (JS)",
    shortLabel: "Node JS",
    image: "node:22-alpine",
    commandPreview: "node <file> < stdin",
  },
  typescript: {
    id: "typescript",
    label: "Node.js 22 (TS)",
    shortLabel: "Node TS",
    image: "node:22-alpine",
    commandPreview: "node --experimental-strip-types <file>",
  },
  postgres: {
    id: "postgres",
    label: "PostgreSQL 16",
    shortLabel: "Postgres",
    image: "postgres:16-alpine",
    commandPreview: "psql -v ON_ERROR_STOP=1 -f <file>",
    isSql: true,
  },
  mysql: {
    id: "mysql",
    label: "MySQL 8 / MariaDB 11",
    shortLabel: "MySQL",
    image: "mariadb:11",
    commandPreview: "mariadb -t < <file>",
    isSql: true,
  },
  sqlite: {
    id: "sqlite",
    label: "SQLite 3",
    shortLabel: "SQLite",
    image: "python:3.12-alpine",
    commandPreview: "sqlite3 :memory: < <file>",
    isSql: true,
  },
};

export function isSqlFileName(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext === "sql" || ext === "pgsql" || ext === "mysql" || ext === "sqlite";
}

export function detectRunnerLanguage(
  fileName: string,
  sqlDialect: SqlDialectId = "postgres",
): RunnerLanguageId | null {
  const ext = fileName.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "py":
      return "python";
    case "cpp":
    case "cc":
    case "cxx":
    case "hpp":
      return "cpp";
    case "c":
      return "c";
    case "java":
      return "java";
    case "js":
    case "mjs":
    case "cjs":
      return "javascript";
    case "ts":
    case "mts":
      return "typescript";
    case "sql":
      return sqlDialect;
    case "pgsql":
      return "postgres";
    case "mysql":
      return "mysql";
    case "sqlite":
      return "sqlite";
    default:
      return null;
  }
}

export function isRunnableFile(fileName: string): boolean {
  return detectRunnerLanguage(fileName) !== null;
}
