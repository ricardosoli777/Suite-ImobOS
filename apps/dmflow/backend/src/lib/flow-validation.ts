import { z } from "zod";
import { routerIssues } from "@dmflow/flow-core";

const flowNodeSchema = z.object({
  id: z.string(),
  type: z.enum([
    "message",
    "buttons",
    "image",
    "audio",
    "video",
    "delay",
    "condition",
    "capture",
    "tag",
    "webhook",
    "router",
    "end",
  ]),
  validation: z.enum(["text", "email", "phone", "number", "currency", "date", "options"]).optional(),
  label: z.string().max(1000).optional(),
  text: z.string().max(20000).optional(),
  options: z.array(z.object({ label: z.string().max(100), next: z.string().max(128).optional(), url: z.string().max(4000).optional(), trackedLinkId: z.string().max(128).optional(), followGate: z.boolean().optional(), followProfile: z.boolean().optional() }).strict()).max(3).optional(),
  assetId: z.string().uuid().optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  choices: z.array(z.string().min(1).max(200)).max(100).optional(),
  operator: z.enum(["equals", "not_equals", "contains", "gt", "lt", "gte", "lte", "empty", "has_tag"]).optional(),
  combinator: z.enum(["and", "or"]).optional(),
  operation: z.enum(["add", "remove"]).optional(),
  credentialId: z.string().uuid().optional(),
  idempotent: z.boolean().optional(),
  responseMappings: z.array(z.object({ source: z.string().min(1).max(200), target: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(100) })).max(50).optional(),
});

export const flowDefinitionSchema = z
  .object({
    nodes: z.array(flowNodeSchema.passthrough()).max(1000).min(1, "O fluxo precisa ter pelo menos um node"),
    start: z.string().min(1, "Escolha um node inicial"),
  })
  .superRefine((definition, ctx) => {
    const ids = new Set<string>();
    for (const [index, node] of definition.nodes.entries()) {
      if (ids.has(node.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nodes", index, "id"], message: "ID de node duplicado" });
      }
      ids.add(node.id);
    }
    if (!ids.has(definition.start)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["start"], message: "O node inicial não existe" });
    }

    const nextByNode = new Map<string, string[]>();
    for (const [index, node] of definition.nodes.entries()) {
      const raw = node as Record<string, unknown>;
      if (raw.validation === "options" && (!Array.isArray(raw.choices) || !raw.choices.length)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nodes", index, "choices"], message: "Informe as opções aceitas pela captura" });
      if (node.type === "router") for (const message of routerIssues(raw)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nodes", index], message });
      const routes = Array.isArray(raw.routes) ? raw.routes : [];
      const targets = [raw.next, raw.thenNext, raw.elseNext, raw.invalidNext, raw.errorNext, raw.successNext, raw.defaultNext, ...routes.map(route => route && typeof route === "object" ? (route as Record<string, unknown>).next : undefined)];
      const options = Array.isArray(raw.options) ? raw.options : [];
      for (const option of options) {
        if (option && typeof option === "object") {
          const button = option as Record<string, unknown>;
          if (button.followGate && (typeof button.next !== "string" || !button.next)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nodes", index, "options"], message: "Conecte o botão de confirmação de seguidor ao próximo bloco (Já sigo)." });
          targets.push(button.next);
        }
      }
      const validTargets = targets.filter((target): target is string => typeof target === "string" && target.length > 0);
      nextByNode.set(node.id, validTargets);
      for (const target of validTargets) {
        if (!ids.has(target)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["nodes", index],
            message: `Node aponta para destino inexistente: ${target}`,
          });
        }
      }
    }

    // Fluxos v1 são finitos: ciclos escondem automações que nunca acabam e
    // podem gerar envios repetidos. O editor deve usar delay/condição para
    // modelar ramificações, não loops (RF21).
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string) => {
      if (visiting.has(id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nodes"], message: "O fluxo contém um ciclo" });
        return;
      }
      if (visited.has(id)) return;
      visiting.add(id);
      for (const target of nextByNode.get(id) ?? []) if (ids.has(target)) visit(target);
      visiting.delete(id);
      visited.add(id);
    };
    visit(definition.start);
  });

