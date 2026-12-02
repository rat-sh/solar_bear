"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Poppins } from "next/font/google";
import { SparkleIcon } from "lucide-react";
import { FaGithub } from "react-icons/fa";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

import { ImportGithubDialog } from "./import-github-dialog";
import { Navbar } from "./navbar";
import { NewProjectDialog } from "./new-project-dialog";
import { ProjectsCommandDialog } from "./projects-command-dialog";
import { ProjectsList } from "./projects-list";

const brandFont = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const ProjectsView = () => {
  const [commandDialogOpen, setCommandDialogOpen] = useState(false);
  const [newProjectDialogOpen, setNewProjectDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        const key = e.key.toLowerCase();
        if (key === "k") {
          e.preventDefault();
          setCommandDialogOpen(true);
        } else if (key === "j") {
          e.preventDefault();
          setNewProjectDialogOpen(true);
        } else if (key === "i") {
          e.preventDefault();
          setImportDialogOpen(true);
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <ProjectsCommandDialog
        open={commandDialogOpen}
        onOpenChange={setCommandDialogOpen}
      />
      <NewProjectDialog
        open={newProjectDialogOpen}
        onOpenChange={setNewProjectDialogOpen}
      />
      <ImportGithubDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
      />
      <div className="min-h-screen bg-sidebar flex flex-col">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center p-6 md:p-16">
          <div className="w-full max-w-xl mx-auto flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <Image
                src="/logo.svg"
                alt="Solar Bear"
                width={44}
                height={44}
                className="size-9 md:size-11"
              />
              <div className="flex flex-col">
                <h1
                  className={cn(
                    "text-3xl md:text-4xl font-semibold tracking-tight",
                    brandFont.className,
                  )}
                >
                  Solar Bear
                </h1>
                <p className="text-xs text-muted-foreground">
                  Multi-agent AI IDE
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={() => setNewProjectDialogOpen(true)}
                className="h-full items-start justify-start p-4 bg-background border flex flex-col gap-6 rounded-none"
              >
                <div className="flex items-center justify-between w-full">
                  <SparkleIcon className="size-4" />
                  <Kbd className="bg-accent border">⌘J</Kbd>
                </div>
                <span className="text-sm">New Project</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => setImportDialogOpen(true)}
                className="h-full items-start justify-start p-4 bg-background border flex flex-col gap-6 rounded-none"
              >
                <div className="flex items-center justify-between w-full">
                  <FaGithub className="size-4" />
                  <Kbd className="bg-accent border">⌘I</Kbd>
                </div>
                <span className="text-sm">Import GitHub</span>
              </Button>
            </div>

            <ProjectsList
              onViewAll={() => setCommandDialogOpen(true)}
              onCreateNew={() => setNewProjectDialogOpen(true)}
            />
          </div>
        </main>
      </div>
    </>
  );
};
