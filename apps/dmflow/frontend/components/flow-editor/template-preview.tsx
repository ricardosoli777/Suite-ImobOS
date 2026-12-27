"use client";

import { useMemo } from "react";
import ReactFlow, { Background, Controls, type Edge, type Node } from "reactflow";
import "reactflow/dist/style.css";
import { Button } from "@/components/ui/button";
import type { FlowDefinition } from "@/lib/flow-definition";

export function templatePreviewGraph(definition: FlowDefinition) {
  const nodes: Node[] = definition.nodes.map((node, index) => ({
    id: node.id,
    position: node.position ?? { x: (index % 3) * 300, y: Math.floor(index / 3) * 240 },
    data: { label: <div className="flex flex-col gap-1 text-left">
      <strong>{String(node.label || node.type)}{node.id === definition.start ? " · Início" : ""}</strong>
      <span className="text-xs">{String(node.text || node.prompt || node.assetName || node.tag || "")}</span>
      {node.type === "delay" && <span>{String(node.duration ?? 1)} {String(node.unit ?? "minutes")}</span>}
      {node.options?.map((option, i) => <span key={i} className="text-xs">{option.label}{option.followProfile ? " (abrir perfil)" : option.followGate ? " (verificar seguidor)" : ""}</span>)}
    </div> },
    style: { width: 240 },
  }));
  const edges: Edge[] = [];
  const ids = new Set(nodes.map(node => node.id));
  for (const node of definition.nodes) {
    const destinations = [
      ["next", node.next, ""], ["then", node.thenNext, "Sim"], ["else", node.elseNext, "Não"],
      ["invalid", node.invalidNext, "Resposta inválida"], ["error", node.errorNext, "Erro"], ["success", node.successNext, "Sucesso"],
      ["default", node.defaultNext, "Padrão"], ...(node.routes ?? []).map(route => [`route:${route.id}`, route.next, route.name]),
      ...(node.options ?? []).map((option, index) => [`option-${index}`, option.next, option.label]),
    ];
    for (const [key, target, label] of destinations) {
      if (typeof target === "string" && ids.has(target)) edges.push({ id: `${node.id}-${key}`, source: node.id, target, label: String(label) });
    }
  }
  return { nodes, edges };
}

export function TemplatePreview({ name, definition, onClose }: { name: string; definition: FlowDefinition; onClose: () => void }) {
  const graph = useMemo(() => templatePreviewGraph(definition), [definition]);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onKeyDown={event => { if (event.key === "Escape") onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={`Visualizar template ${name}`} className="flex h-[85vh] w-full max-w-6xl flex-col rounded-lg border border-border bg-background p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div><h2 className="font-semibold">{name}</h2><p className="text-sm text-muted-foreground">Prévia do fluxo. Arraste o painel ou use o zoom para explorar. Nenhum fluxo será criado.</p></div>
        <Button autoFocus variant="secondary" onClick={onClose}>Fechar</Button>
      </div>
      <div className="min-h-0 flex-1">
        <ReactFlow proOptions={{ hideAttribution: true }} {...graph} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} deleteKeyCode={null} fitView>
          <Background /><Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </section>
  </div>;
}
