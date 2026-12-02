"use client";

import { PlusIcon } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

import {
  CANVAS_KINDS,
  PALETTE_ITEMS,
  PaletteShapeItem,
} from "../lib/palette-catalog";
import { CanvasKind } from "../lib/types";

interface ShapePaletteProps {
  activeKind: CanvasKind;
  onAddShape: (item: PaletteShapeItem) => void;
}

export const ShapePalette = ({ activeKind, onAddShape }: ShapePaletteProps) => {
  const orderedKinds = [
    CANVAS_KINDS.find((k) => k.id === activeKind)!,
    ...CANVAS_KINDS.filter((k) => k.id !== activeKind),
  ];

  return (
    <aside className="w-56 border-r bg-sidebar flex flex-col shrink-0 h-full">
      <div className="h-8 px-3 border-b bg-accent/40 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
          Shape Library
        </span>
        <span className="text-[10px] text-muted-foreground">Drag / Click</span>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-2.5 flex flex-col gap-4">
          {orderedKinds.map((group) => {
            const items = PALETTE_ITEMS.filter(
              (item) => item.category === group.id,
            );
            const isActiveGroup = group.id === activeKind;

            return (
              <div key={group.id} className="flex flex-col gap-1.5">
                <span
                  className={cn(
                    "text-[10px] font-semibold uppercase tracking-wider px-1",
                    isActiveGroup ? "text-amber-400" : "text-muted-foreground",
                  )}
                >
                  {group.label}
                </span>
                <div className="flex flex-col gap-1">
                  {items.map((item) => (
                    <button
                      key={item.variant}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/solar-bear-shape",
                          JSON.stringify(item),
                        );
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => onAddShape(item)}
                      className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-border bg-background hover:border-amber-400/60 hover:bg-accent/30 text-left transition-colors cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {item.label}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {item.defaultSubtitle}
                        </p>
                      </div>
                      <PlusIcon className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </aside>
  );
};
