import type { Edge, Node } from "reactflow";
import type { RouterRoute } from "@dmflow/flow-core";

// Converte entre o grafo do React Flow (nodes+edges, só existe no canvas) e o
// JSON que a API/worker entendem (nodes com `next`/`options[].next`/
// `thenNext`/`elseNext` apontando id-a-id, sem edges — ver docs/03-motor-de-fluxos.md).
// `condition` nunca usa edge pra decidir o próximo node (usa thenNext/elseNext,
// escolhidos no painel de propriedades); todo o resto usa a única edge que sai
// do node como o campo `next`.

export type FlowDefinitionNode = {
  id: string;
  type: string;
  position?: { x: number; y: number };
  next?: string;
  thenNext?: string;
  elseNext?: string;
  successNext?: string;
  errorNext?: string;
  options?: { label: string; next?: string; url?: string; trackedLinkId?: string; followGate?: boolean; followProfile?: boolean }[];
  routes?: RouterRoute[];
  defaultNext?: string;
  [key: string]: unknown;
};

export type FlowDefinition = {
  nodes: FlowDefinitionNode[];
  start: string;
};

// Compara somente dados persistidos. Seleção e medição de nodes pelo React
// Flow não são edições, mas também disparam onNodesChange.
export function serializeFlowDraft(name: string, nodes: Node[], edges: Edge[]): string {
  return JSON.stringify({ name: name.trim() || "Sem título", definition: toDefinition(nodes, edges) });
}

export function toDefinition(nodes: Node[], edges: Edge[]): FlowDefinition {
  const start = nodes.find((n) => !edges.some((e) => e.target === n.id))?.id ?? nodes[0]?.id ?? "";

  const defNodes: FlowDefinitionNode[] = nodes.map((n) => {
    const data = n.data as Record<string, unknown>;
    const node: FlowDefinitionNode = {
      ...data,
      id: n.id,
      type: data.type as string,
      position: n.position,
    };
    if (node.options) node.options = node.options.map((option, index) => ({ ...option, next: edges.find(edge => edge.source === n.id && edge.sourceHandle === `option:${index}`)?.target }));

    if (node.type === "router") {
      delete node.next;
      node.routes = (node.routes ?? []).map(route => ({ ...route, next: edges.find(edge => edge.source === n.id && edge.sourceHandle === `route:${route.id}`)?.target }));
      node.defaultNext = edges.find(edge => edge.source === n.id && edge.sourceHandle === "default")?.target;
    } else if (node.type === "condition") {
      node.thenNext = edges.find(edge => edge.source === n.id && edge.sourceHandle === "then")?.target;
      node.elseNext = edges.find(edge => edge.source === n.id && edge.sourceHandle === "else")?.target;
    } else if (node.type === "webhook") {
      const target = edges.find(edge => edge.source === n.id && !edge.sourceHandle)?.target;
      if ("successNext" in node) { node.successNext = target; delete node.next; }
      else { delete node.next; if (target) node.next = target; }
      node.errorNext = edges.find(edge => edge.source === n.id && edge.sourceHandle === "webhook-error")?.target;
    } else if (node.type !== "condition") {
      delete node.next;
      const outgoing = edges.find((e) => e.source === n.id && !e.sourceHandle);
      if (outgoing) node.next = outgoing.target;
    }

    return node;
  });

  return { nodes: defNodes, start };
}

export function fromDefinition(definition: FlowDefinition | null | undefined): { nodes: Node[]; edges: Edge[] } {
  const defNodes = definition?.nodes ?? [];

  const nodes: Node[] = defNodes.map((n) => ({
    id: n.id,
    type: "flowNode",
    position: n.position ?? { x: 0, y: 0 },
    data: { ...n },
  }));

  const edges: Edge[] = [];
  defNodes.forEach((n) => {
    edges.push(...optionEdges(n.id, n.options ?? []));
    if (n.type === "router") {
      edges.push(...routerEdges(n.id, n.routes ?? [], n.defaultNext));
      return;
    }
    if (n.type === "condition") {
      edges.push(...conditionEdges(n.id, n));
      return;
    }
    if (n.type === "webhook") { edges.push(...webhookEdges(n.id, n)); return; }
    if (n.next) edges.push({ id: `e-${n.id}-next`, source: n.id, target: n.next });
  });

  return { nodes, edges };
}

export function conditionEdges(id: string, node: { thenNext?: string; elseNext?: string }): Edge[] {
  return [
    ...(node.thenNext ? [{ id: `e-${id}-then`, source: id, sourceHandle: "then", target: node.thenNext, label: "Sim" }] : []),
    ...(node.elseNext ? [{ id: `e-${id}-else`, source: id, sourceHandle: "else", target: node.elseNext, label: "Não" }] : []),
  ];
}

export function webhookEdges(id: string, node: { successNext?: string; next?: string; errorNext?: string }): Edge[] {
  const success = node.successNext || node.next;
  return [
    ...(success ? [{ id: `${id}-success`, source: id, target: success, label: "Sucesso" }] : []),
    ...(node.errorNext ? [{ id: `${id}-error`, source: id, sourceHandle: "webhook-error", target: node.errorNext, label: "Erro" }] : []),
  ];
}

export function routerEdges(id: string, routes: RouterRoute[], defaultNext?: string): Edge[] {
  return [...routes.map(route => ({ handle: `route:${route.id}`, next: route.next, name: route.name })), { handle: "default", next: defaultNext, name: "Padrão" }]
    .filter(route => route.next).map(route => ({ id: `${id}-${route.handle}`, source: id, sourceHandle: route.handle, target: route.next!, label: route.name }));
}

export function optionEdges(id: string, options: NonNullable<FlowDefinitionNode["options"]>): Edge[] {
  return options.flatMap((option, index) => option.next ? [{ id: `${id}-option-${index}`, source: id, sourceHandle: `option:${index}`, target: option.next, label: option.label }] : []);
}
