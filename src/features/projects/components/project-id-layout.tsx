"use client";

import { Id } from "../../../../convex/_generated/dataModel";
import { Navbar } from "./navbar";

export const ProjectIdLayout = ({
  children,
  projectId,
}: {
  children: React.ReactNode;
  projectId: Id<"projects">;
}) => {
  return (
    <div className="w-full h-screen flex flex-col overflow-hidden bg-background">
      <Navbar projectId={projectId} />
      <main className="flex-1 flex overflow-hidden">{children}</main>
    </div>
  );
};
