import { describe, expect, it, vi } from "vitest";
import { simulateFlow } from "../frontend/lib/flow-simulator";
describe("simulador sem efeitos externos", () => {
  const definition = { start: "opening", nodes: [
    { id: "opening", type: "message", text: "Responda SIM", next: "capture" },
    { id: "capture", type: "capture", prompt: "Qual orçamento?", field: "budget", validation: "currency", next: "condition" },
    { id: "condition", type: "condition", field: "budget", operator: "gt", equals: 1000, thenNext: "button", elseNext: "end" },
    { id: "button", type: "buttons", text: "Siga e clique", options: [{ label: "Já segui", next: "webhook", followGate: true }] },
    { id: "webhook", type: "webhook", next: "end", errorNext: "error" },
    { id: "error", type: "message", text: "Cadastro não concluído", next: "end" },
    { id: "end", type: "end" },
  ] };
  it("aguarda resposta após abertura por comentário", () => {
    expect(simulateFlow(definition, [], { comment: true, follows: false, webhookSuccess: true }).log.at(-1)).toContain("Aguardando primeira resposta");
  });
  it("normaliza orçamento, segue condição e simula falha externa sem fetch", () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    try {
      const result = simulateFlow(definition, ["SIM", "R$ 2.000,00", "Já segui"], { comment: true, follows: true, webhookSuccess: false });
      expect(result.attributes.budget).toBe(2000);
      expect(result.log).toContain("Mensagem simulada: Cadastro não concluído");
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  it("não libera conteúdo se não segue", () => {
    const result = simulateFlow(definition, ["SIM", "2000", "Já segui"], { comment: true, follows: false, webhookSuccess: true });
    expect(result.log.some((line) => line.includes("mantém a etapa"))).toBe(true);
    expect(result.log.some((line) => line.includes("Webhook simulado"))).toBe(false);
  });
  it("Quero seguir abre perfil mas não libera sozinho", () => {
    const flow = { start: "button", nodes: [{ id: "button", type: "buttons", options: [{ label: "Quero seguir", followProfile: true }, { label: "Já sigo", next: "end", followGate: true }] }, { id: "end", type: "end" }] };
    const opened = simulateFlow(flow, ["Quero seguir"], { comment: false, follows: true, webhookSuccess: true });
    expect(opened.log.some((line) => line.includes("Perfil aberto"))).toBe(true); expect(opened.log).not.toContain("Fim.");
    expect(simulateFlow(flow, ["Quero seguir", "Já sigo"], { comment: false, follows: true, webhookSuccess: true }).log).toContain("Fim.");
  });
});
