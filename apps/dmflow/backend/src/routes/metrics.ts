import type { FastifyInstance } from "fastify";
import { listInstagramAccounts } from "@dmflow/db";
import { checkEventQueue } from "../lib/queue-health";
import { prisma } from "../lib/prisma";
import { checkZernioAccountStatus } from "../lib/zernio-status";
import { requireRole } from "../lib/auth";
import { instagramEventsQueue } from "../lib/queue";

// RF12 — métricas de funil pro dashboard, tudo escopado ao workspace atual (RF16)
export async function metricsRoutes(app: FastifyInstance) {
  app.get("/metrics/overview", async (req) => {
    const workspaceId = req.workspaceId;
    const [contacts, triggers, flowRuns, messagesOut] = await Promise.all([
      prisma.contact.count({ where: { workspaceId } }),
      prisma.postTrigger.count({ where: { workspaceId, active: true } }),
      prisma.flowRun.count({ where: { contact: { workspaceId } } }),
      prisma.message.count({ where: { direction: "outbound", status: "ok", content: { not: { startsWith: "[webhook]" } }, contact: { workspaceId } } }),
    ]);

    return { contacts, activeTriggers: triggers, flowRuns, messagesSent: messagesOut };
  });

  // Contatos recentes com "de onde vieram" (trigger/post) e a última mensagem —
  // sem isso a visão geral não dizia quem é a pessoa nem o que ela falou.
  app.get("/metrics/recent-contacts", async (req) => {
    const contacts = await prisma.contact.findMany({
      where: { workspaceId: req.workspaceId },
      orderBy: { lastInboundAt: "desc" },
      take: 20,
      include: {
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
        flowRuns: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { trigger: true, flow: { select: { name: true } } },
        },
      },
    });

    return contacts.map((c) => {
      const lastRun = c.flowRuns[0];
      const lastMessage = c.messages[0];
      return {
        id: c.id,
        name: c.name,
        username: c.username,
        igsid: c.igsid,
        lastInboundAt: c.lastInboundAt,
        lastMessage: lastMessage?.content ?? null,
        origin: lastRun
          ? {
              flowName: lastRun.flow.name,
              triggerType: lastRun.trigger?.type ?? null,
              triggerKeyword: lastRun.trigger?.keyword ?? null,
              postId: lastRun.trigger?.postId ?? null,
            }
          : null,
      };
    });
  });

  // Saúde do pipeline pra saber, sem depender de comentário/DM real, se webhook
  // -> fila -> worker -> Meta estão todos operando (pedido recorrente: "nunca
  // sei se os triggers estão funcionando"). RF17: uma linha por conta conectada.
  app.get("/metrics/health", async (req) => {
    const recentSince = new Date(Date.now() - 10 * 60_000); // últimos 10min

    const [lastEvent, pendingEvents, queueStatus, accounts, zernioConnections] = await Promise.all([
      prisma.rawEvent.findFirst({ where: { workspaceId: req.workspaceId }, orderBy: { createdAt: "desc" } }),
      // Eventos não processados há mais de 10min indicam atraso ou travamento.
      prisma.rawEvent.count({
        where: { workspaceId: req.workspaceId, processed: false, dispatchState: { in: ["queued", "processing"] }, createdAt: { lt: recentSince } },
      }),
      checkEventQueue(),
      listInstagramAccounts(req.workspaceId),
      prisma.zernioConnection.findMany({ where: { workspaceId: req.workspaceId } }),
    ]);

    const accountsStatus = await Promise.all(
      accounts.map(async (a) => {
        const zernioConnection = zernioConnections.find((connection) => connection.instagramAccountId === a.id);
        const zernioStatus = zernioConnection
          ? await checkZernioAccountStatus(zernioConnection)
          : null;
        return {
          id: a.id,
          igUsername: a.igUsername,
          connectionMethod: zernioConnection ? "zernio" : "legacy",
          ...(zernioConnection ? { zernioKeySlot: zernioConnection.keySlot } : {}),
          ...(zernioConnection
            ? zernioStatus
            : { connected: false, error: "Conecte esta conta pelo Zernio em Configurações" }),
        };
      }),
    );

    return {
      lastEventAt: lastEvent?.createdAt ?? null,
      lastEventProcessed: lastEvent?.processed ?? null,
      // Confere também se existe consumidor registrado no Redis.
      workerLikelyDown: !queueStatus.connected || queueStatus.workerCount === 0 || pendingEvents > 0,
      workerCount: queueStatus.workerCount,
      queueConnected: queueStatus.connected,
      queueError: queueStatus.error,
      pendingEvents,
      queue: queueStatus.counts,
      accounts: accountsStatus,
    };
  });

  app.get("/metrics/funnel/:flowId", async (req, reply) => {
    const { flowId } = req.params as { flowId: string };
    const flow = await prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow || flow.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    const runs = await prisma.flowRun.groupBy({
      by: ["currentNode", "status"],
      where: { flowId },
      _count: true,
    });
    return runs;
  });

  app.get("/metrics/steps/:flowId", async (req, reply) => {
    const { flowId } = req.params as { flowId: string };
    if (!await prisma.flow.findFirst({ where: { id: flowId, workspaceId: req.workspaceId } })) return reply.status(404).send({ error: "not found" });
    return prisma.flowStep.groupBy({ by: ["nodeId", "status"], where: { flowRun: { flowId } }, _count: true });
  });
  app.get("/metrics/message-status", async (req) => prisma.message.groupBy({ by: ["direction", "status"], where: { contact: { workspaceId: req.workspaceId } }, _count: true }));
  app.get("/metrics/event-diagnostics", async (req) => prisma.rawEvent.findMany({ where: { workspaceId: req.workspaceId, dispatchState: { in: ["processing", "uncertain", "failed"] } }, select: { id: true, createdAt: true, processed: true, dispatchState: true }, orderBy: { createdAt: "desc" }, take: 50 }));
  app.post("/events/:id/retry", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.rawEvent.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!event) return reply.status(404).send({ error: "not found" });
    if (event.processed || event.dispatchState !== "failed") return reply.status(409).send({ error: "Somente falhas anteriores ao início dos efeitos podem ser repetidas automaticamente. Revise resultados incertos no provedor." });
    const job = await instagramEventsQueue.getJob(id);
    if (job) { if (!await job.isFailed()) return reply.status(409).send({ error: "Evento ainda possui processamento na fila" }); await job.remove(); }
    await prisma.rawEvent.update({ where: { id }, data: { dispatchState: "queued" } });
    try { await instagramEventsQueue.add("process-event", { eventId: id }, { jobId: id }); }
    catch (error) { await prisma.rawEvent.update({ where: { id }, data: { dispatchState: "failed" } }); throw error; }
    return reply.status(202).send({ queued: true });
  });
  app.get("/metrics/automation-outcomes", async (req) => {
    const [states, inactiveWaiting, qualified, human] = await Promise.all([
      prisma.flowRun.groupBy({ by: ["status"], where: { contact: { workspaceId: req.workspaceId } }, _count: true }),
      prisma.flowRun.count({ where: { contact: { workspaceId: req.workspaceId }, status: "waiting", updatedAt: { lt: new Date(Date.now() - 86400_000) } } }),
      prisma.contact.count({ where: { workspaceId: req.workspaceId, tags: { has: "qualificado" } } }),
      prisma.contact.count({ where: { workspaceId: req.workspaceId, automationPaused: true } }),
    ]);
    return { states, inactiveWaiting, qualified, human, qualificationCriterion: "tag qualificado", inactivityCriterion: "aguardando há mais de 24h; não comprova abandono" };
  });
}
