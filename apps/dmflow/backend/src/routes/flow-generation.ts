import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AI_MODELS, AI_PROVIDERS, DEFAULT_AI_PROVIDER } from "@dmflow/flow-core";
import { requireRole } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { generationRequestSchema, processGeneration, reserveGeneration } from "../lib/flow-generation";
import { fetchProviderCatalog, GenerationError } from "../lib/flow-ai-provider";

function apiKey(headers: Record<string, unknown>): string {
  const key = headers["x-flow-ai-key"];
  if (typeof key !== "string" || key.trim().length < 10 || key.length > 1000 || /[\r\n]/.test(key)) throw new GenerationError("Configure a chave do provedor neste navegador antes de gerar.", 400);
  return key.trim();
}
export async function flowGenerationRoutes(app: FastifyInstance) {
  app.get("/flow-ai/catalog", async () => ({
    schemaVersion: "1.0.0",
    primaryProvider: DEFAULT_AI_PROVIDER,
    providers: AI_PROVIDERS,
    dynamic: true,
    maxModelsCap: null,
    models: AI_MODELS,
    storage: "browser-indexeddb",
  }));
  app.post("/flow-ai/models", { preHandler: requireRole("OWNER", "ADMIN"), bodyLimit: 4096 }, async (req, reply) => {
    try {
      const { provider, forceRefresh } = z.object({ provider: z.enum(AI_PROVIDERS), forceRefresh: z.boolean().optional() }).parse(req.body);
      return await fetchProviderCatalog(provider, apiKey(req.headers), {
        scopeId: `${req.workspaceId}:${req.userId}`,
        bypassCache: Boolean(forceRefresh),
      });
    } catch (e) {
      if (e instanceof z.ZodError) return reply.status(400).send({ error: "Escolha um provedor válido." });
      if (e instanceof GenerationError) return reply.status(e.status).send({ error: e.message, ...(e.code ? { code: e.code } : {}) });
      throw e;
    }
  });
  app.post("/flow-ai/generations", { preHandler: requireRole("OWNER", "ADMIN"), bodyLimit: 16000 }, async (req, reply) => {
    try {
      const request = generationRequestSchema.parse(req.body);
      const key = apiKey(req.headers);
      const { job, created } = await reserveGeneration(req.workspaceId, req.userId, request);
      if (created) void processGeneration(job.id, req.workspaceId, request, key, req.log).catch(() => req.log.error({ generationId: job.id }, "Falha ao registrar conclusão da geração"));
      return reply.status(202).send({ id: job.id, phase: job.phase });
    } catch (e) { if (e instanceof z.ZodError) return reply.status(400).send({ error: "Use uma descrição de 20 a 6000 caracteres, provedor/modelo e identificador de solicitação válidos." }); if (e instanceof GenerationError) return reply.status(e.status).send({ error: e.message }); throw e; }
  });
  app.get("/flow-ai/generations/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    let job = await prisma.flowGeneration.findFirst({ where: { id, workspaceId: req.workspaceId, userId: req.userId } });
    if (!job) return reply.status(404).send({ error: "Solicitação não encontrada" });
    if (!["completed", "failed"].includes(job.phase) && Date.now() - job.updatedAt.getTime() > 180_000) {
      await prisma.flowGeneration.updateMany({ where: { id, phase: { notIn: ["completed", "failed"] } }, data: { phase: "failed", error: "A geração foi interrompida. Inicie uma nova solicitação." } });
      job = await prisma.flowGeneration.findFirstOrThrow({ where: { id, workspaceId: req.workspaceId, userId: req.userId } });
    }
    const flow = job.phase === "completed" && job.flowId ? await prisma.flow.findFirst({ where: { id: job.flowId, workspaceId: req.workspaceId } }) : null;
    if (job.phase === "completed" && !flow) return { id: job.id, phase: "failed", error: "O fluxo gerado foi excluído. Inicie uma nova solicitação.", flow: null };
    return { id: job.id, phase: job.phase, error: job.error, flow };
  });
}
