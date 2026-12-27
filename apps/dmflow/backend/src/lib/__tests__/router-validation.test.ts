import { describe, expect, it } from "vitest";
import { flowDefinitionSchema } from "../flow-validation";
const router = { id: "r", type: "router", routes: [{ id: "one", name: "One", mode: "and", conditions: [{ field: "a", dataType: "text", operator: "equals", value: "x" }], next: "end" }], defaultNext: "end" };
const valid = { start: "r", nodes: [router, { id: "end", type: "end" }] };
describe("router grafo backend", () => {
  it("não salva confirmação de seguidor que desapareceria na DM", () => {
    const node = { id: "gate", type: "buttons", text: "Siga o perfil", options: [{ label: "Quero seguir", followProfile: true }, { label: "Já sigo", followGate: true, next: "" }] };
    expect(flowDefinitionSchema.safeParse({ start: "gate", nodes: [node] }).success).toBe(false);
    expect(flowDefinitionSchema.safeParse({ start: "gate", nodes: [{ ...node, options: [node.options[0], { ...node.options[1], next: "end" }] }, { id: "end", type: "end" }] }).success).toBe(true);
  });
  it("aceita contrato e preserva dados", () => expect(flowDefinitionSchema.parse(valid)).toEqual(valid));
  it.each([ { defaultNext: undefined }, { defaultNext: "missing" }, { defaultNext: "r" }, { routes: [] }, { routes: [{ ...router.routes[0], next: "missing" }] } ])("rejeita grafo inválido %j", patch => expect(flowDefinitionSchema.safeParse({ ...valid, nodes: [{ ...router, ...patch }, valid.nodes[1]] }).success).toBe(false));
  it("mantém fluxo legado", () => expect(flowDefinitionSchema.safeParse({ start: "a", nodes: [{ id: "a", type: "message", text: "Oi", next: "end" }, { id: "end", type: "end" }] }).success).toBe(true));
});
