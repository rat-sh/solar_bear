"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import ky, { HTTPError } from "ky";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { parseGithubUrl } from "@/features/projects/lib/github-utils";

import { Id } from "../../../../convex/_generated/dataModel";

interface ImportGithubDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ImportGithubDialog = ({
  open,
  onOpenChange,
}: ImportGithubDialogProps) => {
  const router = useRouter();
  const { openUserProfile } = useClerk();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      parseGithubUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Enter a valid GitHub URL",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const { projectId } = await ky
        .post("/api/github/import", {
          json: { url: url.trim() },
        })
        .json<{
          success: boolean;
          projectId: Id<"projects">;
          eventId: string;
        }>();

      toast.success("Importing GitHub repository...");
      setUrl("");
      onOpenChange(false);
      router.push(`/projects/${projectId}`);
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
          onOpenChange(false);
          return;
        }
        setError(body.error ?? "Unable to import repository");
        return;
      }
      setError("Unable to import repository. Please verify the URL.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import from GitHub</DialogTitle>
          <DialogDescription>
            Enter a GitHub repository URL to clone its tree into a new Solar
            Bear project.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="github-import-url">
              Repository URL
            </label>
            <Input
              id="github-import-url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://github.com/owner/repo"
              disabled={isSubmitting}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!url.trim() || isSubmitting}>
              {isSubmitting ? "Importing..." : "Import"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
