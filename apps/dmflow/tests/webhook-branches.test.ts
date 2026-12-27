import { beforeEach, expect, it } from "vitest";
import { fromDefinition, toDefinition, type FlowDefinition } from "../frontend/lib/flow-definition";
import { useFlowEditorStore } from "../frontend/stores/flow-editor.store";
import { simulateFlow } from "../frontend/lib/flow-simulator";
const definition: FlowDefinition = { start: "hook", nodes: [
  { id: "hook", type: "webhook", url: "https://example.com/hook", successNext: "success", errorNext: "error" },
  { id: "success", type: "message", text: "Sucesso", next: "end" },
  { id: "error", type: "message", text: "Erro tratado", next: "end" },
  { id: "end", type: "end" },
] };
beforeEach(() => useFlowEditorStore.setState(fromDefinition(definition)));
it("mostra sucesso e erro no canvas e preserva ambos ao salvar", () => {
  const { nodes, edges } = useFlowEditorStore.getState();
  expect(edges).toEqual(expect.arrayContaining([expect.objectContaining({ source: "hook", target: "success", label: "Sucesso" }), expect.objectContaining({ source: "hook", target: "error", sourceHandle: "webhook-error", label: "Erro" })]));
  expect(toDefinition(nodes, edges).nodes[0]).toMatchObject({ successNext: "success", errorNext: "error" });
});
it("remover e reconectar uma saída não ressuscita seu destino antigo", () => {
  useFlowEditorStore.getState().onEdgesChange([{ id: "hook-error", type: "remove" }]);
  useFlowEditorStore.getState().updateNodeData("hook", { url: "https://example.com/updated" });
  expect(useFlowEditorStore.getState().edges.some(edge => edge.id === "hook-error")).toBe(false);
  useFlowEditorStore.getState().onConnect({ source: "hook", target: "end", sourceHandle: "webhook-error", targetHandle: null });
  const state = useFlowEditorStore.getState();
  expect(toDefinition(state.nodes, state.edges).nodes[0]).toMatchObject({ errorNext: "end", successNext: "success" });
});
it("selecionar erro pelo inspector também atualiza o canvas", () => {
  useFlowEditorStore.getState().updateNodeData("hook", { errorNext: "end" });
  expect(useFlowEditorStore.getState().edges.find(edge => edge.sourceHandle === "webhook-error")?.target).toBe("end");
});
it("preserva a saída next de webhooks antigos", () => {
  const legacy: FlowDefinition = { ...definition, nodes: [{ id: "hook", type: "webhook", next: "success", errorNext: "error" }, ...definition.nodes.slice(1)] };
  const graph = fromDefinition(legacy);
  expect(toDefinition(graph.nodes, graph.edges).nodes[0]).toMatchObject({ next: "success", errorNext: "error" });
});
it.each([true, false])("simula o ramo de integração com sucesso=%s sem requisição externa", webhookSuccess => {
  const graph = fromDefinition(definition);
  const result = simulateFlow(toDefinition(graph.nodes, graph.edges), [], { comment: false, follows: false, webhookSuccess });
  expect(result.log).toContain(`Mensagem simulada: ${webhookSuccess ? "Sucesso" : "Erro tratado"}`);
  expect(result.log).toContain("Fim.");
});
