"use client";

import { useState } from "react";
import { SettingsIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useUpdateProjectSettings } from "@/features/projects/hooks/use-projects";

import { Doc, Id } from "../../../../convex/_generated/dataModel";

interface PreviewSettingsPopoverProps {
  projectId: Id<"projects">;
  initialValues?: Doc<"projects">["settings"];
  onSave?: () => void;
}

export const PreviewSettingsPopover = ({
  projectId,
  initialValues,
  onSave,
}: PreviewSettingsPopoverProps) => {
  const [open, setOpen] = useState(false);
  const [installCommand, setInstallCommand] = useState(
    initialValues?.installCommand ?? "",
  );
  const [devCommand, setDevCommand] = useState(
    initialValues?.devCommand ?? "",
  );
  const [saving, setSaving] = useState(false);

  const updateSettings = useUpdateProjectSettings();

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setInstallCommand(initialValues?.installCommand ?? "");
      setDevCommand(initialValues?.devCommand ?? "");
    }
    setOpen(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings({
        id: projectId,
        settings: {
          installCommand: installCommand.trim() || undefined,
          devCommand: devCommand.trim() || undefined,
        },
      });
      setOpen(false);
      onSave?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            size="sm"
            variant="ghost"
            className="h-full rounded-none"
            title="Preview settings"
          />
        }
      >
        <SettingsIcon className="size-3.5" />
      </PopoverTrigger>

      <PopoverContent className="w-80 p-4" align="end">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <h4 className="font-medium text-sm">Preview Settings</h4>
            <p className="text-xs text-muted-foreground">
              Configure install and dev commands for WebContainer execution.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="install-cmd">
              Install Command
            </label>
            <Input
              id="install-cmd"
              value={installCommand}
              onChange={(e) => setInstallCommand(e.target.value)}
              placeholder="npm install"
              className="h-8 font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="dev-cmd">
              Dev Server Command
            </label>
            <Input
              id="dev-cmd"
              value={devCommand}
              onChange={(e) => setDevCommand(e.target.value)}
              placeholder="npm run dev"
              className="h-8 font-mono text-xs"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : "Save & Restart"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
};
