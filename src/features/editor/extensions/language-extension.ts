import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { MySQL, PostgreSQL, sql, SQLite } from "@codemirror/lang-sql";
import { Extension } from "@codemirror/state";

export type SqlDialectId = "postgres" | "mysql" | "sqlite";

export const getLanguageExtension = (
  filename: string,
  sqlDialect: SqlDialectId = "postgres",
): Extension => {
  const ext = filename.split(".").pop()?.toLowerCase();

  switch (ext) {
    case "js":
    case "mjs":
    case "cjs":
      return javascript();
    case "jsx":
      return javascript({ jsx: true });
    case "ts":
    case "mts":
    case "cts":
      return javascript({ typescript: true });
    case "tsx":
      return javascript({ typescript: true, jsx: true });
    case "html":
    case "htm":
      return html();
    case "css":
      return css();
    case "json":
    case "jsonc":
      return json();
    case "md":
    case "mdx":
      return markdown();
    case "py":
      return python();
    case "c":
    case "h":
    case "cpp":
    case "cc":
    case "cxx":
    case "hpp":
    case "hh":
      return cpp();
    case "java":
      return java();
    case "sql":
    case "pgsql":
    case "mysql":
    case "sqlite": {
      const dialect =
        ext === "mysql" || sqlDialect === "mysql"
          ? MySQL
          : ext === "sqlite" || sqlDialect === "sqlite"
            ? SQLite
            : PostgreSQL;
      return sql({ dialect });
    }
    default:
      return [];
  }
};
