import type { FastifyInstance } from "fastify";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireRole } from "../lib/auth";
import { checkFlowReadiness } from "../lib/flow-readiness";
import { createFlowData, layoutFlow, type ResourceClient } from "../lib/flow-service";
import type { Prisma } from "@dmflow/db";
import { flowDefinitionSchema } from "../lib/flow-validation";
import { checkZernioAccountStatus } from "../lib/zernio-status";
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export const externalSchema = z.object({
  externalId: z.string().trim().min(1).max(200),
  instagramAccountId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  definition: z.unknown().optional(), templateId: z.string().uuid().optional(),
  type: z.enum(["comment", "dm_keyword"]),
  platformPostId: z.string().trim().min(1).max(200).optional(),
  keyword: z.string().trim().min(1).max(200).optional(),
  publicReplyText: z.string().trim().max(2000).optional(),
}).strict().superRefine((b, ctx) => {
  if ((b.definition !== undefined) === !!b.templateId) ctx.addIssue({ code: "custom", message: "Envie definition ou templateId" });
  if (b.type === "dm_keyword" && !b.keyword) ctx.addIssue({ code: "custom", message: "DM exige keyword" });
});
export async function integrationKeyRoutes(app: FastifyInstance) {
  app.get("/integration-keys", { preHandler: requireRole("OWNER", "ADMIN") }, req => prisma.integrationKey.findMany({ where: { workspaceId: req.workspaceId }, select: { id: true, name: true, createdAt: true, revokedAt: true } }));
  app.post("/integration-keys", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { name } = z.object({ name: z.string().trim().min(1).max(100) }).strict().parse(req.body);
    const token = `dmf_${randomBytes(32).toString("hex")}`;
    const key = await prisma.integrationKey.create({ data: { workspaceId: req.workspaceId, name, tokenHash: hash(token) }, select: { id: true, name: true } });
    return reply.code(201).send({ ...key, token });
  });
  app.delete("/integration-keys/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const result = await prisma.integrationKey.updateMany({ where: { id, workspaceId: req.workspaceId, revokedAt: null }, data: { revokedAt: new Date() } });
    return reply.code(result.count ? 204 : 404).send();
  });
}
export async function externalAutomationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", async (req, reply) => {
    const token = req.headers.authorization?.match(/^Bearer (dmf_[a-f0-9]{64})$/)?.[1];
    if (!token) return reply.code(401).send({ error: "Chave de integração obrigatória" });
    const key = await prisma.integrationKey.findUnique({ where: { tokenHash: hash(token) } });
    if (!key || key.revokedAt) return reply.code(401).send({ error: "Chave inválida ou revogada" });
    req.workspaceId = key.workspaceId;
  });
  app.get("/external/v1/instances", req => prisma.instagramAccount.findMany({ where: { workspaceId: req.workspaceId }, select: { id: true, igUsername: true } }));
  app.get("/external/v1/automations/:externalId", async (req, reply) => {
    const { externalId } = req.params as { externalId: string };
    const op = await prisma.externalAutomation.findUnique({ where: { workspaceId_externalId: { workspaceId: req.workspaceId, externalId } }, select: { externalId: true, status: true, flowId: true, triggerId: true, error: true, updatedAt: true } });
    return op ?? reply.code(404).send({ error: "Operação não encontrada" });
  });
  type ConfigurationClient = ResourceClient & Pick<Prisma.TransactionClient, "zernioConnection" | "flowTemplate">;
  async function definitionFor(workspaceId: string, body: z.infer<typeof externalSchema>, client: ConfigurationClient = prisma) {
    const connection = await client.zernioConnection.findUnique({ where: { instagramAccountId: body.instagramAccountId } });
    if (!connection || connection.workspaceId !== workspaceId) throw new Error("Instância não encontrada neste workspace");
    const template = body.templateId ? await client.flowTemplate.findFirst({ where: { id: body.templateId, workspaceId } }) : null;
    if (body.templateId && !template) throw new Error("Template não encontrado neste workspace");
    const definition = flowDefinitionSchema.parse(template?.definition ?? body.definition);
    const readiness = await checkFlowReadiness(workspaceId, definition, client);
    if (!readiness.ready) throw new Error(readiness.issues.map(i => i.message).join("; "));
    const first = definition.nodes.find(n => n.id === definition.start);
    if (body.type === "comment" && (first?.type !== "message" || (Array.isArray(first.options) && first.options.length))) throw new Error("Comentário exige abertura textual sem botões");
    return layoutFlow(definition);
  }
  let preparing = 0;
  async function prepare(workspaceId: string, body: z.infer<typeof externalSchema>) {
    if (preparing >= 8) throw Object.assign(new Error("Aguarde as validações em andamento"), { statusCode: 429 });
    preparing++;
    try {
      const connection = await prisma.zernioConnection.findUnique({ where: { instagramAccountId: body.instagramAccountId } });
      if (!connection || connection.workspaceId !== workspaceId) throw new Error("Instância não encontrada neste workspace");
      const status = await checkZernioAccountStatus(connection);
      if (!status.connected) throw new Error("Instância indisponível");
      return await definitionFor(workspaceId, body);
    } finally { preparing--; }
  }
  app.post("/external/v1/automations/validate", async (req, reply) => {
    const body = externalSchema.parse(req.body);
    try { await prepare(req.workspaceId, body); return { ready: true }; }
    catch (error) { return reply.code((error as { statusCode?: number }).statusCode ?? 422).send({ ready: false, error: error instanceof Error ? error.message : "Configuração inválida" }); }
  });
  app.post("/external/v1/automations", async (req, reply) => {
    const body = externalSchema.parse(req.body), workspaceId = req.workspaceId;
    if (body.type === "comment" && !body.platformPostId) return reply.code(422).send({ error: "Informe o ID real do post Instagram" });
    const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
    const requestHash = hash(JSON.stringify(canonical(body)));
    const previous = await prisma.externalAutomation.findUnique({ where: { workspaceId_externalId: { workspaceId, externalId: body.externalId } } });
    if (previous && previous.requestHash !== requestHash) return reply.code(409).send({ error: "externalId já usado com conteúdo diferente" });
    if (previous?.status === "completed") return reply.send(previous);
    let preparationError: string | null = null;
    try { await prepare(workspaceId, body); }
    catch (error) {
      if ((error as { statusCode?: number }).statusCode === 429) return reply.code(429).send({ error: (error as Error).message });
      preparationError = error instanceof Error ? error.message.slice(0, 2000) : "Configuração inválida";
    }
    const result = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${workspaceId}), hashtext(${body.externalId}))::text`;
      let op = await tx.externalAutomation.findUnique({ where: { workspaceId_externalId: { workspaceId, externalId: body.externalId } } });
      if (op && op.requestHash !== requestHash) return { code: 409, body: { error: "externalId já usado com conteúdo diferente" } };
      if (op?.status === "completed") return { code: 200, body: op };
      if (!op) op = await tx.externalAutomation.create({ data: { workspaceId, externalId: body.externalId, requestHash } });
      let definition;
      try {
        if (preparationError) throw new Error(preparationError);
        // HTTP was completed before opening this transaction. All fresh resource
        // checks below use tx, so a one-connection pool is sufficient.
        definition = await definitionFor(workspaceId, body, tx);
      }
      catch (error) {
        const failed = await tx.externalAutomation.update({ where: { id: op.id }, data: { status: "failed", error: error instanceof Error ? error.message.slice(0, 2000) : "Configuração inválida" } });
        return { code: 422, body: failed };
      }
      const flow = await tx.flow.create({ data: createFlowData(workspaceId, body.name, definition) });
      const trigger = await tx.postTrigger.create({ data: { workspaceId, instagramAccountId: body.instagramAccountId, flowId: flow.id, type: body.type, postId: body.platformPostId, keyword: body.keyword, publicReplyText: body.type === "comment" ? body.publicReplyText : undefined } });
      const completed = await tx.externalAutomation.update({ where: { id: op.id }, data: { status: "completed", error: null, flowId: flow.id, triggerId: trigger.id } });
      return { code: 201, body: completed };
    }, { maxWait: 5000, timeout: 15000 });
    return reply.code(result.code).send(result.body);
  });
}
