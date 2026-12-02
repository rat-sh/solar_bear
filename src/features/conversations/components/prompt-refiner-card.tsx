"use client";

import { useState } from "react";
import { CheckIcon, SparklesIcon, XIcon } from "lucide-react";

import type { PromptRefinerSpec } from "@/app/api/refine-prompt/route";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface PromptRefinerCardProps {
  originalPrompt: string;
  spec: PromptRefinerSpec;
  onConfirm: (finalPrompt: string) => void;
  onRunOriginal: () => void;
  onCancel: () => void;
}

export const PromptRefinerCard = ({
  spec,
  onConfirm,
  onRunOriginal,
  onCancel,
}: PromptRefinerCardProps) => {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [editedPrompt, setEditedPrompt] = useState(spec.refinedPrompt);

  const handleSelectOption = (questionIndex: number, option: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionIndex]: option,
    }));
  };

  const handleConfirm = () => {
    const answerEntries = Object.entries(answers)
      .filter(([, val]) => val.trim().length > 0)
      .map(([idx, val]) => {
        const q = spec.clarifyingQuestions[Number(idx)]?.question;
        return q ? `- ${q}: ${val}` : `- ${val}`;
      });

    const finalPrompt =
      answerEntries.length > 0
        ? `${editedPrompt.trim()}\n\nClarifications:\n${answerEntries.join("\n")}`
        : editedPrompt.trim();

    onConfirm(finalPrompt);
  };

  return (
    <div className="mx-3 mb-2 rounded-lg border border-amber-500/40 bg-background/90 p-3 flex flex-col gap-2.5 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <SparklesIcon className="size-3.5 text-amber-400 shrink-0" />
          <span>Is this what you mean?</span>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
            {spec.source === "ai" ? "Refiner AI" : "Spec Check"}
          </Badge>
        </div>
        <button
          type="button"
          aria-label="Dismiss refiner"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground p-0.5 rounded"
        >
          <XIcon className="size-3.5" />
        </button>
      </div>

      <p className="text-foreground/90 leading-relaxed">
        {spec.interpretedGoal}
      </p>

      {spec.scopeTargets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-muted-foreground">Scope:</span>
          {spec.scopeTargets.map((target) => (
            <span
              key={target}
              className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px] text-foreground/80"
            >
              {target}
            </span>
          ))}
        </div>
      )}

      {spec.clarifyingQuestions.length > 0 && (
        <div className="flex flex-col gap-2 pt-1 border-t border-border/60">
          {spec.clarifyingQuestions.map((item, qIndex) => (
            <div key={item.question} className="flex flex-col gap-1">
              <span className="font-medium text-foreground/90">
                {item.question}
              </span>
              <div className="flex flex-wrap gap-1">
                {item.options.map((option) => {
                  const selected = answers[qIndex] === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleSelectOption(qIndex, option)}
                      className={cn(
                        "px-2 py-0.5 rounded border text-[11px] transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-sidebar border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-1 pt-1 border-t border-border/60">
        <span className="text-[11px] text-muted-foreground">
          Refined specification (editable):
        </span>
        <Textarea
          value={editedPrompt}
          onChange={(e) => setEditedPrompt(e.target.value)}
          className="min-h-16 text-xs font-mono bg-sidebar/60"
        />
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onRunOriginal}
        >
          Run Original
        </Button>
        <Button
          type="button"
          size="xs"
          onClick={handleConfirm}
          disabled={!editedPrompt.trim()}
          className="gap-1"
        >
          <CheckIcon className="size-3" />
          Confirm & Run
        </Button>
      </div>
    </div>
  );
};
