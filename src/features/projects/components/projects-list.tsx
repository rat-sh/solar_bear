"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRightIcon, FolderOpenIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { Doc } from "../../../../convex/_generated/dataModel";
import { useProjectsPartial } from "../hooks/use-projects";
import { ProjectIcon } from "./project-icon";

const formatTimestamp = (timestamp: number) =>
  formatDistanceToNow(new Date(timestamp), { addSuffix: true });

interface ProjectsListProps {
  onViewAll: () => void;
  onCreateNew: () => void;
}

const ContinueCard = ({ data }: { data: Doc<"projects"> }) => {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-muted-foreground">Last updated</span>
      <Link
        href={`/projects/${data._id}`}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "group h-auto w-full items-start justify-between p-4 bg-background border rounded-none flex flex-col gap-2",
        )}
      >
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2 min-w-0">
            <ProjectIcon project={data} className="size-4 shrink-0" />
            <span className="font-medium truncate">{data.name}</span>
          </div>
          <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
        </div>
        <span className="text-xs text-muted-foreground">
          {formatTimestamp(data.updatedAt)}
        </span>
      </Link>
    </div>
  );
};

const ProjectGridCard = ({ data }: { data: Doc<"projects"> }) => {
  return (
    <Link
      href={`/projects/${data._id}`}
      className="group p-3.5 bg-background border hover:border-ring/60 hover:bg-accent/30 transition-colors flex flex-col justify-between gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ProjectIcon project={data} className="size-3.5 shrink-0" />
          <span className="text-sm font-medium truncate text-foreground">
            {data.name}
          </span>
        </div>
        <ArrowRightIcon className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <span className="text-xs text-muted-foreground">
        {formatTimestamp(data.updatedAt)}
      </span>
    </Link>
  );
};

export const ProjectsList = ({ onViewAll, onCreateNew }: ProjectsListProps) => {
  const projects = useProjectsPartial(9);

  if (projects === undefined) {
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner className="size-5 text-ring" />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <button
        type="button"
        onClick={onCreateNew}
        className="w-full border border-dashed p-6 flex flex-col items-center justify-center gap-2 text-center hover:bg-accent/20 transition-colors"
      >
        <FolderOpenIcon className="size-5 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">No projects yet</p>
        <p className="text-xs text-muted-foreground">
          Create your first Solar Bear workspace to start building.
        </p>
      </button>
    );
  }

  const [mostRecent, ...rest] = projects;

  return (
    <div className="flex flex-col gap-5">
      {mostRecent ? <ContinueCard data={mostRecent} /> : null}
      {rest.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Recent projects
            </span>
            <button
              type="button"
              onClick={onViewAll}
              className="flex items-center gap-2 text-muted-foreground text-xs hover:text-foreground transition-colors"
            >
              <span>View all</span>
              <Kbd className="bg-accent border">⌘K</Kbd>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {rest.map((project) => (
              <ProjectGridCard key={project._id} data={project} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
