"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAiSettingsStore } from "@/features/ai/store/use-ai-settings-store";
import { AI_MODELS, getModelOption } from "@/lib/ai-catalog";

export const ModelSelector = () => {
  const modelId = useAiSettingsStore((s) => s.modelId);
  const setModelId = useAiSettingsStore((s) => s.setModelId);
  const current = getModelOption(modelId);

  return (
    <Select
      value={modelId}
      onValueChange={(value) => {
        if (value) setModelId(value);
      }}
    >
      <SelectTrigger size="sm" className="h-7 text-xs px-2 gap-1 border-border">
        <SelectValue>{current.label}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" className="min-w-48">
        {AI_MODELS.map((model) => (
          <SelectItem key={model.id} value={model.id} className="text-xs">
            <div className="flex items-center justify-between w-full gap-2">
              <span>{model.label}</span>
              <span className="text-[10px] uppercase text-muted-foreground">
                {model.provider}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
