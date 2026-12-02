export interface ParsedGithubRepo {
  owner: string;
  repo: string;
}

export function parseGithubUrl(rawUrl: string): ParsedGithubRepo {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid GitHub repository URL");
  }

  if (
    parsed.hostname !== "github.com" &&
    parsed.hostname !== "www.github.com"
  ) {
    throw new Error("URL must point to github.com");
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    throw new Error("GitHub URL must include both owner and repository name");
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");
  if (!owner || !repo) {
    throw new Error("Invalid GitHub owner or repository name");
  }

  return { owner, repo };
}

export function sanitizeRepoName(rawName: string): string {
  const sanitized = rawName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/^-+|-+$/g, "");
  return sanitized || "solar-bear-project";
}

export function sortGithubFoldersByDepth<T extends { path?: string }>(
  folders: T[],
): T[] {
  return [...folders].sort((a, b) => {
    const aDepth = a.path ? a.path.split("/").filter(Boolean).length : 0;
    const bDepth = b.path ? b.path.split("/").filter(Boolean).length : 0;
    return aDepth - bDepth;
  });
}
