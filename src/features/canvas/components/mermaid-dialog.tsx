"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface MermaidDialogProps {
  mode: "import" | "export";
  open: boolean;
  initialCode?: string;
  onOpenChange: (open: boolean) => void;
  onImport?: (code: string) => void;
}

const SAMPLE_MERMAID = `flowchart TD
  Client["Next.js Client"] -->|HTTPS| Gateway["API Gateway"]
  Gateway --> Auth["Auth Service"]
  Gateway --> DB["PostgreSQL"]`;

export const MermaidDialog = ({
  mode,
  open,
  initialCode = "",
  onOpenChange,
  onImport,
}: MermaidDialogProps) => {
  const [code, setCode] = useState(
    mode === "import" ? initialCode || SAMPLE_MERMAID : initialCode,
  );
  const [copied, setCopied] = useState(false);

  const displayedCode = mode === "export" ? initialCode : code;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(displayedCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "import" ? "Import from Mermaid" : "Export Mermaid Code"}
          </DialogTitle>
          <DialogDescription>
            {mode === "import"
              ? "Paste a Mermaid flowchart or erDiagram to convert it into editable visual nodes."
              : "Mermaid diagram generated directly from your current visual canvas."}
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={displayedCode}
          onChange={(e) => {
            if (mode === "import") setCode(e.target.value);
          }}
          readOnly={mode === "export"}
          className="min-h-52 font-mono text-xs bg-sidebar"
        />

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {mode === "export" ? (
            <Button type="button" onClick={handleCopy} className="gap-1.5">
              {copied ? (
                <>
                  <CheckIcon className="size-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <CopyIcon className="size-3.5" />
                  Copy Mermaid
                </>
              )}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!code.trim()}
              onClick={() => {
                onImport?.(code);
                onOpenChange(false);
              }}
            >
              Import to Canvas
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
