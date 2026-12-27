import type { Prisma } from "@dmflow/db";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireRole } from "../lib/auth";

import { flowDefinitionSchema } from "../lib/flow-validation";
import { createFlow, executableIssues, resourceIssues } from "../lib/flow-service";
import { checkFlowReadiness } from "../lib/flow-readiness";
export { flowDefinitionSchema } from "../lib/flow-validation";

const saveSchema = z.object({
  name: z.string().min(1),
  definition: flowDefinitionSchema,
});

const templateSchema = z.object({
  name: z.string().min(1),
  description: z.string().max(280).optional().default(""),
  definition: flowDefinitionSchema,
});

// RF04, RF10 — o grafo salvo aqui é exatamente o que o worker executa.
export async function flowRoutes(app: FastifyInstance) {
  app.get("/flows", async (req) => {
    return prisma.flow.findMany({ where: { workspaceId: req.workspaceId }, orderBy: { updatedAt: "desc" } });
  });

  app.get("/flows/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const flow = await prisma.flow.findUnique({ where: { id } });
    if (!flow || flow.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    return flow;
  });

  app.post("/flows", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const body = saveSchema.parse(req.body);
    const flow = await createFlow(req.workspaceId, body.name, body.definition);
    return reply.status(201).send(flow);
  });

  app.put("/flows/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = saveSchema.extend({ approve: z.boolean().optional() }).parse(req.body);

    const existing = await prisma.flow.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    const readiness = await checkFlowReadiness(req.workspaceId, body.definition);
    if (body.approve && !readiness.ready) return reply.status(422).send({ error: readiness.issues.map(issue => issue.message).join("; "), readiness });

    return prisma.flow.update({
      where: { id },
      data: {
        name: body.name,
        definition: body.definition as Prisma.InputJsonValue,
        version: { increment: 1 },
        state: readiness.ready ? "ready" : "draft",
      },
    });
  });

  app.get("/flows/:id/readiness", async (req, reply) => {
    const { id } = req.params as { id: string };
    const flow = await prisma.flow.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!flow) return reply.status(404).send({ error: "Fluxo não encontrado" });
    return checkFlowReadiness(req.workspaceId, flow.definition);
  });

  app.post("/flows/:id/ready", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const flow = await prisma.flow.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!flow) return reply.status(404).send({ error: "Fluxo não encontrado" });
    const definition = flowDefinitionSchema.parse(flow.definition);
    const issues = [...executableIssues(definition), ...await resourceIssues(req.workspaceId, definition)];
    if (issues.length) return reply.status(422).send({ error: issues.join("; ") });
    return prisma.flow.update({ where: { id }, data: { state: "ready" } });
  });

  app.delete("/flows/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };

    const existing = await prisma.flow.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    const triggerCount = await prisma.postTrigger.count({ where: { flowId: id } });
    if (triggerCount > 0) {
      return reply.status(409).send({
        error: `Este fluxo está em uso por ${triggerCount} automação(ões) — exclua ou reatribua os triggers em "Triggers" antes de excluir o fluxo.`,
      });
    }

    // histórico de execuções desse fluxo não faz sentido sem o fluxo — some junto
    await prisma.$transaction([
      prisma.flowRun.deleteMany({ where: { flowId: id } }),
      prisma.flow.delete({ where: { id } }),
    ]);

    return reply.status(204).send();
  });

  app.get("/flow-templates", async (req) => {
    return prisma.flowTemplate.findMany({ where: { workspaceId: req.workspaceId }, orderBy: { updatedAt: "desc" } });
  });

  app.get("/flow-templates/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const template = await prisma.flowTemplate.findUnique({ where: { id } });
    if (!template || template.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    return template;
  });

  app.post("/flow-templates", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const body = templateSchema.parse(req.body);
    const template = await prisma.flowTemplate.create({
      data: {
        workspaceId: req.workspaceId,
        name: body.name,
        description: body.description,
        definition: body.definition as Prisma.InputJsonValue,
      },
    });
    return reply.status(201).send(template);
  });

  app.put("/flow-templates/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = templateSchema.parse(req.body);
    const existing = await prisma.flowTemplate.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    return prisma.flowTemplate.update({
      where: { id },
      data: { name: body.name, description: body.description, definition: body.definition as Prisma.InputJsonValue },
    });
  });

  app.delete("/flow-templates/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = await prisma.flowTemplate.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    await prisma.flowTemplate.delete({ where: { id } });
    return reply.status(204).send();
  });
}
