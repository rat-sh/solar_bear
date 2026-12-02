"use client";

import { useState } from "react";
import { Handle, Node, NodeProps, Position, useReactFlow } from "@xyflow/react";
import { KeyRoundIcon, PlusIcon, TableIcon, Trash2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

import { CanvasNodeData, ErdColumn } from "../../lib/types";

type ErdNodeType = Node<CanvasNodeData, "erdTable">;

const COLUMN_TYPES = ["UUID", "TEXT", "INTEGER", "BOOLEAN", "TIMESTAMP", "JSONB"];

export const ErdTableNode = ({ id, data, selected }: NodeProps<ErdNodeType>) => {
  const { updateNodeData } = useReactFlow();
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(data.label);
  const [newColName, setNewColName] = useState("");
  const [newColType, setNewColType] = useState("TEXT");

  const columns: ErdColumn[] = data.columns ?? [];

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== data.label) {
      updateNodeData(id, { label: trimmed });
    } else {
      setTitleDraft(data.label);
    }
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;

    updateNodeData(id, {
      columns: [
        ...columns,
        { name: trimmed, type: newColType, nullable: false },
      ],
    });
    setNewColName("");
  };

  const handleRemoveColumn = (colIndex: number) => {
    updateNodeData(id, {
      columns: columns.filter((_, i) => i !== colIndex),
    });
  };

  const handleTogglePk = (colIndex: number) => {
    updateNodeData(id, {
      columns: columns.map((col, i) =>
        i === colIndex ? { ...col, primaryKey: !col.primaryKey } : col,
      ),
    });
  };

  return (
    <div
      className={cn(
        "min-w-60 rounded-lg border bg-card text-card-foreground shadow-md overflow-hidden text-xs",
        selected ? "border-amber-400 ring-2 ring-amber-400/30" : "border-border",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-2.5! bg-amber-400! border-background!"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="size-2.5! bg-amber-400! border-background!"
      />

      <div className="px-3 py-2 bg-amber-500/15 border-b border-border flex items-center gap-2">
        <TableIcon className="size-3.5 text-amber-400 shrink-0" />
        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitTitle();
              if (e.key === "Escape") {
                setTitleDraft(data.label);
                setEditingTitle(false);
              }
            }}
            className="nodrag bg-background/80 px-1.5 py-0.5 rounded text-xs font-semibold outline-none flex-1"
          />
        ) : (
          <button
            type="button"
            onDoubleClick={() => {
              setTitleDraft(data.label);
              setEditingTitle(true);
            }}
            className="font-semibold text-left truncate flex-1 hover:text-amber-300"
            title="Double-click to rename table"
          >
            {data.label}
          </button>
        )}
      </div>

      <div className="divide-y divide-border/50">
        {columns.map((col, idx) => (
          <div
            key={`${col.name}-${idx}`}
            className="px-3 py-1.5 flex items-center justify-between gap-2 group hover:bg-accent/20"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => handleTogglePk(idx)}
                title="Toggle Primary Key"
                className={cn(
                  "nodrag shrink-0",
                  col.primaryKey
                    ? "text-amber-400"
                    : "text-muted-foreground/30 hover:text-muted-foreground",
                )}
              >
                <KeyRoundIcon className="size-3" />
              </button>
              <span className="font-mono truncate">{col.name}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono text-[10px] text-muted-foreground uppercase">
                {col.type}
              </span>
              <button
                type="button"
                aria-label={`Remove column ${col.name}`}
                onClick={() => handleRemoveColumn(idx)}
                className="nodrag opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
              >
                <Trash2Icon className="size-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAddColumn}
        className="nodrag p-1.5 bg-sidebar/60 border-t border-border/60 flex items-center gap-1"
      >
        <input
          value={newColName}
          onChange={(e) => setNewColName(e.target.value)}
          placeholder="column"
          className="flex-1 min-w-0 bg-background border border-input rounded px-1.5 py-0.5 text-[11px] font-mono outline-none"
        />
        <select
          value={newColType}
          onChange={(e) => setNewColType(e.target.value)}
          className="bg-background border border-input rounded px-1 py-0.5 text-[10px] font-mono outline-none"
        >
          {COLUMN_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          type="submit"
          aria-label="Add column"
          className="p-1 rounded bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <PlusIcon className="size-3" />
        </button>
      </form>
    </div>
  );
};
