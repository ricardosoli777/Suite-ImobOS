import { matchesRule, validateCapture, selectRoute, routerIssues } from "@dmflow/flow-core";
import type { FlowDefinition } from "./flow-definition";

export function simulateFlow(definition: FlowDefinition, replies: string[], config: { comment: boolean; follows: boolean; webhookSuccess: boolean }) {
  const log: string[] = [];
  const attributes: Record<string, unknown> = {};
  let tags: string[] = [];
  let current: string | undefined = definition.start;
  let first = true;
  const inputs = [...replies];
  const render = (value: unknown) => String(value ?? "").replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => String(key === "tags" ? tags.join(", ") : attributes[key] ?? `[${key} ausente]`));
  for (let steps = 0; current && steps < 100; steps++) {
    const node = definition.nodes.find((item) => item.id === current);
    if (!node) { log.push("Erro: etapa inexistente."); break; }
    log.push(`Etapa: ${String(node.label ?? node.id)}`);
    if (node.type === "message" || node.type === "buttons") {
      log.push(`Mensagem simulada: ${render(node.text)}`);
      if (first && config.comment) {
        if (node.type !== "message" || node.options?.length) { log.push("Erro: comentário exige abertura com texto sem botões."); break; }
        if (node.next && !inputs.length) { log.push("Aguardando primeira resposta por DM."); break; }
        if (node.next) log.push(`Resposta: ${inputs.shift()}`);
      } else if (node.options?.some((option) => option.next)) {
        let input = inputs.shift();
        while (input !== undefined && node.options.some((option) => option.label === input && option.followProfile)) {
          log.push("Perfil aberto na simulação; seguir exige ação da pessoa no Instagram.");
          input = inputs.shift();
        }
        if (input === undefined) { log.push("Aguardando clique (informe o nome do botão como resposta)."); break; }
        const clicked = node.options.find((option) => option.label === input && option.next);
        if (!clicked) { log.push("Botão inválido; nenhum avanço."); break; }
        if (clicked.followGate && !config.follows) { log.push("Follow Gate: não segue; mantém a etapa e repete o convite."); break; }
        current = clicked.next; first = false; continue;
      }
    } else if (node.type === "capture") {
      log.push(`Pergunta: ${render(node.prompt)}`);
      let result: ReturnType<typeof validateCapture> | undefined;
      let attempts = 0;
      while (inputs.length && attempts < Number(node.maxAttempts ?? 3)) {
        result = validateCapture(inputs.shift()!, String(node.validation ?? "text"), (node.choices as string[]) ?? []);
        if (result.valid) break;
        log.push(`Inválido: ${String(node.invalidMessage ?? "Confira o formato e responda novamente.")}`); attempts++;
      }
      if (!result?.valid) {
        if (attempts >= Number(node.maxAttempts ?? 3)) { current = node.invalidNext as string | undefined; if (!current) log.push("Encerrado: limite de tentativas."); first = false; continue; }
        log.push("Aguardando resposta válida."); break;
      }
      attributes[String(node.field ?? "value")] = result.value;
    } else if (node.type === "router") {
      const issues = routerIssues(node);
      if (issues.length) { log.push(`Erro: ${issues.join(" ")}`); break; }
      const result = selectRoute({ routes: node.routes ?? [], defaultNext: node.defaultNext }, attributes, tags);
      log.push(`Rota: ${result.selectedRouteId}`);
      current = result.nextNodeId ?? undefined; first = false; continue;
    } else if (node.type === "condition") {
      const rules = Array.isArray(node.rules) && node.rules.length ? node.rules : [{ field: node.field, operator: node.operator, equals: node.equals }];
      const values = rules.map((rule) => matchesRule(rule as any, attributes, tags));
      current = (node.combinator === "or" ? values.some(Boolean) : values.every(Boolean)) ? node.thenNext : node.elseNext;
      first = false; continue;
    } else if (node.type === "tag") {
      tags = node.operation === "remove" ? tags.filter((tag) => tag !== node.tag) : [...new Set([...tags, String(node.tag ?? "")].filter(Boolean))];
    } else if (node.type === "webhook") {
      log.push(`Webhook simulado: ${config.webhookSuccess ? "sucesso" : "erro"}. Nenhuma requisição enviada.`);
      current = config.webhookSuccess ? (node.successNext as string | undefined) ?? node.next : node.errorNext as string | undefined;
      if (!current && !config.webhookSuccess) log.push("Interrompido: falha de integração.");
      first = false; continue;
    } else if (node.type === "delay") log.push("Espera simulada, sem agendar jobs.");
    else if (["image", "audio", "video"].includes(node.type)) log.push("Mídia simulada; formato e entrega dependem do provedor.");
    else if (node.type === "end") { log.push("Fim."); break; }
    current = node.next; first = false;
  }
  if (log.length >= 190) log.push("Limite de simulação atingido.");
  return { log, attributes, tags };
}
