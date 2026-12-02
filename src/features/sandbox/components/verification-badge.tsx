"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  PlayIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { buildWorkspacePathIndex } from "@/features/intelligence/lib/fallback-graph";
import { useFiles } from "@/features/projects/hooks/use-files";
import { useProject } from "@/features/projects/hooks/use-projects";
import { cn } from "@/lib/utils";
import type { VerificationReceiptDto } from "@/app/api/sandbox/route";

import { Id } from "../../../../convex/_generated/dataModel";

type VerifyBadgeStatus = "idle" | "queued" | "running" | "passed" | "failed";

export const VerificationBadge = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const files = useFiles(projectId);
  const project = useProject(projectId);

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<VerifyBadgeStatus>("idle");
  const [command, setCommand] = useState("npm test");
  const [receipt, setReceipt] = useState<VerificationReceiptDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const snapshots = useMemo(() => {
    if (!files) return [];
    return buildWorkspacePathIndex(files).snapshots;
  }, [files]);

  const handleVerify = async () => {
    setErrorMessage(null);
    setStatus("queued");
    const idempotencyKey = `ui-${projectId}-${Date.now()}`;

    await new Promise((resolve) => setTimeout(resolve, 120));
    setStatus("running");

    try {
      const response = await fetch("/api/sandbox", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          projectId,
          files: snapshots,
          command: command.trim() || project?.settings?.devCommand || "npm test",
          mode: "verify",
        }),
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errData.error ?? `Verification HTTP ${response.status}`);
      }

      const data = (await response.json()) as VerificationReceiptDto;
      setReceipt(data);
      setStatus(data.status === "passed" ? "passed" : "failed");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Sandbox verification failed",
      );
      setStatus("failed");
    }
  };

  const badgeMeta = (() => {
    switch (status) {
      case "queued":
        return {
          label: "Queued",
          icon: ClockIcon,
          className:
            "bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/20",
        };
      case "running":
        return {
          label: "Running",
          icon: Loader2Icon,
          iconSpin: true,
          className:
            "bg-sky-500/15 text-sky-300 border-sky-500/30 hover:bg-sky-500/20",
        };
      case "passed":
        return {
          label: "Verified",
          icon: CheckCircle2Icon,
          className:
            "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20",
        };
      case "failed":
        return {
          label: "Failed",
          icon: XCircleIcon,
          className:
            "bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/20",
        };
      default:
        return {
          label: "Verify",
          icon: ShieldCheckIcon,
          className:
            "bg-muted/60 text-muted-foreground border-border hover:bg-accent hover:text-foreground",
        };
    }
  })();

  const Icon = badgeMeta.icon;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            className={cn(
              "flex items-center gap-1.5 h-6 px-2.5 rounded border text-[11px] font-medium cursor-pointer transition-colors",
              badgeMeta.className,
            )}
          />
        }
      >
        <Icon className={cn("size-3", badgeMeta.iconSpin && "animate-spin")} />
        <span>{badgeMeta.label}</span>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {status === "failed" ? (
              <ShieldAlertIcon className="size-4 text-rose-400" />
            ) : (
              <ShieldCheckIcon className="size-4 text-emerald-400" />
            )}
            Sandbox Verification & Receipt
          </DialogTitle>
          <DialogDescription>
            Execute verification in an isolated `--network=none` container and
            record an immutable SHA-256 workspace receipt.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="npm test"
              className="font-mono text-xs h-8"
              disabled={status === "queued" || status === "running"}
            />
            <Button
              size="sm"
              onClick={handleVerify}
              disabled={
                !files || status === "queued" || status === "running"
              }
              className="h-8 shrink-0"
            >
              {status === "queued" || status === "running" ? (
                <Loader2Icon className="size-3.5 animate-spin mr-1.5" />
              ) : (
                <PlayIcon className="size-3.5 mr-1.5" />
              )}
              Run
            </Button>
          </div>

          {errorMessage && (
            <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {errorMessage}
            </div>
          )}

          {receipt && (
            <div className="rounded-lg border bg-sidebar/50 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">
                  Receipt{" "}
                  <code className="text-[11px] text-muted-foreground">
                    {receipt.receipt_id.slice(0, 12)}
                  </code>
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded border bg-background text-muted-foreground">
                  {receipt.receiptSource === "python-docker-sandbox"
                    ? "Docker Sandbox"
                    : "Local Hash Verifier"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="rounded border bg-background/60 p-1.5">
                  <div className="text-muted-foreground">Workspace SHA-256</div>
                  <div className="font-mono truncate">
                    {receipt.workspace_hash}
                  </div>
                </div>
                <div className="rounded border bg-background/60 p-1.5">
                  <div className="text-muted-foreground">Isolation / Exit</div>
                  <div className="font-mono">
                    net={receipt.network_mode} · exit={receipt.exit_code ?? "-"} ·{" "}
                    {receipt.duration_ms ?? 0}ms
                  </div>
                </div>
              </div>

              {receipt.note && (
                <p className="text-[11px] text-amber-300/90">{receipt.note}</p>
              )}

              {(receipt.stdout || receipt.stderr) && (
                <pre className="max-h-40 overflow-auto rounded border bg-background p-2 font-mono text-[11px] whitespace-pre-wrap">
                  {[receipt.stdout, receipt.stderr].filter(Boolean).join("\n")}
                </pre>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
