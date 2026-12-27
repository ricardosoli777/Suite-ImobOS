import type { Prisma } from "@dmflow/db";
import { prisma } from "./prisma";
import { flowDefinitionSchema } from "./flow-validation";

export type Definition = ReturnType<typeof flowDefinitionSchema.parse>;
export function flowTargets(node: Record<string, any>): string[] {
  return [node.next, node.thenNext, node.elseNext, node.invalidNext, node.successNext, node.errorNext, node.defaultNext,
    ...(Array.isArray(node.options) ? node.options.map((o: any) => o.next) : []), ...(Array.isArray(node.routes) ? node.routes.map((r: any) => r.next) : [])].filter((v): v is string => typeof v === "string" && !!v);
}
export function executableIssues(definition: Definition): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => { if (seen.has(id)) return; seen.add(id); const node = definition.nodes.find(n => n.id === id); if (node) flowTargets(node).forEach(visit); };
  visit(definition.start);
  for (const node of definition.nodes) {
    const n = node as Record<string, any>;
    const fail = (message: string) => issues.push(`${n.id}: ${message}`);
    if (!seen.has(n.id)) fail("bloco sem caminho a partir do início");
    if (["message", "buttons"].includes(n.type) && (typeof n.text !== "string" || !n.text.trim())) fail("configure a mensagem");
    if (n.type === "capture") {
      if (typeof n.prompt !== "string" || !n.prompt.trim()) fail("configure a pergunta");
      if (typeof n.field !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,99}$/.test(n.field)) fail("configure o campo de captura");
    }
    if (["image", "audio", "video"].includes(n.type) && !n.assetId) fail("selecione o arquivo de mídia");
    if (n.type === "webhook" && !n.url) fail("configure o destino HTTPS do webhook");
    if (n.url) { try { const u = new URL(n.url); if (u.protocol !== "https:" || u.username || u.password || u.hostname === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) fail("use uma URL HTTPS pública sem credenciais"); } catch { fail("URL inválida"); } }
    if (n.type === "tag" && (typeof n.tag !== "string" || !n.tag.trim())) fail("informe a tag");
    if (n.type === "delay" && (typeof n.duration !== "number" || !Number.isFinite(n.duration) || n.duration < 1 || !["seconds", "minutes", "hours"].includes(n.unit) || n.duration * ({ seconds: 1000, minutes: 60000, hours: 3600000 }[n.unit as string] ?? 0) > 2_592_000_000)) fail("configure duração positiva, unidade e espera de até 30 dias");
    if (n.type === "condition") {
      if (!n.thenNext || !n.elseNext) fail("conecte as duas saídas da condição");
      const rules = n.rules?.length ? n.rules : [n];
      for (const r of rules) {
        if (!r.field || !["equals", "not_equals", "contains", "gt", "lt", "gte", "lte", "empty", "has_tag"].includes(r.operator ?? "equals")) fail("condição incompleta");
        if (!["empty"].includes(r.operator) && r.value === undefined && r.equals === undefined) fail("informe o valor da condição");
      }
    }
    for (const option of n.options ?? []) {
      if (!option.label?.trim()) fail("botão sem nome");
      const configuredActions = [option.next, option.url !== undefined ? "url" : undefined, option.trackedLinkId, option.followProfile].filter(Boolean).length;
      if (configuredActions !== 1) fail("cada botão precisa de uma única ação");
      if (option.url === "") fail("configure a URL do botão depois");
      if (option.followGate && !option.next) fail("verificação de seguidor exige destino");
      if (option.url) { try { const url = new URL(option.url); if (url.protocol !== "https:" || url.username || url.password) fail("botão exige URL HTTPS sem credenciais"); } catch { fail("URL do botão inválida"); } }
    }
    if ((n.options?.length ?? 0) > 3) fail("use no máximo três botões por mensagem");
    if (n.type === "buttons" && !n.options?.length) fail("adicione botões");
    // Link/profile buttons do not pause execution; they still need a next step.
    if (n.type !== "end" && n.type !== "condition" && n.type !== "router" && !flowTargets(n).length) fail("conecte o próximo bloco ou um encerramento");
  }
  return [...new Set(issues)];
}
export type ResourceClient = Pick<Prisma.TransactionClient, "mediaAsset" | "webhookCredential" | "trackedLink">;
export async function resourceIssues(workspaceId: string, definition: Definition, client: ResourceClient = prisma): Promise<string[]> {
  const issues: string[] = [];
  for (const node of definition.nodes as Record<string, any>[]) {
    if (node.assetId && !await client.mediaAsset.findFirst({ where: { id: node.assetId, workspaceId, kind: node.type } })) issues.push(`${node.id}: mídia não autorizada neste workspace`);
    if (node.credentialId && !await client.webhookCredential.findFirst({ where: { id: node.credentialId, workspaceId } })) issues.push(`${node.id}: credencial não autorizada neste workspace`);
    for (const option of node.options ?? []) if (option.trackedLinkId && !await client.trackedLink.findFirst({ where: { id: option.trackedLinkId, workspaceId } })) issues.push(`${node.id}: link não autorizado neste workspace`);
  }
  return issues;
}
export function createFlowData(workspaceId: string, name: string, value: unknown, state = "ready", generation: Prisma.InputJsonValue = {}) {
  return { workspaceId, name, definition: flowDefinitionSchema.parse(value) as Prisma.InputJsonValue, state, generation };
}
export function createFlow(workspaceId: string, name: string, value: unknown) {
  const definition = flowDefinitionSchema.parse(value);
  // Copies of incomplete AI drafts/templates must not bypass draft protection.
  const state = executableIssues(definition).length ? "draft" : "ready";
  return prisma.flow.create({ data: createFlowData(workspaceId, name, definition, state) });
}
export function layoutFlow(definition: Definition): Definition {
  const rank = new Map<string, number>();
  const walk = (id: string, depth: number) => { if ((rank.get(id) ?? -1) >= depth) return; rank.set(id, depth); const n = definition.nodes.find(n => n.id === id); if (n && depth < 100) flowTargets(n).forEach(target => walk(target, depth + 1)); };
  walk(definition.start, 0);
  const rows = new Map<number, number>();
  const rowOffsets = new Map<number, number>();
  return { ...definition, nodes: [...definition.nodes].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)).map(n => {
    const depth = rank.get(n.id) ?? 0;
    const row = rows.get(depth) ?? 0;
    rows.set(depth, row + 1);
    const y = rowOffsets.get(depth) ?? 0;
    const height = 180 + (Array.isArray(n.routes) ? n.routes.length * 35 : 0) + (Array.isArray(n.options) ? n.options.length * 30 : 0);
    rowOffsets.set(depth, y + height + 100);
    return { ...n, position: { x: depth * 430, y } };
  }) };
}
