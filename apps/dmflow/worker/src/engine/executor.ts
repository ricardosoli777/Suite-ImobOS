import type { Prisma } from "@dmflow/db";
import { getPrisma } from "@dmflow/db";
import { flowResumeQueue } from "../lib/queue";
import type { FlowNode, NodeResult } from "./node-handlers";
import { nodeHandlers } from "./node-handlers";
import { assertContactLock } from "./contact-lock";

const prisma = getPrisma();

type ResumeOptions = {
  /** Resposta livre do usuário, quando o flow_run estava "waiting" num node capture. */
  capturedText?: string;
};

type RunContext = { originCommentId?: string; originPostId?: string; pendingPrivateReply?: boolean; [key: string]: unknown };

// RF04 — máquina de estados: executa o node atual do flow_run e avança.
// Quando o flow_run estava "waiting" (ex: node capture), `options.capturedText`
// carrega a resposta do usuário pro handler do node atual antes de seguir.
export async function advanceFlowRun(flowRunId: string, options: ResumeOptions = {}): Promise<void> {
  const run = await prisma.flowRun.findUniqueOrThrow({
    where: { id: flowRunId },
    include: { flow: true, contact: { include: { instagramAccount: true } } },
  });
  if (run.flow.state === "draft") {
    await prisma.flowRun.update({ where: { id: run.id }, data: { status: "paused" } });
    return;
  }

  // RF17 — sem conta resolvida não tem como saber com quais credenciais
  // enviar; nunca deveria acontecer pra um flow_run criado depois desta wave
  // (resolve-event.ts sempre associa a conta na criação do contato), mas
  // falha alto e visível (worker.on("failed")) em vez de mandar pra
  // Graph API nenhuma silenciosamente.
  if (!run.contact.instagramAccount) {
    throw new Error(`Contato ${run.contact.id} sem conta Instagram associada — não é possível enviar mensagens.`);
  }
  const account = run.contact.instagramAccount;
  let currentContact = run.contact;
  if (currentContact.automationPaused) {
    if (run.status !== "waiting") await prisma.flowRun.update({ where: { id: run.id }, data: { status: "paused" } });
    return;
  }

  const runContext = (run.context ?? {}) as Record<string, unknown>;
  const definition = (runContext.definitionSnapshot ?? run.flow.definition) as unknown as { nodes: FlowNode[] };
  // Execuções legadas fixam a versão disponível na primeira retomada.
  if (!runContext.definitionSnapshot) {
    run.context = { ...runContext, definitionSnapshot: run.flow.definition } as Prisma.JsonValue;
    await prisma.flowRun.update({ where: { id: run.id }, data: {
      context: run.context as Prisma.InputJsonValue,
    } });
  }
  let currentNodeId: string | null = run.currentNode;
  let resumeInput = options.capturedText;
  if (runContext.awaitingPrivateReplyResponse && options.capturedText !== undefined) {
    resumeInput = undefined;
    run.context = { ...(run.context as object), awaitingPrivateReplyResponse: false } as Prisma.JsonValue;
    await prisma.flowRun.update({ where: { id: run.id }, data: { context: run.context as Prisma.InputJsonValue } });
  }
  let isFirstIteration = true;

  // Se o flow_run nasceu de um comentário, a primeira mensagem precisa sair
  // como Private Reply (endpoint que abre a thread de DM) em vez de uma DM
  // comum — a Meta pode recusar a primeira DM se a conversa nunca foi
  // aberta. Só vale pro primeiro node processado nesta run, uma única vez.
  const context = (run.context ?? {}) as RunContext;
  const privateReplyPending = Boolean(context.pendingPrivateReply && context.originCommentId);
  const zernioComment = privateReplyPending && Boolean(await prisma.zernioConnection.findUnique({ where: { instagramAccountId: account.id } }));

  while (currentNodeId) {
    assertContactLock();
    const control = await prisma.contact.findUniqueOrThrow({ where: { id: run.contact.id }, include: { instagramAccount: true } });
    if (control.automationPaused) {
      await prisma.flowRun.update({ where: { id: run.id }, data: { currentNode: currentNodeId, status: "paused" } });
      return;
    }
    currentContact = control;
    const node = definition.nodes.find((n) => n.id === currentNodeId);
    if (!node) break;

    const handler = nodeHandlers[node.type];
    const step = await prisma.flowStep.upsert({ where: { flowRunId_nodeId: { flowRunId: run.id, nodeId: node.id } }, create: { flowRunId: run.id, nodeId: node.id }, update: { status: "entered", attempts: { increment: 1 } } });
    let result: NodeResult;
    try { result = await handler({
      node,
      run,
      contact: currentContact,
      account,
      resumeInput: isFirstIteration ? resumeInput : undefined,
      privateReply: isFirstIteration && privateReplyPending ? { commentId: context.originCommentId as string, postId: context.originPostId as string } : undefined,
    }); } catch (error) {
      await prisma.flowStep.update({ where: { id: step.id }, data: { status: "uncertain" } });
      await prisma.flowRun.update({ where: { id: run.id }, data: { status: "error", currentNode: node.id } });
      throw error;
    }
    await prisma.flowStep.update({ where: { id: step.id }, data: { status: result.paused ? "paused" : result.error ? "error" : result.delayMs ? "scheduled" : result.waitingForInput ? "waiting" : "completed" } });
    if (result.selectedRouteId) {
      run.context = { ...(run.context as object), selectedRoutes: { ...((run.context as any)?.selectedRoutes ?? {}), [node.id]: result.selectedRouteId } } as Prisma.JsonValue;
      await prisma.flowRun.update({ where: { id: run.id }, data: { context: run.context as Prisma.InputJsonValue } });
    }
    if (result.paused) { await prisma.flowRun.update({ where: { id: run.id }, data: { currentNode: node.id, status: "paused" } }); return; }

    if (result.error) {
      await prisma.flowRun.update({ where: { id: run.id }, data: { status: "error", currentNode: node.id } });
      await prisma.message.create({ data: { contactId: run.contact.id, direction: "blocked", content: `[flow] ${node.id}`, status: "failed", reason: result.error } });
      return;
    }

    // Capturas e tags persistem alterações usadas pelos próximos blocos.
    // Recarregar evita avaliar condições ou enviar dados anteriores à captura.
    if ((node.type === "capture" || node.type === "tag" || node.type === "webhook") && !result.waitingForInput && result.delayMs === undefined) {
      currentContact = await prisma.contact.findUniqueOrThrow({
        where: { id: run.contact.id },
        include: { instagramAccount: true },
      });
    }

    if (isFirstIteration && privateReplyPending) {
      await prisma.flowRun.update({
        where: { id: run.id },
        data: { context: { ...context, definitionSnapshot: runContext.definitionSnapshot ?? run.flow.definition, pendingPrivateReply: false } as Prisma.InputJsonValue },
      });
      // A resposta privada abre a solicitação de mensagem, mas não concede
      // imediatamente uma conversa para envios adicionais. Só continuar quando
      // a pessoa responder por DM (message.received).
      if (zernioComment && node.type === "message" &&
          (!Array.isArray(node.options) || node.options.length === 0) && result.nextNodeId) {
        await prisma.flowRun.update({ where: { id: run.id }, data: { currentNode: result.nextNodeId, status: "waiting", context: { ...context, definitionSnapshot: runContext.definitionSnapshot ?? run.flow.definition, pendingPrivateReply: false, awaitingPrivateReplyResponse: true } as Prisma.InputJsonValue } });
        return;
      }
    }

    isFirstIteration = false;

    if (result.delayMs !== undefined) {
      // Node "delay" real (ou rate limit — Wave 6): pausa aqui e agenda a
      // retomada via job atrasado do BullMQ em vez de continuar o loop —
      // "scheduled" evita colidir com o "waiting" que resolve-event.ts usa
      // pra resumir input de usuário (ver worker/src/lib/queue.ts).
      const resumeNodeId = result.resumeNodeId ?? result.nextNodeId;
      if (!resumeNodeId) {
        await prisma.flowStep.update({ where: { id: step.id }, data: { status: "completed" } });
        await prisma.flowRun.update({ where: { id: run.id }, data: { currentNode: node.id, status: "done" } });
        return;
      }
      await prisma.flowRun.update({
        where: { id: run.id },
        data: { currentNode: resumeNodeId, status: "scheduled" },
      });
      await flowResumeQueue.add("resume", { flowRunId: run.id }, { delay: result.delayMs });
      return;
    }

    if (result.waitingForInput) {
      await prisma.flowRun.update({
        where: { id: run.id },
        data: { currentNode: node.id, status: "waiting" },
      });
      return;
    }

    if (node.type === "end" || !result.nextNodeId) {
      await prisma.flowRun.update({
        where: { id: run.id },
        data: { currentNode: node.id, status: "done" },
      });
      return;
    }

    currentNodeId = result.nextNodeId;
    await prisma.flowRun.update({
      where: { id: run.id },
      data: { currentNode: currentNodeId, status: "running" },
    });
  }
}
