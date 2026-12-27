import { beforeEach, describe, expect, it } from "vitest";
import { fromDefinition, toDefinition, type FlowDefinition } from "../frontend/lib/flow-definition";
import { useFlowEditorStore } from "../frontend/stores/flow-editor.store";
import { simulateFlow } from "../frontend/lib/flow-simulator";
const definition: FlowDefinition = { start: "capture", nodes: [
  { id: "capture", type: "capture", field: "interest", prompt: "Interesse?", next: "router", position: { x: 0, y: 0 } },
  { id: "router", type: "router", position: { x: 200, y: 200 }, routes: ["X", "Y", "Z"].map(id => ({ id, name: id, mode: "and", conditions: [{ field: "interest", dataType: "text", operator: "equals", value: id }], next: id })), defaultNext: "fallback" },
  ...["X", "Y", "Z", "fallback"].map(id => ({ id, type: "end", position: { x: 200, y: 400 } })),
] };
beforeEach(() => { const graph = fromDefinition(definition); useFlowEditorStore.setState(graph); });
describe("router editor, persistência e simulação", () => {
  it("preserva posições e saídas ao salvar/recarregar", () => {
    const graph = fromDefinition(definition);
    expect(toDefinition(graph.nodes, graph.edges)).toEqual(definition);
  });
  it("reordena/renomeia mantendo destinos; remover rota só remove sua conexão", () => {
    const store = useFlowEditorStore.getState();
    const routes = definition.nodes[1].routes!;
    store.updateNodeData("router", { routes: [{ ...routes[2], name: "Novo" }, routes[0]] });
    const state = useFlowEditorStore.getState();
    const node = toDefinition(state.nodes, state.edges).nodes.find(n => n.id === "router")!;
    expect(node.routes?.map(r => [r.id, r.next])).toEqual([["Z", "Z"], ["X", "X"]]);
    expect(node.defaultNext).toBe("fallback");
    expect(state.edges.some(edge => edge.sourceHandle === "route:Y")).toBe(false);
  });
  it("remover/reconectar edge e apagar destino não ressuscitam conexão", () => {
    const edge = useFlowEditorStore.getState().edges.find(e => e.sourceHandle === "route:X")!;
    useFlowEditorStore.getState().onEdgesChange([{ id: edge.id, type: "remove" }]);
    expect(useFlowEditorStore.getState().nodes[1].data.routes[0].next).toBeUndefined();
    useFlowEditorStore.getState().onConnect({ source: "router", sourceHandle: "route:X", target: "Y", targetHandle: null });
    expect(useFlowEditorStore.getState().nodes[1].data.routes[0].next).toBe("Y");
    useFlowEditorStore.getState().deleteNode("Y");
    const state = useFlowEditorStore.getState();
    expect(toDefinition(state.nodes, state.edges).nodes[1].routes?.filter(r => r.next === "Y")).toHaveLength(0);
  });
  it.each(["X", "Y", "Z", "Outro"])("captura recente determina rota %s", reply => {
    const simulated = simulateFlow(definition, [reply], { comment: false, follows: false, webhookSuccess: true });
    expect(simulated.log).toContain(`Rota: ${reply === "Outro" ? "default" : reply}`);
  });
});
