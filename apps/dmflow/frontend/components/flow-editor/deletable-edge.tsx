"use client";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "reactflow";
import { X } from "lucide-react";
import { useFlowEditorStore } from "@/stores/flow-editor.store";

export function DeletableEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, label, selected }: EdgeProps) {
  const onEdgesChange = useFlowEditorStore(state => state.onEdgesChange);
  const [path, x, y] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return <>
    <BaseEdge id={id} path={path} markerEnd={markerEnd} style={{ ...style, ...(selected ? { stroke: "hsl(var(--primary))", strokeWidth: 2 } : {}) }} />
    <EdgeLabelRenderer><div className="nodrag nopan absolute flex items-center gap-1 rounded-full border border-border bg-card px-1 text-xs shadow-sm" style={{ transform: `translate(-50%, -50%) translate(${x}px,${y}px)`, pointerEvents: "all" }}>
      {label && <span className="max-w-32 truncate pl-1">{label}</span>}
      <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" title="Excluir conexão" aria-label={typeof label === "string" && label ? `Excluir conexão ${label}` : "Excluir conexão entre blocos"} onClick={event => { event.stopPropagation(); onEdgesChange([{ id, type: "remove" }]); }}><X size={14} aria-hidden="true" /></button>
    </div></EdgeLabelRenderer>
  </>;
}
