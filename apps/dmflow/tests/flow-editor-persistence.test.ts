import { describe, expect, it } from "vitest";
import { fromDefinition, serializeFlowDraft } from "../frontend/lib/flow-definition";

const definition = { start: "hello", nodes: [
  { id: "hello", type: "message", text: "Diagnóstico", position: { x: 20, y: 30 }, next: "end" },
  { id: "end", type: "end", position: { x: 200, y: 30 } },
] };

describe("flow editor persisted state", () => {
  it("does not treat canvas measurement or selection as an unsaved edit", () => {
    const { nodes, edges } = fromDefinition(definition);
    const saved = serializeFlowDraft("Diagnóstico", nodes, edges);
    const measured = nodes.map((node) => ({ ...node, width: 220, height: 100, selected: true, dragging: false }));
    expect(serializeFlowDraft("Diagnóstico", measured, edges)).toBe(saved);
  });
  it("detects message, name, position and connection edits", () => {
    const { nodes, edges } = fromDefinition(definition);
    const saved = serializeFlowDraft("Diagnóstico", nodes, edges);
    expect(serializeFlowDraft("Outro nome", nodes, edges)).not.toBe(saved);
    expect(serializeFlowDraft("Diagnóstico", nodes.map((node) => ({ ...node, position: { x: 300, y: 20 } })), edges)).not.toBe(saved);
    expect(serializeFlowDraft("Diagnóstico", nodes.map((node) => ({ ...node, data: { ...node.data, text: "Nova mensagem" } })), edges)).not.toBe(saved);
    expect(serializeFlowDraft("Diagnóstico", nodes, [{ ...edges[0], target: "hello" }])).not.toBe(saved);
    expect(serializeFlowDraft("Diagnóstico", nodes, [])).not.toBe(saved);
  });
  it("keeps edits made during a save different from the submitted snapshot", () => {
    const { nodes, edges } = fromDefinition(definition);
    const submitted = serializeFlowDraft("Nome enviado", nodes, edges);
    expect(serializeFlowDraft("Edição durante o envio", nodes, edges)).not.toBe(submitted);
    expect(serializeFlowDraft("Nome enviado", nodes, edges)).toBe(submitted);
  });
});
