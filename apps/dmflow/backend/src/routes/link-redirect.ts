import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma";
import { verifyLinkAttribution } from "@dmflow/db";

// RF14 — redirect público (sem auth, é o link que sai na DM pro contato).
// Fica num arquivo à parte de tracked-links.ts pra não entrar sem querer no
// contexto protegido (X-Workspace-Id/JWT) registrado em backend/src/index.ts.
export async function linkRedirectRoutes(app: FastifyInstance) {
  app.get("/r/:code", async (req, reply) => {
    const { code } = req.params as { code: string };
    const link = await prisma.trackedLink.findUnique({ where: { code } });
    if (!link) return reply.status(404).send({ error: "not found" });

    const { a } = req.query as { a?: string };
    const runId = typeof a === "string" ? verifyLinkAttribution(a, link.id) : null;
    const run = runId ? await prisma.flowRun.findFirst({ where: { id: runId, contact: { workspaceId: link.workspaceId } }, select: { id: true } }) : null;
    await prisma.linkClick.create({ data: { trackedLinkId: link.id, ...(run ? { flowRunId: run.id } : {}) } });
    return reply.redirect(link.destinationUrl, 302);
  });
}
