import { FaGithub } from "react-icons/fa";
import { AlertCircleIcon, GlobeIcon, Loader2Icon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Doc } from "../../../../convex/_generated/dataModel";

export const ProjectIcon = ({
  project,
  className = "size-4",
}: {
  project: Doc<"projects">;
  className?: string;
}) => {
  if (project.importStatus === "completed") {
    return <FaGithub className={cn(className, "text-muted-foreground")} />;
  }

  if (project.importStatus === "failed") {
    return (
      <AlertCircleIcon className={cn(className, "text-muted-foreground")} />
    );
  }

  if (project.importStatus === "importing") {
    return (
      <Loader2Icon
        className={cn(className, "text-muted-foreground animate-spin")}
      />
    );
  }

  return <GlobeIcon className={cn(className, "text-muted-foreground")} />;
};
