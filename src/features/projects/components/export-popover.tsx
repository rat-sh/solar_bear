"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import ky, { HTTPError } from "ky";
import {
  CheckCheckIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  LoaderIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { FaGithub } from "react-icons/fa";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { sanitizeRepoName } from "@/features/projects/lib/github-utils";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { useProject } from "../hooks/use-projects";

export const ExportPopover = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const project = useProject(projectId);
  const { openUserProfile } = useClerk();

  const [open, setOpen] = useState(false);
  const [repoName, setRepoName] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("private");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const exportStatus = project?.exportStatus;
  const exportRepoUrl = project?.exportRepoUrl;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && project) {
      setRepoName((prev) => prev || sanitizeRepoName(project.name));
    }
    setOpen(nextOpen);
  };

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = repoName.trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmedName)) {
      toast.error(
        "Repository name may only contain letters, numbers, dots, underscores, and hyphens",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await ky.post("/api/github/export", {
        json: {
          projectId,
          repoName: trimmedName,
          visibility,
          description: description.trim() || undefined,
        },
      });
      toast.success("GitHub export started...");
    } catch (err) {
      if (err instanceof HTTPError) {
        const body = (await err.response.json().catch(() => ({}))) as {
          error?: string;
        };
        if (body.error?.includes("GitHub not connected")) {
          toast.error("GitHub account not connected", {
            action: {
              label: "Connect",
              onClick: () => openUserProfile(),
            },
          });
          setOpen(false);
          return;
        }
        toast.error(body.error ?? "Unable to export repository");
        return;
      }
      toast.error("Unable to export repository");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelExport = async () => {
    await ky.post("/api/github/export/cancel", { json: { projectId } });
  };

  const handleResetExport = async () => {
    await ky.post("/api/github/export/reset", { json: { projectId } });
    setOpen(false);
  };

  const getStatusIcon = () => {
    if (exportStatus === "exporting") {
      return <LoaderIcon className="size-3.5 animate-spin" />;
    }
    if (exportStatus === "completed") {
      return <CheckCheckIcon className="size-3.5 text-emerald-400" />;
    }
    if (exportStatus === "failed") {
      return <XCircleIcon className="size-3.5 text-rose-400" />;
    }
    return <FaGithub className="size-3.5" />;
  };

  const renderContent = () => {
    if (exportStatus === "exporting") {
      return (
        <div className="flex flex-col items-center gap-3 py-2">
          <LoaderIcon className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Exporting to GitHub...</p>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={handleCancelExport}
          >
            Cancel
          </Button>
        </div>
      );
    }

    if (exportStatus === "completed" && exportRepoUrl) {
      return (
        <div className="flex flex-col items-center gap-3 py-1">
          <CheckCircle2Icon className="size-6 text-emerald-500" />
          <p className="text-sm font-medium">Repository created</p>
          <p className="text-xs text-muted-foreground text-center">
            Your project has been pushed to GitHub.
          </p>
          <div className="flex flex-col w-full gap-2">
            <Link
              href={exportRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ size: "sm" }), "w-full")}
            >
              <ExternalLinkIcon className="size-3.5 mr-1.5" />
              View on GitHub
            </Link>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={handleResetExport}
            >
              Done
            </Button>
          </div>
        </div>
      );
    }

    if (exportStatus === "failed") {
      return (
        <div className="flex flex-col items-center gap-3 py-1">
          <XCircleIcon className="size-6 text-rose-500" />
          <p className="text-sm font-medium">Export failed</p>
          <p className="text-xs text-muted-foreground text-center">
            Verify GitHub connection and repository availability, then retry.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={handleResetExport}
          >
            Reset
          </Button>
        </div>
      );
    }

    return (
      <form onSubmit={handleExport} className="space-y-3">
        <div className="space-y-1">
          <h4 className="font-medium text-sm">Export to GitHub</h4>
          <p className="text-xs text-muted-foreground">
            Create a GitHub repository from this workspace snapshot.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" htmlFor="export-repo-name">
            Repository Name
          </label>
          <Input
            id="export-repo-name"
            value={repoName}
            onChange={(e) => setRepoName(e.target.value)}
            placeholder="my-solar-bear-app"
            className="h-8 text-xs"
            disabled={isSubmitting}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" htmlFor="export-visibility">
            Visibility
          </label>
          <select
            id="export-visibility"
            value={visibility}
            onChange={(e) =>
              setVisibility(
                e.target.value === "public" ? "public" : "private",
              )
            }
            disabled={isSubmitting}
            className="w-full h-8 px-2.5 rounded-md border bg-background text-xs outline-none focus:border-ring"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" htmlFor="export-description">
            Description
          </label>
          <Textarea
            id="export-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional repository description"
            rows={2}
            className="text-xs"
            disabled={isSubmitting}
          />
        </div>

        <Button
          type="submit"
          size="sm"
          className="w-full"
          disabled={!repoName.trim() || isSubmitting}
        >
          {isSubmitting ? "Creating repository..." : "Create Repository"}
        </Button>
      </form>
    );
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex items-center gap-1.5 h-6 px-2.5 rounded border border-border bg-muted/60 hover:bg-accent text-muted-foreground hover:text-foreground text-[11px] font-medium cursor-pointer transition-colors"
          />
        }
      >
        {getStatusIcon()}
        <span>Export</span>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-4" align="end">
        {renderContent()}
      </PopoverContent>
    </Popover>
  );
};
