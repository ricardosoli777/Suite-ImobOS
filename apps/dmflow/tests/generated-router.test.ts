import { describe, expect, it, vi } from "vitest";
vi.mock("../backend/src/lib/prisma", () => ({ prisma: {} }));
import { validateGenerated } from "../backend/src/lib/flow-generation";
import { fromDefinition, toDefinition } from "../frontend/lib/flow-definition";
import { simulateFlow } from "../frontend/lib/flow-simulator";
const result = {
  name: "Interesses", summary: "Captura interesse e escolhe somente uma rota.", warnings: [], pending: [],
  definition: { start: "ask", nodes: [
    { id: "ask", type: "capture", field: "interest", prompt: "Qual interesse?", next: "router" },
    { id: "router", type: "router", routes: ["X", "Y", "Z"].map(id => ({ id, name: id, mode: "and", conditions: [{ field: "interest", dataType: "text", operator: "equals", value: id }], next: id })), defaultNext: "end" },
    ...["X", "Y", "Z"].map(id => ({ id, type: "message", text: id, next: "end" })), { id: "end", type: "end" },
  ] },
};
describe("geração com router abre e persiste no editor", () => {
  it("roundtrip preserva conexões e layout sem sobreposição", () => {
    const generated = validateGenerated(result, "Pergunte o interesse e separe X/Y/Z");
    const saved = JSON.parse(JSON.stringify(generated.definition));
    const graph = fromDefinition(saved);
    expect(toDefinition(graph.nodes, graph.edges)).toEqual(saved);
    expect(new Set(saved.nodes.map((n: any) => JSON.stringify(n.position))).size).toBe(saved.nodes.length);
  });
  it.each(["X", "Y", "Z", "Outro"])("simula resposta %s sem envio real", answer => {
    const generated = validateGenerated(result, "Pergunte o interesse e separe X/Y/Z");
    const simulation = simulateFlow(generated.definition, [answer], { comment: false, follows: false, webhookSuccess: true });
    expect(simulation.log).toContain(`Rota: ${answer === "Outro" ? "default" : answer}`);
    const messages = simulation.log.filter(line => line.startsWith("Mensagem simulada:"));
    expect(messages).toEqual(answer === "Outro" ? [] : [`Mensagem simulada: ${answer}`]);
  });
});
