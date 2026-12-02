import { NonRetriableError } from "inngest";
import ky from "ky";
import { Octokit } from "octokit";

import { inngest } from "@/inngest/client";
import { getInternalConvexKey } from "@/lib/ai-models";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../convex/_generated/api";
import { Doc, Id } from "../../../../convex/_generated/dataModel";

interface ExportToGithubEvent {
  projectId: Id<"projects">;
  repoName: string;
  visibility: "public" | "private";
  description?: string;
  githubToken: string;
}

type FileWithUrl = Doc<"files"> & {
  storageUrl: string | null;
};

function buildExportPaths(files: FileWithUrl[]): Record<string, FileWithUrl> {
  const fileMap = new Map<Id<"files">, FileWithUrl>(
    files.map((f) => [f._id, f]),
  );

  const getFullPath = (
    file: FileWithUrl,
    visited = new Set<Id<"files">>(),
  ): string => {
    if (!file.parentId || visited.has(file._id)) {
      return file.name;
    }
    visited.add(file._id);
    const parent = fileMap.get(file.parentId);
    if (!parent) return file.name;
    return `${getFullPath(parent, visited)}/${file.name}`;
  };

  const paths: Record<string, FileWithUrl> = {};
  for (const file of files) {
    paths[getFullPath(file)] = file;
  }
  return paths;
}

export const exportToGithub = inngest.createFunction(
  {
    id: "export-to-github",
    triggers: { event: "github/export.repo" },
    cancelOn: [
      {
        event: "github/export.cancel",
        if: "event.data.projectId == async.data.projectId",
      },
    ],
    onFailure: async ({ event, step }) => {
      const internalKey = getInternalConvexKey();
      if (!internalKey) return;

      const eventData = (
        event.data as { event?: { data?: ExportToGithubEvent } }
      )?.event?.data;
      if (!eventData?.projectId) return;

      await step.run("set-failed-status", async () => {
        await convex.mutation(api.system.updateExportStatus, {
          internalKey,
          projectId: eventData.projectId,
          status: "failed",
        });
      });
    },
  },
  async ({ event, step }) => {
    const { projectId, repoName, visibility, description, githubToken } =
      event.data as ExportToGithubEvent;

    const internalKey = getInternalConvexKey();
    if (!internalKey) {
      throw new NonRetriableError("SOLAR_BEAR_INTERNAL_KEY is not configured");
    }

    await step.run("set-exporting-status", async () => {
      await convex.mutation(api.system.updateExportStatus, {
        internalKey,
        projectId,
        status: "exporting",
      });
    });

    const octokit = new Octokit({ auth: githubToken });

    const { data: user } = await step.run("get-github-user", async () => {
      return await octokit.rest.users.getAuthenticated();
    });

    const { data: repo } = await step.run("create-repo", async () => {
      return await octokit.rest.repos.createForAuthenticatedUser({
        name: repoName,
        description: description || "Exported from Solar Bear IDE",
        private: visibility === "private",
        auto_init: true,
      });
    });

    await step.sleep("wait-for-repo-init", "3s");

    const defaultBranch = repo.default_branch || "main";
    const initialCommitSha = await step.run("get-initial-commit", async () => {
      const { data: ref } = await octokit.rest.git.getRef({
        owner: user.login,
        repo: repoName,
        ref: `heads/${defaultBranch}`,
      });
      return ref.object.sha;
    });

    const files = await step.run("fetch-project-files", async () => {
      return (await convex.query(api.system.getProjectFilesWithUrls, {
        internalKey,
        projectId,
      })) as FileWithUrl[];
    });

    const filePaths = buildExportPaths(files);
    const fileEntries = Object.entries(filePaths).filter(
      ([, file]) => file.type === "file",
    );

    if (fileEntries.length === 0) {
      throw new NonRetriableError("No files to export");
    }

    const treeItems = await step.run("create-blobs", async () => {
      const items: {
        path: string;
        mode: "100644";
        type: "blob";
        sha: string;
      }[] = [];

      for (const [path, file] of fileEntries) {
        let content: string;
        let encoding: "utf-8" | "base64" = "utf-8";

        if (file.content !== undefined) {
          content = file.content;
        } else if (file.storageUrl) {
          const response = await ky.get(file.storageUrl);
          const buffer = Buffer.from(await response.arrayBuffer());
          content = buffer.toString("base64");
          encoding = "base64";
        } else {
          continue;
        }

        const { data: blob } = await octokit.rest.git.createBlob({
          owner: user.login,
          repo: repoName,
          content,
          encoding,
        });

        items.push({
          path,
          mode: "100644",
          type: "blob",
          sha: blob.sha,
        });
      }

      return items;
    });

    if (treeItems.length === 0) {
      throw new NonRetriableError("Failed to create any file blobs");
    }

    const { data: tree } = await step.run("create-tree", async () => {
      return await octokit.rest.git.createTree({
        owner: user.login,
        repo: repoName,
        tree: treeItems,
      });
    });

    const { data: commit } = await step.run("create-commit", async () => {
      return await octokit.rest.git.createCommit({
        owner: user.login,
        repo: repoName,
        message: "Initial export from Solar Bear IDE",
        tree: tree.sha,
        parents: [initialCommitSha],
      });
    });

    await step.run("update-branch-ref", async () => {
      return await octokit.rest.git.updateRef({
        owner: user.login,
        repo: repoName,
        ref: `heads/${defaultBranch}`,
        sha: commit.sha,
        force: true,
      });
    });

    await step.run("set-completed-status", async () => {
      await convex.mutation(api.system.updateExportStatus, {
        internalKey,
        projectId,
        status: "completed",
        repoUrl: repo.html_url,
      });
    });

    return {
      success: true,
      repoUrl: repo.html_url,
      filesExported: treeItems.length,
    };
  },
);
