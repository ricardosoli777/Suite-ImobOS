import { createHash } from "node:crypto";
import { z } from "zod";
import { AI_PROVIDERS, FLOW_ENTRY_MODES, isValidModelId, type FlowEntryMode } from "@dmflow/flow-core";
import type { Prisma } from "@dmflow/db";
import { prisma } from "./prisma";
import { flowDefinitionSchema } from "./flow-validation";
import { createFlowData, layoutFlow, resourceIssues } from "./flow-service";
import { cleanNulls, nodeProperties } from "./flow-ai-catalog";
import { availableModels, generateWithProvider, GenerationError } from "./flow-ai-provider";
import { BLOCK_CATALOG } from "./flow-ai-catalog";
import { inspectFlow } from "./flow-readiness";

export const generationRequestSchema = z.object({ description: z.string().trim().min(20).max(6000), provider: z.enum(AI_PROVIDERS), model: z.string().trim().min(1).max(120).refine(isValidModelId, "Identificador de modelo inválido."), entryMode: z.enum(FLOW_ENTRY_MODES).optional(), requestKey: z.string().uuid() }).strict();
export type GenerationRequest = z.infer<typeof generationRequestSchema>;
const envelope = z.object({ name: z.string().trim().min(1).max(120), summary: z.string().min(1).max(2000), warnings: z.array(z.string().max(600)).max(30), pending: z.array(z.string().max(600)).max(30), limitation: z.string().max(2000).nullish(), suggestedTrigger: z.object({ type: z.enum(["comment", "dm_keyword", "dm_default", "live_comment", "ad_comment", "story_mention", "story_reply", "referral"]), keyword: z.string().max(200).nullish(), instructions: z.string().max(2000) }).strict().nullish(), definition: z.unknown().optional() }).strict();
const scalar = z.union([z.string().max(4000), z.number().finite(), z.boolean()]);
const strings = Object.fromEntries(["label", "text", "prompt", "field", "validation", "invalidMessage", "invalidNext", "next", "thenNext", "elseNext", "successNext", "errorNext", "unit", "operator", "combinator", "tag", "operation", "url", "assetId", "credentialId", "defaultNext"].map(key => [key, z.string().max(4000).optional()]));
const typedRule = z.object({ field: z.string().max(100).optional(), dataType: z.enum(["text", "number", "field", "tag"]), operator: z.string(), value: scalar.optional(), caseSensitive: z.boolean().optional() }).strict();
const generatedNode = z.object({
  ...strings, id: z.string().min(1).max(128), type: z.enum(Object.keys(BLOCK_CATALOG) as [string, ...string[]]),
  duration: z.number().finite().positive().optional(), maxAttempts: z.number().int().min(1).max(20).optional(),
  choices: z.array(z.string().min(1).max(200)).max(100).optional(), equals: scalar.optional(), value: scalar.optional(), idempotent: z.boolean().optional(),
  rules: z.array(z.object({ field: z.string().max(100), operator: z.string(), value: scalar.optional() }).strict()).min(1).max(20).optional(),
  options: z.array(z.object({ label: z.string().min(1).max(100), next: z.string().optional(), url: z.string().optional(), trackedLinkId: z.string().optional(), followGate: z.boolean().optional(), followProfile: z.boolean().optional() }).strict()).max(3).optional(),
  routes: z.array(z.object({ id: z.string().min(1).max(128), name: z.string().min(1).max(120), mode: z.enum(["and", "or"]), conditions: z.array(typedRule).min(1).max(20), next: z.string().min(1) }).strict()).min(1).max(20).optional(),
  responseMappings: z.array(z.object({ source: z.string().min(1).max(200), target: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(100) }).strict()).max(50).optional(),
}).strict();
export function validateGenerated(value: unknown, description: string, entryMode: FlowEntryMode = "auto") {
  const parsed = envelope.parse(cleanNulls(value));
  if (parsed.limitation || !parsed.definition) throw new GenerationError(parsed.limitation || "Descreva uma automação com os recursos disponíveis.");
  const raw = parsed.definition as { nodes?: Record<string, any>[] };
  if (!Array.isArray(raw.nodes) || raw.nodes.length > 60) throw new Error("Use de 1 a 60 blocos.");
  z.object({ start: z.string().min(1), nodes: z.array(generatedNode).min(1).max(60) }).strict().parse(parsed.definition);
  const deferredUrls: string[] = [];
  for (const node of raw.nodes) {
    if (Object.keys(node).some(key => !(key in nodeProperties))) throw new Error("Bloco com propriedade não suportada.");
    if (node.type === "webhook" && node.url && !description.includes(node.url)) {
      delete node.url;
      deferredUrls.push(`${node.label || node.id}: adicionar URL HTTPS pública do webhook no editor.`);
    }
    // External IDs are configured in the editor, never guessed by the model.
    if (node.assetId || node.credentialId) throw new Error("IDs externos devem ser configurados no editor, não gerados.");
    for (const option of node.options ?? []) {
      if (option.trackedLinkId) throw new Error("Link externo deve ser escolhido no editor.");
      if (option.url && !description.includes(option.url)) {
        option.url = "";
        deferredUrls.push(`${node.label || node.id}: adicionar a URL do botão no editor.`);
      }
      if (option.url) { const u = new URL(option.url); if (u.protocol !== "https:" || u.username || u.password) throw new Error("Use URL HTTPS sem credenciais."); }
    }
  }
  const definition = flowDefinitionSchema.parse(parsed.definition);
  const validation = inspectFlow(definition);
  const pending = validation.issues.filter(issue => issue.kind === "media" || issue.kind === "configuration").map(issue => issue.message);
  const errors = validation.issues.filter(issue => issue.kind === "logic" || issue.kind === "resource").map(issue => issue.message);
  const knownFields = new Set(["name", "first_name", "username", "tags", "last_message"]);
  for (const node of definition.nodes) {
    if (node.type === "capture" && typeof node.field === "string") knownFields.add(node.field);
    if (node.type === "webhook" && Array.isArray(node.responseMappings)) for (const mapping of node.responseMappings) knownFields.add(mapping.target);
  }
  for (const node of definition.nodes) {
    const text = [node.text, node.prompt, node.invalidMessage, ...(Array.isArray(node.options) ? node.options.map(option => option.label) : [])].filter(value => typeof value === "string").join(" ");
    for (const match of text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) if (!knownFields.has(match[1])) errors.push(`${node.id}: variável não definida: ${match[1]}`);
    if (["image", "audio", "video"].includes(node.type) && node.url) errors.push(`${node.id}: a mídia deve ser adicionada depois no editor, sem URL`);
    if (node.type === "webhook" && (!node.successNext || !node.errorNext)) errors.push(`${node.id}: conecte sucesso e erro da integração`);
  }
  const commentDescription = /coment[aá]rios?|comentou|comentar/i.test(description) && !/n[aã]o (?:é |inicia |come[cç]a )?(?:por |com )?coment[aá]rio/i.test(description);
  const commentEntry = entryMode.startsWith("comment_") || (entryMode === "auto" && (["comment", "live_comment", "ad_comment"].includes(parsed.suggestedTrigger?.type ?? "") || commentDescription));
  if (commentEntry) {
    const first = definition.nodes.find(node => node.id === definition.start);
    if (first?.type !== "message" || (first as any).options?.length) errors.push("Comentário exige abertura textual sem botões.");
  }
  const expectedType = entryMode.startsWith("comment_") ? "comment" : entryMode === "auto" ? undefined : entryMode;
  if (expectedType && parsed.suggestedTrigger?.type !== expectedType) errors.push("Respeite o tipo de entrada selecionado: " + expectedType);
  if (["comment_any", "dm_default"].includes(entryMode) && parsed.suggestedTrigger?.keyword?.trim()) errors.push("Esta entrada não exige palavra-chave; deixe keyword null.");
  if (entryMode === "comment_keyword" && !parsed.suggestedTrigger?.keyword?.trim()) errors.push("Use a palavra-chave do comentário informada na descrição.");
  if (parsed.suggestedTrigger?.type === "story_mention" && parsed.suggestedTrigger.keyword?.trim()) errors.push("Menção em Story não usa palavra-chave.");
  if (parsed.suggestedTrigger?.type === "dm_default" && parsed.suggestedTrigger.keyword?.trim()) errors.push("DM livre não usa palavra-chave.");
  if (parsed.suggestedTrigger?.type === "dm_keyword" && !parsed.suggestedTrigger.keyword?.trim()) errors.push("Gatilho por DM exige uma palavra-chave definida.");
  if (errors.length) throw new Error(errors.join("; "));
  return { ...parsed, definition: layoutFlow(definition), validation, pending: [...new Set([...parsed.pending, ...pending, ...deferredUrls])] };
}
export async function reserveGeneration(workspaceId: string, userId: string, request: GenerationRequest) {
  if (!isValidModelId(request.model)) throw new GenerationError("Escolha um modelo válido do catálogo.", 400);
  const hash = createHash("sha256").update(JSON.stringify([request.provider, request.model, request.description, request.entryMode ?? "auto"])).digest("hex");
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${workspaceId}), 34018)::text`;
    const existing = await tx.flowGeneration.findUnique({ where: { workspaceId_userId_requestKey: { workspaceId, userId, requestKey: request.requestKey } } });
    if (existing) {
      if (existing.requestHash !== hash) throw new GenerationError("Esta solicitação já foi usada para outra descrição. Inicie uma nova geração.", 409);
      return { job: existing, created: false };
    }
    const createdAt = { gte: new Date(Date.now() - 86_400_000) };
    const workspaceCount = await tx.flowGeneration.count({ where: { workspaceId, createdAt } });
    const userCount = await tx.flowGeneration.count({ where: { workspaceId, userId, createdAt } });
    if (workspaceCount >= 20 || userCount >= 10) throw new GenerationError("Limite diário atingido (10 por pessoa, 20 por workspace).", 429);
    const active = await tx.flowGeneration.count({ where: { workspaceId, phase: { in: ["generating", "validating", "saving"] }, updatedAt: { gte: new Date(Date.now() - 180_000) } } });
    if (active >= 2) throw new GenerationError("Já existem duas gerações em andamento. Aguarde a conclusão.", 429);
    const job = await tx.flowGeneration.create({ data: { workspaceId, userId, requestKey: request.requestKey, requestHash: hash, provider: request.provider, model: request.model } });
    return { job, created: true };
  }, { maxWait: 20_000, timeout: 30_000 });
}
export async function processGeneration(id: string, workspaceId: string, request: GenerationRequest, key: string, log: { info: (...args: any[]) => void }) {
  const started = Date.now(); let attempts = 0; const usages: unknown[] = [];
  const signal = AbortSignal.timeout(120_000);
  try {
    const models = await availableModels(request.provider, key, { scopeId: workspaceId });
    if (!models.includes(request.model)) throw new GenerationError("Este modelo não está disponível ou foi descontinuado para sua chave. Escolha outro modelo listado pelo provedor.", 422, "model_retired_or_unavailable");
    let previous: unknown; let errors: string[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal.aborted) throw new GenerationError("Tempo limite da geração excedido. Nenhum fluxo foi salvo.");
      attempts++;
      await prisma.flowGeneration.update({ where: { id }, data: { phase: "generating", attempts } });
      const response = await generateWithProvider({ ...request, key, errors, previous, signal });
      usages.push(response.usage); previous = response.value;
      await prisma.flowGeneration.update({ where: { id }, data: { phase: "validating" } });
      let generated: ReturnType<typeof validateGenerated>;
      try { generated = validateGenerated(response.value, request.description, request.entryMode); }
      catch (error) {
        if (error instanceof GenerationError) throw error;
        errors = error instanceof z.ZodError ? error.issues.map(i => `${i.path.join(".")}: ${i.message}`).slice(0, 30) : [error instanceof Error ? error.message.slice(0, 2000) : "Definição inválida"];
        continue;
      }
      const refs = await resourceIssues(workspaceId, generated.definition);
      if (refs.length) throw new GenerationError("A geração referenciou recursos não autorizados. Nenhum fluxo foi salvo.");
      if (signal.aborted) throw new GenerationError("Tempo limite da geração excedido. Nenhum fluxo foi salvo.");
      await prisma.flowGeneration.update({ where: { id }, data: { phase: "saving" } });
      const report = { summary: generated.summary, warnings: generated.warnings, pending: generated.pending, validation: generated.validation, suggestedTrigger: generated.suggestedTrigger ?? null, provider: request.provider, model: request.model } as Prisma.InputJsonValue;
      await prisma.$transaction(async tx => {
        // If a stale request was closed by a poll/restart, never create a partial flow.
        const claimed = await tx.flowGeneration.updateMany({ where: { id, phase: "saving" }, data: { phase: "saving" } });
        if (!claimed.count) throw new GenerationError("A solicitação não está mais ativa.");
        if (signal.aborted) throw new GenerationError("Tempo limite da geração excedido. Nenhum fluxo foi salvo.");
        const flow = await tx.flow.create({ data: createFlowData(workspaceId, generated.name, generated.definition, "draft", report) });
        if (signal.aborted) throw new GenerationError("Tempo limite da geração excedido. Nenhum fluxo foi salvo.");
        await tx.flowGeneration.update({ where: { id }, data: { phase: "completed", flowId: flow.id, durationMs: Date.now() - started, usage: { calls: usages } as Prisma.InputJsonValue } });
      }, { maxWait: 10_000, timeout: 20_000 });
      log.info({ generationId: id, provider: request.provider, model: request.model, attempts, durationMs: Date.now() - started, result: "completed" }, "Geração de fluxo concluída");
      return;
    }
    throw new GenerationError("Não foi possível gerar um fluxo válido após três tentativas. Simplifique a descrição; nenhum fluxo foi salvo.");
  } catch (error) {
    const message = error instanceof GenerationError ? error.message : "Não foi possível concluir a geração. Nenhum fluxo foi salvo; tente novamente.";
    await prisma.flowGeneration.updateMany({ where: { id, phase: { not: "completed" } }, data: { phase: "failed", error: message, durationMs: Date.now() - started, usage: { calls: usages } as Prisma.InputJsonValue } });
    log.info({ generationId: id, provider: request.provider, model: request.model, attempts, durationMs: Date.now() - started, result: "failed" }, "Geração de fluxo encerrada");
  }
}
