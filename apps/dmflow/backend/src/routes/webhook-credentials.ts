import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { encryptCredential } from "@dmflow/db";
import { prisma } from "../lib/prisma";
import { requireRole } from "../lib/auth";
export async function webhookCredentialRoutes(app: FastifyInstance) {
  app.get("/webhook-credentials", { preHandler: requireRole("OWNER", "ADMIN") }, async (req) => prisma.webhookCredential.findMany({ where: { workspaceId: req.workspaceId }, select: { id: true, name: true } }));
  app.post("/webhook-credentials", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const body = z.object({ name: z.string().trim().min(1).max(100), token: z.string().min(1).max(4096).refine((value) => !/[\r\n]/.test(value) && !value.startsWith("enc:"), "Credencial inválida") }).parse(req.body);
    return reply.status(201).send(await prisma.webhookCredential.create({ data: { workspaceId: req.workspaceId, name: body.name, token: encryptCredential(body.token) }, select: { id: true, name: true } }));
  });
  app.delete("/webhook-credentials/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const result = await prisma.webhookCredential.deleteMany({ where: { id, workspaceId: req.workspaceId } });
    return reply.status(result.count ? 204 : 404).send();
  });
}
