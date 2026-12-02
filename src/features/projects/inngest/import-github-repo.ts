import { NonRetriableError } from "inngest";
import { isBinaryFile } from "isbinaryfile";
import ky from "ky";
import { Octokit } from "octokit";

import { sortGithubFoldersByDepth } from "@/features/projects/lib/github-utils";
import { inngest } from "@/inngest/client";
import { getInternalConvexKey } from "@/lib/ai-models";
import { convex } from "@/lib/convex-client";

import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";

interface ImportGithubRepoEvent {
  owner: string;
  repo: string;
  projectId: Id<"projects">;
  githubToken: string;
}

export const importGithubRepo = inngest.createFunction(
  {
    id: "import-github-repo",
    triggers: { event: "github/import.repo" },
    onFailure: async ({ event, step }) => {
      const internalKey = getInternalConvexKey();
      if (!internalKey) return;

      const eventData = (
        event.data as { event?: { data?: ImportGithubRepoEvent } }
      )?.event?.data;
      if (!eventData?.projectId) return;

      await step.run("set-failed-status", async () => {
        await convex.mutation(api.system.updateImportStatus, {
          internalKey,
          projectId: eventData.projectId,
          status: "failed",
        });
      });
    },
  },
  async ({ event, step }) => {
    const { owner, repo, projectId, githubToken } =
      event.data as ImportGithubRepoEvent;

    const internalKey = getInternalConvexKey();
    if (!internalKey) {
      throw new NonRetriableError("SOLAR_BEAR_INTERNAL_KEY is not configured");
    }

    const octokit = new Octokit({ auth: githubToken });

    await step.run("cleanup-project", async () => {
      await convex.mutation(api.system.cleanup, {
        internalKey,
        projectId,
      });
    });

    const tree = await step.run("fetch-repo-tree", async () => {
      const { data: repoInfo } = await octokit.rest.repos.get({
        owner,
        repo,
      });
      const defaultBranch = repoInfo.default_branch || "main";
      const { data } = await octokit.rest.git.getTree({
        owner,
        repo,
        tree_sha: defaultBranch,
        recursive: "1",
      });
      return data;
    });

    const folders = sortGithubFoldersByDepth(
      tree.tree.filter((item) => item.type === "tree" && item.path),
    );

    const folderIdMap = await step.run("create-folders", async () => {
      const map: Record<string, Id<"files">> = {};

      for (const folder of folders) {
        if (!folder.path) continue;

        const pathParts = folder.path.split("/");
        const name = pathParts.pop()!;
        const parentPath = pathParts.join("/");
        const parentId = parentPath ? map[parentPath] : undefined;

        const folderId = await convex.mutation(api.system.createFolder, {
          internalKey,
          projectId,
          name,
          parentId,
        });

        map[folder.path] = folderId;
      }

      return map;
    });

    const allFiles = tree.tree.filter(
      (item) => item.type === "blob" && item.path && item.sha,
    );

    await step.run("create-files", async () => {
      for (const file of allFiles) {
        if (!file.path || !file.sha) continue;

        try {
          const { data: blob } = await octokit.rest.git.getBlob({
            owner,
            repo,
            file_sha: file.sha,
          });

          const buffer = Buffer.from(blob.content, "base64");
          const isBinary = await isBinaryFile(buffer);

          const pathParts = file.path.split("/");
          const name = pathParts.pop()!;
          const parentPath = pathParts.join("/");
          const parentId = parentPath ? folderIdMap[parentPath] : undefined;

          if (isBinary) {
            const uploadUrl = await convex.mutation(
              api.system.generateUploadUrl,
              { internalKey },
            );

            const { storageId } = await ky
              .post(uploadUrl, {
                headers: { "Content-Type": "application/octet-stream" },
                body: buffer,
              })
              .json<{ storageId: Id<"_storage"> }>();

            await convex.mutation(api.system.createBinaryFile, {
              internalKey,
              projectId,
              name,
              storageId,
              parentId,
            });
          } else {
            await convex.mutation(api.system.createFile, {
              internalKey,
              projectId,
              name,
              content: buffer.toString("utf-8"),
              parentId,
            });
          }
        } catch (err) {
          console.error(`Failed to import file: ${file.path}`, err);
        }
      }
    });

    await step.run("set-completed-status", async () => {
      await convex.mutation(api.system.updateImportStatus, {
        internalKey,
        projectId,
        status: "completed",
      });
    });

    return { success: true, projectId };
  },
);
