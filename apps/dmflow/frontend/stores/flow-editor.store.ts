import type { Connection, Edge, EdgeChange, Node, NodeChange } from "reactflow";
import { addEdge, applyEdgeChanges, applyNodeChanges } from "reactflow";
import { create } from "zustand";
import { routerEdges, optionEdges, webhookEdges, conditionEdges } from "@/lib/flow-definition";
import type { RouterRoute } from "@dmflow/flow-core";

export type FlowNodeType =
  | "message"
  | "buttons"
  | "image"
  | "audio"
  | "video"
  | "delay"
  | "condition"
  | "capture"
  | "tag"
  | "webhook"
  | "router"
  | "end";

// Estado do canvas (client-only) — dados persistidos vêm/vão via TanStack Query,
// nunca misturados aqui. Ver docs/03-motor-de-fluxos.md pro shape final salvo na API.
type FlowEditorState = {
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (type: FlowNodeType, position: { x: number; y: number }) => void;
  selectNode: (id: string | null) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  deleteNode: (id: string) => void;
};

let idCounter = 0;
const nextId = () => `node_${Date.now()}_${idCounter++}`;

export const useFlowEditorStore = create<FlowEditorState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),

  onNodesChange: (changes) => {
    for (const change of changes) if (change.type === "remove") get().deleteNode(change.id);
    set({ nodes: applyNodeChanges(changes.filter(change => change.type !== "remove"), get().nodes) });
  },
  onEdgesChange: (changes) => {
    const edges = applyEdgeChanges(changes, get().edges);
    set({ edges, nodes: syncRouterNodes(get().nodes, edges) });
  },
  onConnect: (connection) => {
    const source = get().nodes.find(node => node.id === connection.source);
    if (source?.data.type === "router" && !["default", ...(source.data.routes ?? []).map((route: RouterRoute) => `route:${route.id}`)].includes(connection.sourceHandle)) return;
    if (source?.data.type === "condition" && !["then", "else"].includes(connection.sourceHandle ?? "")) return;
    const previous = source?.data.type === "router" || source?.data.type === "webhook" || source?.data.type === "condition" || connection.sourceHandle?.startsWith("option:") ? get().edges.filter(edge => !(edge.source === connection.source && (edge.sourceHandle ?? null) === (connection.sourceHandle ?? null))) : get().edges;
    const edges = addEdge(connection, previous);
    set({ edges, nodes: syncRouterNodes(get().nodes, edges) });
  },

  addNode: (type, position) => {
    const id = nextId();
    const node: Node = {
      id,
      type: "flowNode",
      position,
      data: { type, label: defaultLabel(type), ...(type === "router" ? { routes: [] } : {}) },
    };
    set({ nodes: [...get().nodes, node] });
  },

  selectNode: (id) => set({ selectedNodeId: id }),

  updateNodeData: (id, data) => {
    const original = get().nodes.find(node => node.id === id);
    const merged = { ...original?.data, ...data };
    const edges = merged.type === "router" ? [...get().edges.filter(edge => edge.source !== id), ...routerEdges(id, merged.routes ?? [], merged.defaultNext)] : merged.type === "condition" ? [...get().edges.filter(edge => edge.source !== id), ...conditionEdges(id, merged)] : merged.type === "webhook" ? [...get().edges.filter(edge => edge.source !== id), ...webhookEdges(id, merged)] : data.options ? [...get().edges.filter(edge => !(edge.source === id && edge.sourceHandle?.startsWith("option:"))), ...optionEdges(id, merged.options ?? [])] : get().edges;
    set({
      nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...data } } : n)),
      edges,
    });
  },

  deleteNode: (id) => {
    set({
      nodes: syncRouterNodes(get().nodes.filter((n) => n.id !== id), get().edges.filter((e) => e.source !== id && e.target !== id)),
      edges: get().edges.filter((e) => e.source !== id && e.target !== id),
      selectedNodeId: get().selectedNodeId === id ? null : get().selectedNodeId,
    });
  },
}));

function defaultLabel(type: FlowNodeType): string {
  const labels: Record<FlowNodeType, string> = {
    message: "Nova mensagem",
    buttons: "Botões",
    image: "Enviar imagem",
    audio: "Enviar áudio",
    video: "Enviar vídeo",
    delay: "Aguardar",
    condition: "Condição",
    capture: "Capturar resposta",
    tag: "Adicionar tag",
    webhook: "Chamar webhook",
    router: "Roteador",
    end: "Fim do fluxo",
  };
  return labels[type];
}

function syncRouterNodes(nodes: Node[], edges: Edge[]): Node[] {
  return nodes.map(node => node.data.type === "condition" ? ({ ...node, data: { ...node.data,
    thenNext: edges.find(edge => edge.source === node.id && edge.sourceHandle === "then")?.target,
    elseNext: edges.find(edge => edge.source === node.id && edge.sourceHandle === "else")?.target,
  } }) : node.data.type === "webhook" ? ({ ...node, data: {
    ...node.data,
    ...("successNext" in node.data ? { successNext: edges.find(edge => edge.source === node.id && !edge.sourceHandle)?.target } : { next: edges.find(edge => edge.source === node.id && !edge.sourceHandle)?.target }),
    errorNext: edges.find(edge => edge.source === node.id && edge.sourceHandle === "webhook-error")?.target,
  } }) : node.data.type !== "router" ? (Array.isArray(node.data.options) ? { ...node, data: { ...node.data, options: node.data.options.map((option: Record<string, unknown>, index: number) => ({ ...option, next: edges.find(edge => edge.source === node.id && edge.sourceHandle === `option:${index}`)?.target })) } } : node) : ({ ...node, data: {
    ...node.data,
    routes: ((node.data.routes ?? []) as RouterRoute[]).map(route => ({ ...route, next: edges.find(edge => edge.source === node.id && edge.sourceHandle === `route:${route.id}`)?.target })),
    defaultNext: edges.find(edge => edge.source === node.id && edge.sourceHandle === "default")?.target,
  } }));
}
