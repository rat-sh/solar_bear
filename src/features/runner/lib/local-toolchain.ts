import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  type CodeRunResult,
  type DetectedToolchainEntry,
  RUNNER_PROFILES,
  type RunnerLanguageId,
} from "./runtime-profiles";

const IS_WIN = process.platform === "win32";
const EXE = IS_WIN ? ".exe" : "";

function isUsableBinary(candidatePath: string): boolean {
  try {
    if (!fs.existsSync(candidatePath)) return false;
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile() || stat.size === 0) return false;
    // Skip Windows Store app execution stubs that do not contain a real Python runtime
    if (
      IS_WIN &&
      candidatePath.toLowerCase().includes("\\microsoft\\windowsapps\\python")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function scanSubdirGlobs(parentDirs: string[], relativeSuffixes: string[]): string[] {
  const results: string[] = [];
  for (const parentDir of parentDirs) {
    try {
      if (!fs.existsSync(parentDir)) continue;
      const entries = fs.readdirSync(parentDir, { withFileTypes: true });
      const sorted = entries
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort((a, b) => b.localeCompare(a));
      for (const dirName of sorted) {
        for (const suffix of relativeSuffixes) {
          results.push(path.join(parentDir, dirName, suffix));
        }
      }
    } catch {
      // Ignore unreadable system dirs
    }
  }
  return results;
}

function findOnPath(names: string[]): string[] {
  const pathEnv = process.env.PATH ?? "";
  const sep = IS_WIN ? ";" : ":";
  const dirs = pathEnv.split(sep).filter(Boolean);
  const found: string[] = [];
  for (const dir of dirs) {
    for (const name of names) {
      found.push(path.join(dir, name));
    }
  }
  return found;
}

function pickFirstValid(candidates: Array<string | undefined | null>): string | null {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = path.normalize(candidate);
    if (isUsableBinary(normalized)) {
      return normalized;
    }
  }
  return null;
}

export function resolveJdkTools(): { javac: string | null; java: string | null } {
  const envHomes = [
    process.env.SOLAR_BEAR_JDK_HOME,
    process.env.JAVA_HOME,
  ].filter(Boolean) as string[];

  const wellKnownHomes = IS_WIN
    ? scanSubdirGlobs(
        [
          "C:\\Program Files\\Java",
          "C:\\Program Files\\Eclipse Adoptium",
          "C:\\Program Files\\Microsoft",
          "C:\\Program Files\\Zulu",
        ],
        [path.join("bin", `javac${EXE}`)],
      ).map((p) => path.dirname(path.dirname(p)))
    : [];

  const allHomes = [...envHomes, ...wellKnownHomes];
  const javacCandidates = [
    ...allHomes.map((h) => path.join(h, "bin", `javac${EXE}`)),
    ...findOnPath([`javac${EXE}`]),
  ];
  const javaCandidates = [
    ...allHomes.map((h) => path.join(h, "bin", `java${EXE}`)),
    ...findOnPath([`java${EXE}`]),
  ];

  return {
    javac: pickFirstValid(javacCandidates),
    java: pickFirstValid(javaCandidates),
  };
}

export function resolvePythonBinary(): string | null {
  const localEngineVenv = path.resolve(
    process.cwd(),
    "solar_bear_engine",
    ".venv",
    IS_WIN ? "Scripts" : "bin",
    `python${EXE}`,
  );

  const uvPythonDirs = IS_WIN && process.env.APPDATA
    ? scanSubdirGlobs(
        [path.join(process.env.APPDATA, "uv", "python")],
        [`python${EXE}`],
      )
    : [];

  const windowsInstallDirs =
    IS_WIN && process.env.LOCALAPPDATA
      ? scanSubdirGlobs(
          [
            path.join(process.env.LOCALAPPDATA, "Programs", "Python"),
            "C:\\",
          ],
          [`python${EXE}`],
        )
      : [];

  return pickFirstValid([
    process.env.SOLAR_BEAR_PYTHON_PATH,
    localEngineVenv,
    ...uvPythonDirs,
    ...windowsInstallDirs,
    ...findOnPath([`python3${EXE}`, `python${EXE}`]),
  ]);
}

export function resolveNodeBinary(): string | null {
  return pickFirstValid([
    process.env.SOLAR_BEAR_NODE_PATH,
    IS_WIN ? "C:\\Program Files\\nodejs\\node.exe" : "/usr/local/bin/node",
    ...findOnPath([`node${EXE}`]),
  ]);
}

export function resolveGccBinary(kind: "gcc" | "g++"): string | null {
  const binName = `${kind}${EXE}`;
  const winDirs = IS_WIN
    ? [
        path.join("C:\\msys64\\ucrt64\\bin", binName),
        path.join("C:\\msys64\\mingw64\\bin", binName),
        path.join("C:\\mingw64\\bin", binName),
        path.join("C:\\Program Files\\LLVM\\bin", binName),
      ]
    : [];

  return pickFirstValid([
    kind === "g++" ? process.env.SOLAR_BEAR_GXX_PATH : process.env.SOLAR_BEAR_GCC_PATH,
    ...winDirs,
    ...findOnPath([binName]),
  ]);
}

export function resolveSqlBinary(kind: "psql" | "mysql"): string | null {
  const binName = `${kind}${EXE}`;
  const pgDirs =
    kind === "psql" && IS_WIN
      ? scanSubdirGlobs(["C:\\Program Files\\PostgreSQL"], [path.join("bin", binName)])
      : [];
  const mysqlDirs =
    kind === "mysql" && IS_WIN
      ? scanSubdirGlobs(
          ["C:\\Program Files\\MySQL", "C:\\Program Files\\MariaDB"],
          [path.join("bin", binName)],
        )
      : [];

  return pickFirstValid([
    kind === "psql" ? process.env.SOLAR_BEAR_PSQL_PATH : process.env.SOLAR_BEAR_MYSQL_PATH,
    ...pgDirs,
    ...mysqlDirs,
    ...findOnPath([binName]),
  ]);
}

export function detectAllToolchains(): DetectedToolchainEntry[] {
  const jdk = resolveJdkTools();
  const python = resolvePythonBinary();
  const node = resolveNodeBinary();
  const gxx = resolveGccBinary("g++");
  const gcc = resolveGccBinary("gcc");
  const psql = resolveSqlBinary("psql");
  const mysql = resolveSqlBinary("mysql");

  return [
    { id: "java", label: "Java (javac / java)", path: jdk.javac ?? jdk.java, available: Boolean(jdk.javac && jdk.java) },
    { id: "python", label: "Python 3", path: python, available: Boolean(python) },
    { id: "cpp", label: "C++ (g++)", path: gxx, available: Boolean(gxx) },
    { id: "c", label: "C (gcc)", path: gcc, available: Boolean(gcc) },
    { id: "node", label: "Node.js", path: node, available: Boolean(node) },
    { id: "sqlite", label: "SQLite 3 (via Python)", path: python, available: Boolean(python) },
    { id: "postgres", label: "PostgreSQL (psql)", path: psql, available: Boolean(psql) },
    { id: "mysql", label: "MySQL (mysql)", path: mysql, available: Boolean(mysql) },
  ];
}

function safeResolveTarget(rootDir: string, relPath: string): string {
  const cleaned = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(rootDir, cleaned);
  if (!resolved.startsWith(rootDir + path.sep) && resolved !== rootDir) {
    throw new Error(`Unsafe relative path: ${relPath}`);
  }
  return resolved;
}

function resolveJavaMainClass(entryPath: string, source: string): string {
  const pubMatch = source.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_$]*)\b/);
  const anyMatch = source.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_$]*)\b/);
  const stem = path.basename(entryPath, path.extname(entryPath));
  return pubMatch?.[1] ?? anyMatch?.[1] ?? stem;
}

async function execBinary(params: {
  bin: string;
  args: string[];
  cwd: string;
  stdin?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut: boolean }> {
  return await new Promise((resolve) => {
    const child = spawn(params.bin, params.args, {
      cwd: params.cwd,
      env: params.env ?? process.env,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, params.timeoutMs ?? 15_000);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < 32_000) {
        stdout += chunk.toString("utf-8");
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 32_000) {
        stderr += chunk.toString("utf-8");
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: `${stderr}\n${err.message}`.trim(),
        timedOut,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: code ?? (timedOut ? 124 : 1),
        stdout,
        stderr: timedOut
          ? `${stderr}\nExecution timed out after ${(params.timeoutMs ?? 15_000) / 1000}s.`.trim()
          : stderr,
        timedOut,
      });
    });

    if (child.stdin) {
      if (params.stdin) {
        child.stdin.write(params.stdin);
      }
      child.stdin.end();
    }
  });
}

const LOCAL_SQLITE_SCRIPT = [
  "import sqlite3, sys",
  "sql = open(sys.argv[1], 'r', encoding='utf-8').read()",
  "con = sqlite3.connect(':memory:')",
  "cur = con.cursor()",
  "for stmt in [s.strip() for s in sql.split(';') if s.strip()]:",
  "    cur.execute(stmt)",
  "    if cur.description:",
  "        cols = [d[0] for d in cur.description]",
  "        print(' | '.join(cols))",
  "        print('-' * max(12, len(' | '.join(cols))))",
  "        for row in cur.fetchall():",
  "            print(' | '.join('NULL' if v is None else str(v) for v in row))",
  "con.commit()",
].join("\n");

export async function runWithLocalToolchain(params: {
  entryPath: string;
  files: { path: string; content: string }[];
  language: RunnerLanguageId;
  stdin?: string;
}): Promise<CodeRunResult> {
  const started = Date.now();
  const profile = RUNNER_PROFILES[params.language];
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "solar-bear-run-"));

  try {
    for (const file of params.files) {
      const dest = safeResolveTarget(tempRoot, file.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, file.content, "utf-8");
    }

    const entryAbs = safeResolveTarget(tempRoot, params.entryPath);
    if (!fs.existsSync(entryAbs)) {
      throw new Error(`Entry file not found: ${params.entryPath}`);
    }

    const wrapResult = (
      execRes: { exitCode: number; stdout: string; stderr: string; timedOut: boolean },
      resolvedPath: string,
    ): CodeRunResult => ({
      passed: execRes.exitCode === 0 && !execRes.timedOut,
      exitCode: execRes.exitCode,
      stdout: execRes.stdout,
      stderr: execRes.stderr,
      durationMs: Math.max(1, Date.now() - started),
      timedOut: execRes.timedOut,
      image: `host:${path.basename(resolvedPath)}`,
      language: params.language,
      receiptId: null,
      workspaceHash: null,
      source: "local-toolchain",
      resolvedPath,
      entryPath: params.entryPath,
      ranAt: new Date().toISOString(),
    });

    if (params.language === "python") {
      const py = resolvePythonBinary();
      if (!py) {
        return unavailableResult(
          params.entryPath,
          params.language,
          "Python 3 interpreter not found. Set SOLAR_BEAR_PYTHON_PATH in .env.local or install Python.",
        );
      }
      const res = await execBinary({ bin: py, args: [entryAbs], cwd: tempRoot, stdin: params.stdin });
      return wrapResult(res, py);
    }

    if (params.language === "java") {
      const { javac, java } = resolveJdkTools();
      if (!javac || !java) {
        return unavailableResult(
          params.entryPath,
          params.language,
          "JDK (javac/java) not found. Set JAVA_HOME or SOLAR_BEAR_JDK_HOME in .env.local.",
        );
      }
      const source = fs.readFileSync(entryAbs, "utf-8");
      const mainClass = resolveJavaMainClass(params.entryPath, source);
      const classesDir = path.join(tempRoot, ".classes");
      fs.mkdirSync(classesDir, { recursive: true });

      let sourceForJavac = entryAbs;
      if (path.basename(entryAbs, ".java") !== mainClass) {
        sourceForJavac = path.join(tempRoot, `${mainClass}.java`);
        fs.copyFileSync(entryAbs, sourceForJavac);
      }

      const compileRes = await execBinary({
        bin: javac,
        args: ["-d", classesDir, sourceForJavac],
        cwd: tempRoot,
      });
      if (compileRes.exitCode !== 0) {
        return wrapResult(compileRes, javac);
      }
      const runRes = await execBinary({
        bin: java,
        args: ["-cp", classesDir, mainClass],
        cwd: tempRoot,
        stdin: params.stdin,
      });
      return wrapResult(runRes, java);
    }

    if (params.language === "cpp" || params.language === "c") {
      const compiler = resolveGccBinary(params.language === "cpp" ? "g++" : "gcc");
      if (!compiler) {
        return unavailableResult(
          params.entryPath,
          params.language,
          `${params.language === "cpp" ? "g++" : "gcc"} compiler not found on PATH or C:\\msys64. Install MinGW-w64 / GCC or start Docker Sandbox.`,
        );
      }
      const outBin = path.join(tempRoot, `sol${EXE}`);
      const stdFlag = params.language === "cpp" ? "-std=c++20" : "-std=c17";
      const compileRes = await execBinary({
        bin: compiler,
        args: [stdFlag, "-O2", "-Wall", entryAbs, "-o", outBin],
        cwd: tempRoot,
      });
      if (compileRes.exitCode !== 0) {
        return wrapResult(compileRes, compiler);
      }
      const runRes = await execBinary({ bin: outBin, args: [], cwd: tempRoot, stdin: params.stdin });
      return wrapResult(runRes, compiler);
    }

    if (params.language === "javascript" || params.language === "typescript") {
      const node = resolveNodeBinary();
      if (!node) {
        return unavailableResult(
          params.entryPath,
          params.language,
          "Node.js runtime not found. Install Node.js 22+ or set SOLAR_BEAR_NODE_PATH.",
        );
      }
      const args =
        params.language === "typescript"
          ? ["--experimental-strip-types", entryAbs]
          : [entryAbs];
      const res = await execBinary({ bin: node, args, cwd: tempRoot, stdin: params.stdin });
      return wrapResult(res, node);
    }

    if (params.language === "sqlite") {
      const py = resolvePythonBinary();
      if (!py) {
        return unavailableResult(
          params.entryPath,
          params.language,
          "Python sqlite3 runner not found on host.",
        );
      }
      const res = await execBinary({
        bin: py,
        args: ["-c", LOCAL_SQLITE_SCRIPT, entryAbs],
        cwd: tempRoot,
      });
      return wrapResult(res, `${py} (sqlite3)`);
    }

    // PostgreSQL / MySQL local fallback notice if Docker sandbox is offline
    return unavailableResult(
      params.entryPath,
      params.language,
      `${profile.label} requires Docker Sandbox (solar_bear_engine + Docker Desktop) for an isolated ephemeral server instance, OR switch the SQL dialect dropdown to SQLite 3 to execute SQL immediately with Python.`,
    );
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup races
    }
  }
}

export function unavailableResult(
  entryPath: string,
  language: RunnerLanguageId,
  reason: string,
): CodeRunResult {
  const profile = RUNNER_PROFILES[language];
  return {
    passed: false,
    exitCode: -1,
    stdout: "",
    stderr: reason,
    durationMs: 0,
    timedOut: false,
    image: profile.image,
    language,
    receiptId: null,
    workspaceHash: null,
    source: "unavailable",
    resolvedPath: null,
    entryPath,
    ranAt: new Date().toISOString(),
  };
}
