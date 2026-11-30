"use client";

import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function ProjectError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
      <AlertTriangleIcon className="size-8 text-destructive" />
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-semibold">Unable to open workspace</h2>
        <p className="text-xs text-muted-foreground">
          {error.message || "The requested project could not be loaded."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Retry
        </button>
        <Link
          href="/projects"
          className={cn(buttonVariants({ variant: "default", size: "sm" }))}
        >
          Back to projects
        </Link>
      </div>
    </div>
  );
}
