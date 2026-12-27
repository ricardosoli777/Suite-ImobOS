import { describe, expect, it } from "vitest";
import { FLOW_TEMPLATES } from "../frontend/lib/flow-templates";
import { flowSetupIssues } from "../frontend/lib/flow-setup";
describe("templates e pendências", () => {
  it("follow gate de comentário inicia com texto e botão posterior protegido", () => {
    const flow = FLOW_TEMPLATES.find((template) => template.id === "follow-gate")!.definition;
    const first = flow.nodes.find((node) => node.id === flow.start)!;
    expect(first.type).toBe("message"); expect(first.options?.length ?? 0).toBe(0);
    expect(flow.nodes.some((node) => node.options?.some((option) => option.followGate))).toBe(true);
    expect(flowSetupIssues(flow).some((issue) => issue.includes("destino do botão"))).toBe(true);
  });
  it("qualificação valida respostas e transferência exige pausa humana", () => {
    const qualification = FLOW_TEMPLATES.find((template) => template.id === "qualification")!;
    expect(qualification.definition.nodes.some((node) => node.validation === "currency")).toBe(true);
    expect(qualification.definition.nodes.some((node) => node.validation === "email")).toBe(true);
    expect(FLOW_TEMPLATES.find((template) => template.id === "handoff")!.definition.nodes.some((node) => node.handoff === true)).toBe(true);
  });
});
