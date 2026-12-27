import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { instagramEventsQueue } from "../lib/queue";
import { requireRole } from "../lib/auth";
import { diagnoseTrigger } from "../lib/trigger-diagnostics";
import { checkFlowReadiness } from "../lib/flow-readiness";
import { checkZernioAccountStatus } from "../lib/zernio-status";

async function instanceIssue(workspaceId: string, accountId: string) {
  const connection = await prisma.zernioConnection.findUnique({ where: { instagramAccountId: accountId } });
  if (!connection || connection.workspaceId !== workspaceId) return "Conecte esta instância pelo Zernio em Configurações";
  const status = await checkZernioAccountStatus(connection);
  return status.connected ? null : status.error ?? "Instância não está pronta para receber eventos";
}

// Gatilhos que respondem a comentários (post/reel específico, Live ou conteúdo impulsionado).
const COMMENT_LIKE = ["comment", "live_comment", "ad_comment"];
const isCommentLike = (type: string) => COMMENT_LIKE.includes(type);

const createSchema = z
  .object({
    type: z.enum(["comment", "dm_keyword", "dm_default", "live_comment", "ad_comment", "story_mention", "story_reply", "referral"]).default("comment"),
    postId: z.string().optional(),
    keyword: z.string().trim().optional(),
    publicReplyText: z.string().optional(),
    flowId: z.string().uuid(),
    instagramAccountId: z.string().uuid().optional(),
  })
  .refine((body) => body.type !== "comment" || !!body.postId, {
    message: "postId é obrigatório pra trigger de comentário",
    path: ["postId"],
  })
  .refine((body) => body.type !== "dm_keyword" || !!body.keyword, {
    message: "keyword é obrigatória pra trigger de DM",
    path: ["keyword"],
  })
  .refine(body => body.type !== "referral" || !!body.keyword, { message: "Informe ref ou ID do anúncio", path: ["keyword"] })
  .refine(body => body.type !== "dm_default" || !body.keyword, { message: "Resposta padrão não usa palavra-chave", path: ["keyword"] })
  .refine(body => !["live_comment", "ad_comment", "story_mention", "story_reply", "referral"].includes(body.type) || !body.postId, { message: "Este gatilho não usa post fixo", path: ["postId"] })
  .refine(body => body.type !== "story_mention" || !body.keyword, { message: "Menção em Story não usa palavra-chave", path: ["keyword"] });

const updateSchema = z.object({
  active: z.boolean().optional(),
  keyword: z.string().nullable().optional(),
  postId: z.string().nullable().optional(),
  publicReplyText: z.string().nullable().optional(),
  flowId: z.string().uuid().optional(),
  instagramAccountId: z.string().uuid().optional(),
});

// RF09 — CRUD de triggers (comentário em post/reel ou DM com palavra-chave -> flow)
export async function triggerRoutes(app: FastifyInstance) {
  app.post("/triggers/:id/check", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const trigger = await prisma.postTrigger.findUnique({ where: { id } });
    if (!trigger || trigger.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    return diagnoseTrigger(trigger);
  });
  app.get("/triggers", async (req) => {
    return prisma.postTrigger.findMany({
      where: { workspaceId: req.workspaceId },
      include: { flow: true },
      orderBy: { createdAt: "desc" },
    });
  });

  app.get("/triggers/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const trigger = await prisma.postTrigger.findUnique({
      where: { id },
      include: { flow: true, flowRuns: { orderBy: { createdAt: "desc" }, take: 20, include: { contact: true } } },
    });
    if (!trigger || trigger.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    return trigger;
  });

  app.post("/triggers", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const body = createSchema.parse(req.body);

    const flow = await prisma.flow.findUnique({ where: { id: body.flowId } });
    if (flow?.state === "draft") return reply.status(422).send({ error: "Valide o rascunho no editor antes de configurar um gatilho" });
    if (!flow || flow.workspaceId !== req.workspaceId) {
      return reply.status(400).send({ error: "Fluxo não encontrado neste workspace" });
    }
    const readiness = await checkFlowReadiness(req.workspaceId, flow.definition);
    if (!readiness.ready) return reply.status(422).send({ error: readiness.issues.map(issue => issue.message).join("; ") });

    if (body.instagramAccountId && !(await prisma.instagramAccount.findFirst({ where: { id: body.instagramAccountId, workspaceId: req.workspaceId } }))) {
      return reply.status(400).send({ error: "Conta Instagram não encontrada neste workspace" });
    }
    if (body.instagramAccountId) {
      const issue = await instanceIssue(req.workspaceId, body.instagramAccountId);
      if (issue) return reply.status(422).send({ error: issue });
    }
    if (isCommentLike(body.type) && body.instagramAccountId) {
      const zernioConnection = await prisma.zernioConnection.findUnique({ where: { instagramAccountId: body.instagramAccountId } });
      if (zernioConnection) {
        const definition = flow.definition as { start?: string; nodes?: Array<{ id: string; type: string; options?: unknown[] }> };
        const first = definition.nodes?.find((node) => node.id === definition.start);
        if (first?.type !== "message" || (Array.isArray(first.options) && first.options.length > 0)) {
          return reply.status(422).send({ error: "No Zernio, um fluxo iniciado por comentário deve começar com uma mensagem de texto sem botões. As próximas mensagens são enviadas depois que a pessoa responder." });
        }
      }
    }

    const trigger = await prisma.postTrigger.create({
      data: {
        workspaceId: req.workspaceId,
        instagramAccountId: body.instagramAccountId,
        type: body.type,
        postId: body.postId,
        keyword: ["dm_default", "story_mention"].includes(body.type) ? null : body.keyword || null,
        publicReplyText: isCommentLike(body.type) ? body.publicReplyText : undefined,
        flowId: body.flowId,
      },
    });
    return reply.status(201).send(trigger);
  });

  app.patch("/triggers/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = updateSchema.parse(req.body);

    const existing = await prisma.postTrigger.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    if (existing.type === "dm_keyword" && body.keyword !== undefined && !body.keyword?.trim()) {
      return reply.status(422).send({ error: "Informe a palavra-chave da DM antes de salvar" });
    }
    if (existing.type === "referral" && body.keyword !== undefined && !body.keyword?.trim()) return reply.status(422).send({ error: "Informe ref ou ID do anúncio" });
    if (existing.type === "dm_default" && body.keyword?.trim()) return reply.status(422).send({ error: "Resposta padrão não usa palavra-chave" });
    if (existing.type === "story_mention" && body.keyword?.trim()) return reply.status(422).send({ error: "Menção em Story não usa palavra-chave" });

    if (body.flowId || body.active === true || (body.instagramAccountId && existing.active)) {
      const targetFlow = await prisma.flow.findUnique({ where: { id: body.flowId ?? existing.flowId } });
      if (targetFlow?.state === "draft") return reply.status(422).send({ error: "Valide o rascunho no editor antes de ativar o gatilho" });
      if (!targetFlow || targetFlow.workspaceId !== req.workspaceId) return reply.status(400).send({ error: "Fluxo não encontrado neste workspace" });
      const readiness = await checkFlowReadiness(req.workspaceId, targetFlow.definition);
      if (!readiness.ready) return reply.status(422).send({ error: readiness.issues.map(issue => issue.message).join("; ") });
      if (isCommentLike(existing.type)) {
        const definition = targetFlow.definition as { start?: string; nodes?: { id: string; type: string; options?: unknown[] }[] };
        const first = definition.nodes?.find((node) => node.id === definition.start);
        if (first?.type !== "message" || first.options?.length) return reply.status(422).send({ error: "Fluxo de comentário exige primeira mensagem de texto sem botões" });
      }
    }

    if (body.instagramAccountId && !(await prisma.instagramAccount.findFirst({ where: { id: body.instagramAccountId, workspaceId: req.workspaceId } }))) {
      return reply.status(400).send({ error: "Conta Instagram não encontrada neste workspace" });
    }

    const selectedAccount = body.instagramAccountId ?? existing.instagramAccountId;
    if (selectedAccount && body.active !== false && (body.active === true || (existing.active && (body.flowId || body.instagramAccountId)))) {
      const issue = await instanceIssue(req.workspaceId, selectedAccount);
      if (issue) return reply.status(422).send({ error: issue });
    }

    return prisma.postTrigger.update({ where: { id }, data: body });
  });

  app.delete("/triggers/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = await prisma.postTrigger.findUnique({ where: { id } });
    if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    await prisma.postTrigger.delete({ where: { id } });
    return reply.status(204).send();
  });

  // Dispara um evento sintético pelo mesmo pipeline real (webhook -> fila ->
  // worker), sem precisar de comentário/DM de verdade — só pra confirmar que
  // o trigger + flow estão funcionando de ponta a ponta. `entry[].id` usa a
  // primeira conta Instagram conectada do workspace — RF17: sem isso o
  // worker não teria como resolver o workspace do evento sintético.
  app.post("/triggers/:id/test", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const trigger = await prisma.postTrigger.findUnique({ where: { id } });
    if (!trigger || trigger.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    const account = trigger.instagramAccountId
      ? await prisma.instagramAccount.findFirst({ where: { id: trigger.instagramAccountId, workspaceId: req.workspaceId } })
      : await prisma.instagramAccount.findFirst({ where: { workspaceId: req.workspaceId } });
    if (!account) {
      return reply.status(400).send({ error: "Conecte uma conta Instagram em Configurações antes de testar" });
    }
    if (await prisma.zernioConnection.findUnique({ where: { instagramAccountId: account.id } })) {
      return reply.status(422).send({ error: "Teste sintético não consegue simular uma conversa real do Zernio. Envie uma DM ou comentário de uma conta de teste e acompanhe o evento na Visão Geral." });
    }

    const testIgsid = `test-${trigger.id}-${Date.now()}`;
    const payload =
      trigger.type === "comment"
        ? {
            entry: [
              {
                id: account.igUserId,
                changes: [
                  {
                    field: "comments",
                    value: {
                      id: `test-comment-${Date.now()}`,
                      media: { id: trigger.postId },
                      from: { id: testIgsid, username: "teste_dmflow" },
                      text: trigger.keyword ?? "teste",
                    },
                  },
                ],
              },
            ],
          }
        : {
            entry: [
              {
                id: account.igUserId,
                messaging: [{ sender: { id: testIgsid }, message: { text: trigger.keyword ?? "teste" } }],
              },
            ],
          };

    const event = await prisma.rawEvent.create({ data: { payload, workspaceId: req.workspaceId } });
    await instagramEventsQueue.add("process-event", { eventId: event.id });

    return reply.status(202).send({ testContactIgsid: testIgsid, eventId: event.id });
  });
}
